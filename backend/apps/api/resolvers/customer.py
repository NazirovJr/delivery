"""Customer app: sign-in, profile, addresses, ordering, chat, support."""
import re
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from django.utils.translation import gettext as _
from graphql import GraphQLError

from apps.accounts import otp
from apps.accounts.models import Address, OtpCode
from apps.api import inputs, pubsub
from apps.api import serializers as S
from apps.api.auth import issue_session, revoke_refresh, rotate_refresh, session_payload
from apps.catalog.models import Restaurant, Review
from apps.core.funnel import count_step
from apps.core.models import Configuration
from apps.core.validators import is_id, parse_point
from apps.orders import services, voice
from apps.orders.models import ACTIVE_STATUSES, CLOSED_STATUSES, ChatMessage, Order, OrderStatus
from apps.support.models import SupportTicket, TicketMessage

from .common import (
    EXIST_LIMIT_PER_IP,
    OTP_VERIFY_LIMITS,
    UserError,
    as_dict,
    check_current_password,
    ctx,
    guarded,
    limit_chat,
    paginate,
    parse_scheduled,
    rate_limit,
    set_new_password,
    window,
)
from .config import mutation, query

User = get_user_model()


def auth_data(user, is_new=False):
    return {
        "userId": str(user.pk),
        **session_payload(*issue_session(user)),
        "isActive": user.is_active,
        "name": user.name,
        "email": user.email,
        "phone": user.phone_str,
        "isNewUser": is_new,
    }


def recently_verified(phone, user, minutes=15):
    """Did this very user pass an SMS check for this number lately?"""
    return OtpCode.objects.filter(
        phone=phone, verified_by=user, used_at__gte=timezone.now() - timedelta(minutes=minutes)
    ).exists()


# ---------------- sign-in ----------------

@mutation.field("sendOtpToPhoneNumber")
@guarded
def resolve_send_otp(obj, info, phone):
    otp.send_code(phone, ip=ctx(info).ip, language=ctx(info).app_language)
    return {"result": True}


@mutation.field("verifyOtp")
@guarded
def resolve_verify_otp(obj, info, otp: str, phone=None, email=None):
    """Phone sign-in. Signed in already: confirms the number. Not signed in: signs in or signs up."""
    from apps.accounts import otp as otp_service

    if not phone:
        raise UserError(_("Email codes are not used. Sign in with your phone number."))
    rate_limit("otp-ip", ctx(info).ip, OTP_VERIFY_LIMITS["ip"])
    rate_limit("otp-phone", otp_service.normalize_phone(phone), OTP_VERIFY_LIMITS["phone"])
    current = ctx(info).user
    e164 = otp_service.verify_code(phone, otp, user=current)
    with transaction.atomic():
        if current is not None:
            taken = User.objects.filter(phone=e164).exclude(pk=current.pk).exists()
            if taken:
                raise UserError(_("This phone number belongs to another account"))
            current.phone = e164
            current.phone_is_verified = True
            current.save(update_fields=["phone", "phone_is_verified"])
            user, is_new = current, False
        else:
            user = User.objects.select_for_update().filter(phone=e164).first()
            is_new = user is None
            if is_new:
                try:
                    with transaction.atomic():
                        user = User.objects.create_customer(e164)
                except IntegrityError:  # a parallel request made the account first, or the login is taken
                    user = User.objects.select_for_update().filter(phone=e164).first()
                    if user is None:
                        raise UserError(_("We cannot create an account for this number. Contact support.")) from None
                    is_new = False
            if not user.is_active:
                raise UserError(_("This account is blocked. Contact support."))
            fields = []
            if not user.phone_is_verified:
                user.phone_is_verified = True
                fields.append("phone_is_verified")
                if user.role == User.Role.CUSTOMER and not is_new:
                    # Nobody proved this number before, so whoever registered it may hold a token: cut it off.
                    user.token_version += 1
                    fields.append("token_version")
            if user.role == User.Role.CUSTOMER and user.has_usable_password():
                user.set_unusable_password()
                fields.append("password")
            if fields:
                user.save(update_fields=fields)
    user.remember_language(ctx(info).app_language)
    return {"result": True, **{k: v for k, v in auth_data(user, is_new).items() if k != "isActive" and k != "email"}}


