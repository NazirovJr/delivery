"""SEC-7: short access tokens, rotating refresh tokens, the office claim, websocket re-validation."""
from datetime import timedelta

import jwt
import pytest
from asgiref.sync import async_to_sync
from django.utils import timezone
from graphql import GraphQLError

from apps.accounts import otp
from apps.accounts.models import OtpCode, RefreshToken, User
from apps.api import ws
from apps.api.auth import claims_still_valid, issue_session, issue_token, user_from_authorization
from apps.delivery.models import Rider

from .conftest import token_for

REFRESH = "mutation($t:String!){refreshToken(token:$t){userId token tokenExpiration refreshToken refreshTokenExpiration}}"
LOGOUT = "mutation($t:String!){revokeRefreshToken(token:$t)}"
RIDER_LOGIN = ('mutation{riderLogin(username:"rider1",password:"rider-pass-1"){token tokenExpiration refreshToken '
               'refreshTokenExpiration}}')
STORE_LOGIN = ('mutation{restaurantLogin(username:"osh-markazi",password:"secret-pass-1"){token tokenExpiration '
               'refreshToken refreshTokenExpiration restaurantId}}')
OFFICE_LOGIN = ('mutation{officeLogin(username:"boss",password:"boss-pass-1"){token tokenExpiry refreshToken '
                'refreshTokenExpiration}}')
OFFICE_Q = "{ officeRiders { _id } }"


@pytest.fixture
def boss(db):
    return User.objects.create_superuser("boss", password="boss-pass-1", role=User.Role.STAFF)


def ttl(token):
    c = jwt.decode(token, options={"verify_signature": False})
    return timedelta(seconds=c["exp"] - c["iat"])


def refresh(api, token, **kw):
    return api(REFRESH, {"t": token}, **kw)


# ---------- issuing ----------

def test_access_ttl_depends_on_role(settings, boss, rider, store_user, customer):
    assert ttl(issue_token(boss)[0]) == settings.JWT_ACCESS_TTL_STAFF == timedelta(minutes=15)
    for u in (rider.user, store_user, customer):
        assert ttl(issue_token(u)[0]) == settings.JWT_ACCESS_TTL == timedelta(days=1)


def test_every_sign_in_returns_a_refresh_token(api, boss, rider, restaurant, customer):
    for q, key in ((RIDER_LOGIN, "riderLogin"), (STORE_LOGIN, "restaurantLogin"), (OFFICE_LOGIN, "officeLogin")):
        got = api(q)[key]
        assert got["refreshToken"] and got["refreshTokenExpiration"] > timezone.now().timestamp()
    assert api(STORE_LOGIN)["restaurantLogin"]["tokenExpiration"]

    phone = "+992900000777"
    code = "123456"
    OtpCode.objects.create(phone=phone, code_hash=otp._hash(phone, code), expires_at=timezone.now() + timedelta(minutes=5))
    got = api("mutation($o:String!,$p:String){verifyOtp(otp:$o,phone:$p){result token refreshToken "
              "refreshTokenExpiration}}", {"o": code, "p": phone})["verifyOtp"]
    assert got["result"] and got["token"] and got["refreshToken"]


def test_refresh_token_is_stored_hashed(api, rider):
    raw = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    row = RefreshToken.objects.get()
    assert raw not in (row.token_hash, str(row.claims)) and len(row.token_hash) == 64
    assert row.expires_at - timezone.now() > timedelta(days=29)


# ---------- exchange and rotation ----------

def test_exchange_gives_a_working_pair_and_rotates(api, rider):
    first = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    got = refresh(api, first)["refreshToken"]
    assert got["refreshToken"] != first and got["userId"] == str(rider.user.pk)
    user, _claims = user_from_authorization(got["token"])
    assert user == rider.user
    assert api("{ riderOrders { _id } }", token=got["token"])["riderOrders"] == []
    again = refresh(api, got["refreshToken"])["refreshToken"]  # the new one keeps rotating
    assert again["refreshToken"] not in (first, got["refreshToken"])