@mutation.field("refreshToken")
@guarded
def resolve_refresh_token(obj, info, token):
    """Trade a refresh token for a new access + refresh pair (every role; the old refresh token dies)."""
    rate_limit("refresh-ip", ctx(info).ip, settings.THROTTLE_REFRESH_PER_IP)
    user, *session = rotate_refresh(token)
    return {"userId": str(user.pk), **session_payload(*session)}


@mutation.field("revokeRefreshToken")
@guarded
def resolve_revoke_refresh_token(obj, info, token):
    """Logout: end the session the refresh token belongs to."""
    rate_limit("refresh-ip", ctx(info).ip, settings.THROTTLE_REFRESH_PER_IP)
    revoke_refresh(token)
    return True


@mutation.field("phoneExist")
@guarded
def resolve_phone_exist(obj, info, phone):
    rate_limit("exist-ip", ctx(info).ip, EXIST_LIMIT_PER_IP)
    return User.objects.filter(phone=otp.normalize_phone(phone)).exists()


@mutation.field("emailExist")
@guarded
def resolve_email_exist(obj, info, email):
    rate_limit("exist-ip", ctx(info).ip, EXIST_LIMIT_PER_IP)
    return bool(email) and User.objects.filter(email__iexact=email).exists()


@mutation.field("login")
@mutation.field("createUser")
@guarded
def resolve_password_sign_in(*_a, **_k):
    """Customers have no passwords: an account comes only from verifyOtp, which proves the phone."""
    raise UserError(_("Sign in with your phone number"))


@mutation.field("updateUser")
@guarded
def resolve_update_user(obj, info, updateUserInput=None):
    user = ctx(info).require_user()
    data = as_dict(updateUserInput, "updateUserInput")
    if data.get("name"):
        user.name = data["name"][:150]
    if data.get("phone"):
        e164 = otp.normalize_phone(data["phone"])
        if e164 != user.phone_str:
            # A number nobody proved would let its owner's next SMS sign-in land in this account.
            if not recently_verified(e164, user):
                raise UserError(_("Confirm the new number with an SMS code"))
            if User.objects.filter(phone=e164).exclude(pk=user.pk).exists():
                raise UserError(_("This phone number belongs to another account"))
            user.phone = e164
            user.phone_is_verified = True
    # The app sends phoneIsVerified=true after its OTP screen; we only believe
    # it if this number really passed an SMS check in the last few minutes.
    if data.get("phoneIsVerified") and user.phone and recently_verified(user.phone_str, user):
        user.phone_is_verified = True
    user.save()
    return S.user(user)


@mutation.field("sendOtpToEmail")
@mutation.field("forgotPassword")
def resolve_email_flows(*_a, **_k):
    raise GraphQLError(_("Email sign-in is not available. Sign in with your phone number."))


@mutation.field("resetPassword")
def resolve_reset_password(*_a, **_k):
    raise GraphQLError(_("Email sign-in is not available. Sign in with your phone number."))


@mutation.field("changePassword")
@guarded
def resolve_change_password(obj, info, oldPassword, newPassword):
    user = ctx(info).require_user()
    check_current_password(info, user, oldPassword)
    set_new_password(user, newPassword)
    user.save(update_fields=["password"])
    return True


@mutation.field("Deactivate")
@guarded
def resolve_deactivate(obj, info, isActive, email):
    """Account deletion from the app: cancel open orders, anonymise the account, free the phone and email."""
    user = ctx(info).require_user()
    if not isActive:
        services.deactivate_account(user)
    return S.user(user)


@mutation.field("pushToken")
@guarded
def resolve_push_token(obj, info, token=None):
    user = ctx(info).require_user()
    user.set_push_token(token)
    user.remember_language(ctx(info).app_language)
    return S.user(user)


@mutation.field("updateLanguage")
@guarded
def resolve_update_language(obj, info, language):
    ctx(info).require_user().remember_language(language)
    return True


@mutation.field("countStep")
@guarded
def resolve_count_step(obj, info, step):
    return count_step(step)


@mutation.field("updateNotificationStatus")
@guarded
def resolve_notification_status(obj, info, offerNotification, orderNotification):
    user = ctx(info).require_user()
    user.is_offer_notification = offerNotification
    user.is_order_notification = orderNotification
    user.save(update_fields=["is_offer_notification", "is_order_notification"])
    return S.user(user)


# ---------------- profile and addresses ----------------

@query.field("profile")
def resolve_profile(obj, info):
    return S.user(ctx(info).require_user())


@query.field("users")
def resolve_users(obj, info):
    user = ctx(info).user
    return [S.user(user)] if user else []


def _point_from(data):
    return parse_point(data.get("latitude"), data.get("longitude"), _("Choose the address on the map"), UserError)


def _select(user, address):
    user.addresses.exclude(pk=address.pk).update(selected=False)
    address.selected = True
    address.save(update_fields=["selected"])


def _voice_id(user, data, current=None):
    """`voiceId` of AddressInput: absent keeps the note, "" removes it."""
    value = data.get("voiceId")
    if value is None or not voice.enabled():
        return current
    if value == "":
        return None
    if not value.isdigit() or not user.voice_notes.filter(pk=value).exists():
        raise UserError(_("The voice note was not found. Record it again."))
    return int(value)


def _delete_addresses(user, ids):
    rows = user.addresses.filter(pk__in=ids)
    notes = list(rows.values_list("voice_id", flat=True))
    rows.delete()
    voice.drop_unused(notes)


@mutation.field("createAddress")
@guarded
def resolve_create_address(obj, info, addressInput):
    user = ctx(info).require_user()
    data = as_dict(addressInput, "addressInput")
    if user.addresses.count() >= 20:
        raise UserError(_("You can keep up to 20 addresses"))
    a = Address.objects.create(
        user=user, label=(data.get("label") or "")[:60], delivery_address=(data.get("deliveryAddress") or "")[:255],
        details=(data.get("details") or "")[:255], location=_point_from(data), voice_id=_voice_id(user, data),
    )
    _select(user, a)
    return S.user(user)


@mutation.field("editAddress")
@guarded
def resolve_edit_address(obj, info, addressInput):
    user = ctx(info).require_user()
    data = as_dict(addressInput, "addressInput")
    a = user.addresses.filter(pk=data.get("_id")).first()
    if a is None:
        raise UserError(_("Address not found"))
    a.label = (data.get("label") or a.label)[:60]
    a.delivery_address = (data.get("deliveryAddress") or a.delivery_address)[:255]
    a.details = (data.get("details") if data.get("details") is not None else a.details)[:255]
    if "latitude" in data:
        a.location = _point_from(data)
    old_voice = a.voice_id
    a.voice_id = _voice_id(user, data, old_voice)
    a.save()
    if old_voice != a.voice_id:
        voice.drop_unused([old_voice])
    return S.user(user)


@mutation.field("deleteAddress")
@guarded
def resolve_delete_address(obj, info, id):
    user = ctx(info).require_user()
    _delete_addresses(user, [inputs.pk(id)])
    return S.user(user)


@mutation.field("deleteBulkAddresses")
@guarded
def resolve_delete_addresses(obj, info, ids):
    user = ctx(info).require_user()
    _delete_addresses(user, [inputs.pk(i) for i in inputs.items(ids, "ids", 100)])
    return S.user(user)


@mutation.field("selectAddress")
@guarded
def resolve_select_address(obj, info, id):
    user = ctx(info).require_user()
    a = user.addresses.filter(pk=inputs.pk(id)).first()
    if a is None:
        raise UserError(_("Address not found"))
    _select(user, a)
    return S.user(user)


@mutation.field("addFavourite")
@guarded
def resolve_add_favourite(obj, info, id):
    """Toggles, like Enatega."""
    user = ctx(info).require_user()
    r = Restaurant.objects.filter(pk=inputs.pk(id)).first()
    if r is not None:
        if user.favourites.filter(pk=r.pk).exists():
            user.favourites.remove(r)
        else:
            user.favourites.add(r)
    return S.user(user)