def test_replaying_a_rotated_token_revokes_the_family(api, rider):
    first = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    second = refresh(api, first)["refreshToken"]["refreshToken"]
    err = refresh(api, first, expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"
    # the thief's replay also killed the legitimate holder's newest token
    err = refresh(api, second, expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"
    assert not RefreshToken.objects.filter(revoked_at__isnull=True).exists()


def test_other_sessions_of_the_same_user_survive_a_replay(api, rider):
    a = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    b = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    refresh(api, a)
    refresh(api, a, expect_errors=True)
    assert refresh(api, b)["refreshToken"]["token"]


def test_expired_and_unknown_refresh_tokens_are_refused(api, rider):
    raw = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    assert refresh(api, "nonsense", expect_errors=True)["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"
    RefreshToken.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
    assert refresh(api, raw, expect_errors=True)["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"


def test_expiry_slides_with_every_use(api, rider):
    raw = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    RefreshToken.objects.update(expires_at=timezone.now() + timedelta(days=1))
    refresh(api, raw)
    assert RefreshToken.objects.filter(used_at__isnull=True).get().expires_at - timezone.now() > timedelta(days=29)


def test_password_change_or_block_kills_refresh(api, rider):
    raw = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    rider.user.set_password("another-pass-9")
    rider.user.save()
    assert refresh(api, raw, expect_errors=True)["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"

    rider.user.set_password("rider-pass-1")
    rider.user.save()
    raw = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    rider.user.is_active = False
    rider.user.save()
    assert refresh(api, raw, expect_errors=True)["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"


def test_token_version_bump_kills_refresh(api, rider):
    raw = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    User.objects.filter(pk=rider.user.pk).update(token_version=5)
    assert refresh(api, raw, expect_errors=True)["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"


def test_logout_revokes_the_session(api, rider):
    raw = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    newer = refresh(api, raw)["refreshToken"]["refreshToken"]
    assert api(LOGOUT, {"t": newer})["revokeRefreshToken"] is True
    assert refresh(api, newer, expect_errors=True)["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"
    assert api(LOGOUT, {"t": "unknown"})["revokeRefreshToken"] is True  # idempotent, reveals nothing


def test_refresh_is_throttled_per_address(api, rider, settings):
    settings.THROTTLE_REFRESH_PER_IP = 3
    for _ in range(3):
        refresh(api, "nonsense", expect_errors=True, ip="10.1.1.1")
    msg = refresh(api, "nonsense", expect_errors=True, ip="10.1.1.1")["errors"][0]["message"]
    assert "15" in msg
    assert "15" not in refresh(api, "nonsense", expect_errors=True, ip="10.1.1.2")["errors"][0]["message"]


def test_exist_checks_stay_throttled(api, db):  # SEC-1, still in place
    for _ in range(31):
        api('mutation{phoneExist(phone:"+992900000999")}', ip="10.2.2.2", expect_errors=True)
    assert "15" in api('mutation{phoneExist(phone:"+992900000999")}', ip="10.2.2.2", expect_errors=True)["errors"][0]["message"]


# ---------- claims carried through a refresh ----------

def test_store_and_office_claims_survive_a_refresh(api, boss, restaurant):
    store = api(STORE_LOGIN)["restaurantLogin"]
    new = refresh(api, store["refreshToken"])["refreshToken"]["token"]
    assert jwt.decode(new, options={"verify_signature": False})["rid"] == restaurant.pk

    office = api(OFFICE_LOGIN)["officeLogin"]
    new = refresh(api, office["refreshToken"])["refreshToken"]["token"]
    assert jwt.decode(new, options={"verify_signature": False})["office"] is True
    assert api(OFFICE_Q, token=new)["officeRiders"] == []


def test_office_refresh_dies_when_staff_rights_are_withdrawn(api, boss):
    raw = api(OFFICE_LOGIN)["officeLogin"]["refreshToken"]
    User.objects.filter(pk=boss.pk).update(is_staff=False)
    assert refresh(api, raw, expect_errors=True)["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"


# ---------- the office claim ----------

def test_office_operations_need_the_office_claim(api, boss, restaurant):
    assert api(OFFICE_Q, token=token_for(boss))["officeRiders"] == []
    for extra in ({"office": False}, {"rid": restaurant.pk, "office": None}):
        err = api(OFFICE_Q, token=issue_token(boss, **extra)[0], expect_errors=True)
        assert err["errors"][0]["extensions"]["code"] == "FORBIDDEN"
    # the store and courier apps' tokens are no office pass, even for a staff user
    assert api("{ officeMe { username } }", token=issue_token(boss, rid=restaurant.pk)[0])["officeMe"] is None
    assert api("{ officeMe { username } }", token=token_for(boss))["officeMe"] == {"username": "boss"}


def test_staff_store_access_needs_the_office_claim(api, boss, restaurant):
    q = "mutation($id:String!){toggleStoreAvailability(restaurantId:$id){_id}}"
    err = api(q, {"id": str(restaurant.pk)}, token=issue_token(boss, rid=restaurant.pk)[0], expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "FORBIDDEN"
    assert api(q, {"id": str(restaurant.pk)}, token=token_for(boss))["toggleStoreAvailability"]


# ---------- websocket: re-check before each event ----------

class _Results:
    """A stand-in for a subscription's result stream."""

    def __init__(self, n=3):
        self.left, self.closed = n, False

    async def __anext__(self):
        if self.left == 0:
            raise StopAsyncIteration
        self.left -= 1
        return {"data": self.left}

    async def aclose(self):
        self.closed = True


class _Socket:
    def __init__(self, user, claims):
        self.scope = {"dastras_ctx": ws.Ctx(user=user, claims=claims)}


def _next(results, socket):
    return async_to_sync(ws._Checked(results, socket).__anext__)()


@pytest.mark.django_db(transaction=True)  # the check reads the database in a pool thread
def test_events_go_out_while_the_token_is_good(rider):
    token, _ = issue_token(rider.user)
    user, claims = user_from_authorization(token)
    assert _next(_Results(), _Socket(user, claims)) == {"data": 2}


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("how", ["version", "blocked", "expired"])
def test_events_stop_once_the_session_is_revoked(rider, how):
    token, _ = issue_token(rider.user)
    user, claims = user_from_authorization(token)
    socket, results = _Socket(user, claims), _Results()
    assert _next(results, socket) == {"data": 2}  # also warms the revocation cache
    if how == "version":
        User.objects.filter(pk=user.pk).update(token_version=user.token_version + 1)
        from apps.api.auth import drop_session_state

        drop_session_state(user.pk)
    elif how == "blocked":
        user.is_active = False
        user.save()  # the signal bumps token_version and drops the cached state
    else:
        claims["exp"] = int(timezone.now().timestamp()) - 1
    with pytest.raises(GraphQLError) as e:
        _next(results, socket)
    assert e.value.extensions["code"] == "UNAUTHENTICATED"
    assert results.closed and results.left == 1  # the event was read but not handed on


@pytest.mark.django_db(transaction=True)
def test_a_save_drops_the_cached_state(rider):
    user, claims = user_from_authorization(issue_token(rider.user)[0])
    assert claims_still_valid(claims)
    user.set_password("x-new-pass-123")
    user.save()  # no manual cache drop: the post_save hook does it
    assert not claims_still_valid(claims)


def test_the_cache_spares_the_database(rider, django_assert_num_queries):
    _, claims = user_from_authorization(issue_token(rider.user)[0])
    assert claims_still_valid(claims)
    with django_assert_num_queries(0):
        assert claims_still_valid(claims)


def test_anonymous_connections_are_left_alone():
    assert claims_still_valid({})


# ---------- push token ----------

PUSH = "mutation($t:String){pushToken(token:$t){_id}}"


def push_token_of(user):
    return User.objects.values_list("notification_token", flat=True).get(pk=user.pk)


def test_logout_of_a_live_session_drops_the_push_token(api, rider):
    raw = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    api(PUSH, {"t": "phone-a"}, token=token_for(rider.user))
    api(LOGOUT, {"t": raw})
    assert push_token_of(rider.user) == ""


@pytest.mark.parametrize("how", ["unknown", "rotated", "revoked", "expired", "outdated"])
def test_a_dead_refresh_token_leaves_the_push_token_alone(api, rider, how):
    raw = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    if how == "rotated":
        refresh(api, raw)
    elif how == "revoked":
        api(LOGOUT, {"t": raw})
    elif how == "expired":
        RefreshToken.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
    elif how == "outdated":
        User.objects.filter(pk=rider.user.pk).update(token_version=5)
    User.objects.filter(pk=rider.user.pk).update(notification_token="phone-b")  # the other device
    api(LOGOUT, {"t": "nonsense" if how == "unknown" else raw})
    assert push_token_of(rider.user) == "phone-b"


@pytest.mark.parametrize("query", [
    'mutation{riderLogin(username:"rider1",password:"rider-pass-1",notificationToken:"dev-1"){userId}}',
    'mutation{restaurantLogin(username:"osh-markazi",password:"secret-pass-1",notificationToken:"dev-1"){token}}',
    'mutation{officeLogin(username:"boss",password:"boss-pass-1",notificationToken:"dev-1"){token}}',
])
def test_a_sign_in_takes_the_push_token_from_other_accounts(api, boss, rider, restaurant, customer, query):
    User.objects.filter(pk=customer.pk).update(notification_token="dev-1")
    api(query)
    assert push_token_of(customer) == ""
    assert User.objects.filter(notification_token="dev-1").count() == 1


@pytest.mark.parametrize("name", ["pushToken", "saveRestaurantToken", "officeSaveToken"])
def test_saving_a_push_token_takes_it_from_other_accounts(api, boss, rider, restaurant, customer, name):
    owner = {"pushToken": customer, "saveRestaurantToken": restaurant.staff.get(), "officeSaveToken": boss}[name]
    User.objects.filter(pk=rider.user.pk).update(notification_token="dev-1")
    sel = "" if name == "officeSaveToken" else "{_id}"
    api(f'mutation{{{name}(token:"dev-1"){sel}}}', token=token_for(owner))
    assert push_token_of(owner) == "dev-1" and push_token_of(rider.user) == ""


def test_clearing_a_push_token_touches_nobody_else(api, rider, customer):
    api(PUSH, {"t": ""}, token=token_for(customer))
    User.objects.filter(pk=customer.pk).update(notification_token="dev-2")
    api(PUSH, {"t": ""}, token=token_for(rider.user))
    assert push_token_of(customer) == "dev-2"


# ---------- blocked courier ----------

RIDER_Q = "{ riderOrders { _id } }"


def code(result):
    return result["errors"][0]["extensions"]["code"]


@pytest.mark.parametrize("how", ["password", "user", "courier"])
def test_sessions_ended_by_the_server_stop_pushes(rider, how):
    rider.user.set_push_token("dev-1")
    if how == "courier":
        rider.is_active = False
        rider.save()
    else:
        rider.user.set_password("another-pass-9") if how == "password" else setattr(rider.user, "is_active", False)
        rider.user.save()
    rider.user.save()  # a later save of the same object does not bring the token back
    assert push_token_of(rider.user) == ""


def test_blocking_a_courier_ends_access_and_unblocking_allows_a_new_sign_in(api, rider):
    session = api(RIDER_LOGIN)["riderLogin"]
    rider.is_active = False
    rider.save()
    assert code(api(RIDER_Q, token=session["token"], expect_errors=True)) == "UNAUTHENTICATED"
    assert code(refresh(api, session["refreshToken"], expect_errors=True)) == "UNAUTHENTICATED"
    assert api(RIDER_LOGIN, expect_errors=True)["errors"]
    rider.is_active = True
    rider.save()
    assert code(refresh(api, session["refreshToken"], expect_errors=True)) == "UNAUTHENTICATED"
    assert api(RIDER_Q, token=api(RIDER_LOGIN)["riderLogin"]["token"])["riderOrders"] == []


def test_a_blocked_courier_is_refused_even_with_a_current_token(api, rider):
    raw = api(RIDER_LOGIN)["riderLogin"]["refreshToken"]
    Rider.objects.filter(pk=rider.pk).update(is_active=False)  # no signal, so the version stays
    assert code(api(RIDER_Q, token=token_for(rider.user), expect_errors=True)) == "UNAUTHENTICATED"
    assert code(refresh(api, raw, expect_errors=True)) == "UNAUTHENTICATED"


def test_other_roles_keep_their_session_with_an_inactive_courier_profile(api, rider):
    User.objects.filter(pk=rider.user.pk).update(role=User.Role.CUSTOMER)
    Rider.objects.filter(pk=rider.pk).update(is_active=False)
    user = User.objects.get(pk=rider.user.pk)
    assert code(api(RIDER_Q, token=token_for(user), expect_errors=True)) == "FORBIDDEN"
    assert refresh(api, issue_session(user)[2])["refreshToken"]["token"]


# ---------- changing a password ----------

CHANGE = "mutation($o:String!,$n:String!){changePassword(oldPassword:$o,newPassword:$n)}"
EDIT_RIDER = "mutation($v:RiderInput!){editRider(riderInput:$v){_id}}"


def change(api, user, old, new="brand-new-pass-7", **kw):
    return api(CHANGE, {"o": old, "n": new}, token=token_for(User.objects.get(pk=user.pk)), **kw)


def test_wrong_old_passwords_are_limited(api, rider):
    for _ in range(5):
        change(api, rider.user, "wrong", expect_errors=True, ip="10.3.3.3")
    err = change(api, rider.user, "rider-pass-1", expect_errors=True, ip="10.3.3.3")
    assert err["errors"][0]["extensions"]["reason"] == "RATE_LIMITED"
    assert change(api, rider.user, "rider-pass-1", ip="10.3.3.4")["changePassword"]


def test_correct_password_changes_do_not_use_up_attempts(api, rider):
    old = "rider-pass-1"
    for i in range(25):
        change(api, rider.user, old, f"brand-new-pass-{i}")
        old = f"brand-new-pass-{i}"


def test_a_short_new_password_is_refused(api, rider):
    assert change(api, rider.user, "rider-pass-1", "short", expect_errors=True)["errors"]
    assert User.objects.get(pk=rider.user.pk).check_password("rider-pass-1")


@pytest.mark.parametrize("data", [
    {"password": "brand-new-pass-7"},
    {"password": "brand-new-pass-7", "oldPassword": "wrong"},
    {"password": "short", "oldPassword": "rider-pass-1"},
])
def test_edit_rider_refuses_a_password_change(api, rider, data):
    assert api(EDIT_RIDER, {"v": {**data, "name": "Other"}}, token=token_for(rider.user), expect_errors=True)["errors"]
    user = User.objects.get(pk=rider.user.pk)
    assert user.check_password("rider-pass-1") and user.name == "Farrukh"


def test_edit_rider_changes_the_password_with_the_old_one(api, rider):
    api(EDIT_RIDER, {"v": {"password": "brand-new-pass-7", "oldPassword": "rider-pass-1"}}, token=token_for(rider.user))
    assert User.objects.get(pk=rider.user.pk).check_password("brand-new-pass-7")


def test_issue_session_returns_both_tokens(rider):
    token, exp, refresh_token, refresh_exp = issue_session(rider.user, rid=7)
    assert RefreshToken.objects.get().claims == {"rid": 7} and refresh_exp > exp
    assert jwt.decode(token, options={"verify_signature": False})["rid"] == 7 and refresh_token