# ---------------- ordering ----------------

# Per rate-limit window. The address limit is higher: a mobile carrier puts many customers behind one.
COUPON_LIMITS = {"user": 30, "ip": 100}


@mutation.field("coupon")
@guarded
def resolve_coupon(obj, info, coupon, restaurantId=None):
    user = ctx(info).user
    if user:
        rate_limit("coupon-user", user.pk, COUPON_LIMITS["user"])
    else:
        rate_limit("coupon-ip", ctx(info).ip, COUPON_LIMITS["ip"])
    r = Restaurant.objects.filter(pk=inputs.pk(restaurantId)).first() if restaurantId else None
    c = services.find_coupon(coupon, r) if r else None
    if c is None:
        return {"success": False, "message": _("This coupon is not valid"), "coupon": None}
    return {
        "success": True, "message": _("Coupon applied"),
        "coupon": {"_id": str(c.pk), "title": c.title, "discount": float(c.discount), "enabled": c.enabled},
    }


IDEMPOTENCY_KEY_RE = re.compile(r"[A-Za-z0-9_-]{1,64}")
PLACE_ORDER_LIMIT = 10  # per user per rate-limit window


@mutation.field("placeOrder")
@guarded
def resolve_place_order(obj, info, restaurant, orderInput, paymentMethod, address, isPickedUp,
                        tipping=0, couponCode=None, instructions=None, orderDate=None, idempotencyKey=None,
                        recipient=None, scheduledFor=None, **_ignored):
    """Client-sent deliveryCharges, taxationAmount and checkout totals are ignored.

    A repeated idempotencyKey from the same user returns the order it created the first time.
    """
    user = ctx(info).require_user()
    if idempotencyKey is not None and not IDEMPOTENCY_KEY_RE.fullmatch(idempotencyKey):
        raise UserError(_("Invalid request key"))
    rate_limit("place-order", user.pk, PLACE_ORDER_LIMIT)
    if not user.phone_is_verified and not Configuration.get().skip_mobile_verification:
        raise UserError(_("Confirm your phone number before ordering"))
    try:
        when = parse_datetime(orderDate) if orderDate else None
    except ValueError:
        raise UserError(_("Invalid order date")) from None
    if when is not None and timezone.is_naive(when):
        when = timezone.make_aware(when)
    order = services.place_order(
        user,
        restaurant_id=restaurant,
        order_input=orderInput,
        payment_method=paymentMethod,
        address=as_dict(address, "address"),
        is_picked_up=isPickedUp,
        tipping=tipping,
        coupon_code=couponCode,
        instructions=instructions or "",
        order_date=when if when and when > timezone.now() else None,
        idempotency_key=idempotencyKey,
        recipient=recipient,
        scheduled_for=parse_scheduled(scheduledFor),
    )
    return S.order(order)


def errand_args(input):
    """place_errand keywords from an ErrandInput / OfficeErrandInput."""
    return dict(
        kind=input["kind"], details=input["details"], address=as_dict(input.get("address"), "address"),
        pickup=input.get("pickup"), budget=input.get("budget"), recipient=input.get("recipient"),
        payer=input.get("payer") or "", tipping=input.get("tipping") or 0, instructions=input.get("instructions") or "",
        scheduled_for=parse_scheduled(input.get("scheduledFor")), idempotency_key=input.get("idempotencyKey"),
    )


@mutation.field("placeErrand")
@guarded
def resolve_place_errand(obj, info, input):
    user = ctx(info).require_user()
    key = input.get("idempotencyKey")
    if key is not None and not IDEMPOTENCY_KEY_RE.fullmatch(key):
        raise UserError(_("Invalid request key"))
    rate_limit("place-order", user.pk, PLACE_ORDER_LIMIT)
    if not user.phone_is_verified and not Configuration.get().skip_mobile_verification:
        raise UserError(_("Confirm your phone number before ordering"))
    return S.order(services.place_errand(user, **errand_args(input)))


def _my_order(info, order_id):
    user = ctx(info).require_user()
    o = S.orders_qs(Order.objects.filter(pk=inputs.pk(order_id, "order"), user=user)).first()
    if o is None:
        raise UserError(_("Order not found"))
    return o


@query.field("orders")
@guarded
def resolve_orders(obj, info, offset=0):
    user = ctx(info).require_user()
    qs = S.orders_qs(Order.objects.filter(user=user))
    return [S.order(o) for o in paginate(qs, offset=offset, limit=50)]


@query.field("order")
@guarded
def resolve_order(obj, info, id):
    return S.order(_my_order(info, id))


@query.field("getUsersActiveOrders")
@guarded
def resolve_active_orders(obj, info, page=None, limit=None, offset=None):
    user = ctx(info).require_user()
    qs = S.orders_qs(Order.objects.filter(user=user, order_status__in=ACTIVE_STATUSES))
    return [S.order(o) for o in paginate(qs, page, limit, offset, default=10)]


@query.field("getUsersPastOrders")
@guarded
def resolve_past_orders(obj, info, page=None, limit=None, offset=None):
    user = ctx(info).require_user()
    qs = S.orders_qs(Order.objects.filter(user=user).exclude(order_status__in=ACTIVE_STATUSES))
    return [S.order(o) for o in paginate(qs, page, limit, offset, default=10)]


@query.field("orderTracking")
@guarded
def resolve_tracking(obj, info, id):
    return S.tracking(_my_order(info, id))


@mutation.field("abortOrder")
@guarded
def resolve_abort(obj, info, id):
    return S.order(services.customer_cancel(id, ctx(info).require_user()))


@mutation.field("reviewOrder")
@guarded
def resolve_review(obj, info, reviewInput):
    data = as_dict(reviewInput, "reviewInput")
    o = _my_order(info, data.get("order"))
    if o.order_status != OrderStatus.DELIVERED:
        raise UserError(_("You can rate an order after it is delivered"))
    if o.is_errand:  # the service merchant is not reviewed; the courier is graded via rateOrder
        raise UserError(_("You cannot rate this"))
    rating = data["rating"]  # checked by ReviewInput
    Review.objects.update_or_create(
        order=o, defaults={"restaurant": o.restaurant, "rating": rating,
                           "description": (data.get("description") or "")[:2000]},
    )
    return S.order(o)


# ---------------- chat with the courier ----------------

def may_chat(order, user, office):
    """The order's customer, its courier, or office staff who may read order chats. The chat subscription shares it."""
    return (user.pk == order.user_id
            or (order.rider_id is not None and order.rider.is_active and order.rider.user_id == user.pk)
            or (office and user.has_perm("orders.view_chatmessage")))


def chat_closed(order):
    """Writing ends CHAT_CLOSE_HOURS after delivery or cancellation; the history stays readable."""
    ended = order.delivered_at or order.cancelled_at
    return bool(settings.CHAT_CLOSE_HOURS and order.order_status in CLOSED_STATUSES and ended
                and timezone.now() - ended >= timedelta(hours=settings.CHAT_CLOSE_HOURS))


def _chat_refused(message):
    # not a GraphQL error: installed apps show `message` when `success` is false
    return {"success": False, "message": message, "data": None}


def _chat_order(info, order_id):
    user = ctx(info).require_user()
    o = Order.objects.select_related("rider__user").filter(pk=inputs.pk(order_id, "order")).first()
    if o is None or not may_chat(o, user, ctx(info).is_office):
        raise UserError(_("Order not found"))
    return o, user


@query.field("chat")
@guarded
def resolve_chat(obj, info, order):
    o, _user = _chat_order(info, order)
    return [S.chat_message(m) for m in o.chat.select_related("sender__rider")]


@mutation.field("sendChatMessage")
@guarded
def resolve_send_chat(obj, info, message, orderId):
    o, user = _chat_order(info, orderId)
    data = as_dict(message, "message")
    text = (data.get("message") or "").strip()
    if not text:
        return _chat_refused(_("Empty message"))
    if chat_closed(o) and not (ctx(info).is_office and user.has_perm("orders.view_chatmessage")):
        return _chat_refused(_("The chat for this order is closed"))
    try:
        limit_chat(user)
    except UserError as e:
        return _chat_refused(str(e))
    m = ChatMessage.objects.create(order=o, sender=user, message=text[:2000])
    transaction.on_commit(lambda: pubsub.publish(pubsub.ch_chat(o.pk), {"message": m.pk}))
    _push_chat(o, user, text)
    return {"success": True, "message": "", "data": S.chat_message(m)}


def _push_chat(order, sender, text):
    from apps.accounts.push import send_push

    if order.user_id == sender.pk and order.rider_id:
        target = order.rider.user if order.rider.is_active else None
    else:
        target = order.user
    if target and target.pk != sender.pk:
        send_push(target.notification_token, sender.name or order.order_id, text[:120],
                  {"type": "chat", "orderId": str(order.pk)})


# ---------------- support tickets ----------------

@mutation.field("createSupportTicket")
@guarded
def resolve_create_ticket(obj, info, ticketInput):
    user = ctx(info).require_user()
    data = as_dict(ticketInput, "ticketInput")
    order = None
    if data.get("orderId"):
        order = Order.objects.filter(user=user).filter(
            Q(order_id=data["orderId"]) | Q(pk=data["orderId"] if is_id(data["orderId"]) else None)
        ).first()
    t = SupportTicket.objects.create(
        user=user, title=(data.get("title") or _("Support request"))[:200],
        description=data.get("description") or "", category=(data.get("category") or "")[:60],
        order=order, other_details=data.get("otherDetails") or "",
    )
    return S.ticket(t)


@query.field("getSingleUserSupportTickets")
@guarded
def resolve_my_tickets(obj, info, input=None):
    user = ctx(info).require_user()
    data = (input or {}).get("filters") or {}
    start, limit = window(data.get("page"), data.get("limit"), default=10)
    page_no = start // limit + 1
    qs = SupportTicket.objects.filter(user=user)
    total = qs.count()
    tickets = qs[start: start + limit]
    return {
        "tickets": [S.ticket(t) for t in tickets],
        "docsCount": total,
        "totalPages": max((total + limit - 1) // limit, 1),
        "currentPage": page_no,
    }


def _my_ticket(info, ticket_id):
    user = ctx(info).require_user()
    t = SupportTicket.objects.filter(pk=ticket_id, user=user).first()
    if t is None:
        raise UserError(_("Ticket not found"))
    return t


@query.field("getSingleSupportTicket")
@guarded
def resolve_ticket(obj, info, ticketId):
    return S.ticket(_my_ticket(info, ticketId))


@query.field("getTicketMessages")
@guarded
def resolve_ticket_messages(obj, info, input):
    data = as_dict(input, "input")
    t = _my_ticket(info, data.get("ticket"))
    start, limit = window(data.get("page"), data.get("limit"))
    page_no = start // limit + 1
    qs = t.messages.all()
    total = qs.count()
    t.messages.filter(sender_type=TicketMessage.SenderType.ADMIN, is_read=False).update(is_read=True)
    return {
        "messages": [S.ticket_message(m) for m in qs[start: start + limit]],
        "ticket": S.ticket(t),
        "page": page_no,
        "totalPages": max((total + limit - 1) // limit, 1),
        "docsCount": total,
    }


@mutation.field("createMessage")
@guarded
def resolve_ticket_message(obj, info, messageInput):
    data = as_dict(messageInput, "messageInput")
    t = _my_ticket(info, data.get("ticket"))
    content = (data.get("content") or "").strip()
    if not content:
        raise UserError(_("Empty message"))
    m = TicketMessage.objects.create(
        ticket=t, sender=t.user, sender_type=TicketMessage.SenderType.USER, content=content[:5000]
    )
    if t.status == SupportTicket.Status.CLOSED:
        t.status = SupportTicket.Status.OPEN
    t.save(update_fields=["status", "updated_at"])
    return S.ticket_message(m)
