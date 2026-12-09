"""Malformed client input: a GraphQL error with a readable message, never a crash (audit B22)."""
import pytest
from django.contrib.auth.models import Permission

from apps.accounts.models import User
from apps.api import inputs
from apps.core.validators import is_id, parse_point

from .conftest import token_for

INF = float("inf")


def clean(body):
    """Errors that are ours (readable), not the hidden «Internal server error»."""
    msgs = [e["message"] for e in body["errors"]]
    assert "Internal server error" not in msgs, msgs
    return msgs


def office_token(*perms):
    u = User.objects.create_user(f"off-{User.objects.count()}", password="secret-pass-3", is_staff=True)
    for p in perms:
        app, code = p.split(".")
        u.user_permissions.add(Permission.objects.get(content_type__app_label=app, codename=code))
    return token_for(u, office=True)


# ---- every input scalar: malformed values ----

ADDRESS = "mutation($v: AddressInput!) { createAddress(addressInput: $v) { _id } }"
EDIT_ADDRESS = "mutation($v: AddressInput!) { editAddress(addressInput: $v) { _id } }"
REVIEW = "mutation($v: ReviewInput!) { reviewOrder(reviewInput: $v) { _id } }"
CHAT = 'mutation($v: ChatMessageInput!) { sendChatMessage(message: $v, orderId: "1") { success } }'
UPDATE_USER = "mutation($v: UpdateUser) { updateUser(updateUserInput: $v) { _id } }"
CREATE_USER = "mutation($v: UserInput) { createUser(userInput: $v) { userId } }"
TICKET = "mutation($v: SupportTicketInput!) { createSupportTicket(ticketInput: $v) { _id } }"
TICKET_MSG = "mutation($v: MessageInput!) { createMessage(messageInput: $v) { _id } }"
TICKETS = "query($v: SingleUserSupportTicketsInput) { getSingleUserSupportTickets(input: $v) { docsCount } }"
TICKET_MSGS = "query($v: TicketMessagesInput!) { getTicketMessages(input: $v) { docsCount } }"
PLACE = """mutation($v: [OrderInput!]!, $a: AddressInput!, $s: ScheduleData) { placeOrder(restaurant: "1", orderInput: $v,
  paymentMethod: "COD", tipping: 0, taxationAmount: 0, address: $a, orderDate: "", isPickedUp: false,
  deliveryCharges: 0, scheduleData: $s) { _id } }"""
RIDER = "mutation($v: RiderInput!) { editRider(riderInput: $v) { _id } }"
SCHEDULE = """mutation($v: [DayScheduleInput!]!) { updateWorkSchedule(riderId: "1", workSchedule: $v, timeZone: "UTC")
  { _id } }"""
RIDER_BANK = 'mutation($v: BussinessDetailsInput) { updateRiderBussinessDetails(id: "1", bussinessDetails: $v) { _id } }'
RIDER_LICENSE = 'mutation($v: LicenseDetailsInput) { updateRiderLicenseDetails(id: "1", licenseDetails: $v) { _id } }'
RIDER_VEHICLE = 'mutation($v: VehicleDetailsInput) { updateRiderVehicleDetails(id: "1", vehicleDetails: $v) { _id } }'
TIMINGS = 'mutation($v: [TimingsInput]) { updateTimings(id: "1", openingTimes: $v) { _id } }'
EARNINGS = """query($p: PaginationInput, $d: DateFilter, $u: UserTypeEnum, $o: OrderTypeEnum, $m: PaymentMethodEnum) {
  earnings(pagination: $p, dateFilter: $d, userType: $u, orderType: $o, paymentMethod: $m) { message } }"""
HERE = {"latitude": 1, "longitude": 1}

SCALAR_CASES = [
    (ADDRESS, {"v": "text"}),
    (ADDRESS, {"v": {"latitude": "nan", "longitude": 1}}),
    (ADDRESS, {"v": {"latitude": 91, "longitude": 1}}),
    (ADDRESS, {"v": {"latitude": 1}}),
    (ADDRESS, {"v": {"latitude": 1, "longitude": 1, "_id": "x" * 5000}}),
    (EDIT_ADDRESS, {"v": {"_id": "abc"}}),
    (EDIT_ADDRESS, {"v": {"_id": [1]}}),
    (REVIEW, {"v": {"order": "1"}}),
    (REVIEW, {"v": {"order": "1", "rating": 9}}),
    (REVIEW, {"v": {"order": "x", "rating": 5}}),
    (CHAT, {"v": {"message": "x" * 3000}}),
    (CHAT, {"v": {"message": 5}}),
    (UPDATE_USER, {"v": {"name": "x" * 500}}),
    (UPDATE_USER, {"v": {"phoneIsVerified": "yes"}}),
    (CREATE_USER, {"v": {"password": "x" * 1000}}),
    (TICKET, {"v": {"title": ["a"]}}),
    (TICKET, {"v": {"description": "x" * 99999}}),
    (TICKET_MSG, {"v": {"content": "hi"}}),
    (TICKET_MSG, {"v": {"ticket": -1, "content": "hi"}}),
    (TICKETS, {"v": {"filters": {"page": {"a": 1}}}}),
    (TICKETS, {"v": {"filters": "all"}}),
    (TICKET_MSGS, {"v": {"page": 1}}),
    (TICKET_MSGS, {"v": {"ticket": "1", "limit": [5]}}),
    (PLACE, {"v": [{"food": 1}], "a": HERE}),
    (PLACE, {"v": [{"food": 1, "variation": 1, "quantity": -3}], "a": HERE}),
    (PLACE, {"v": [{"food": 1, "variation": 1, "quantity": 1, "addons": [{"_id": "z"}]}], "a": HERE}),
    (PLACE, {"v": ["x"], "a": HERE}),
    (PLACE, {"v": [{"food": 1, "variation": 1, "quantity": 1}], "a": HERE, "s": [1]}),
    (RIDER, {"v": {"name": {"first": "x"}}}),
    (RIDER, {"v": {"password": "p" * 1000}}),
    (SCHEDULE, {"v": [{"day": "FUN", "enabled": True, "slots": []}]}),
    (SCHEDULE, {"v": [{"day": "MON", "enabled": True, "slots": [{"startTime": "9am", "endTime": "10:00"}]}]}),
    (RIDER_BANK, {"v": {"bankName": "b" * 300}}),
    (RIDER_BANK, {"v": [1]}),
    (RIDER_LICENSE, {"v": {"number": {"a": 1}}}),
    (RIDER_VEHICLE, {"v": {"image": "i" * 300}}),
    (TIMINGS, {"v": [{"day": "MON", "times": [{"startTime": ["25", "00"], "endTime": ["10", "00"]}]}]}),
    (TIMINGS, {"v": [{"day": "MON", "times": [{"startTime": "09:00", "endTime": ["10", "00"]}]}]}),
    (EARNINGS, {"p": {"page": {"a": 1}}}),
    (EARNINGS, {"d": {"k": "v" * 300}}),
    (EARNINGS, {"u": "X" * 100}),
    (EARNINGS, {"o": {"a": 1}}),
    (EARNINGS, {"m": 12345678901234567890}),
]


@pytest.mark.parametrize("query,variables", SCALAR_CASES)
def test_malformed_scalar_is_a_clean_error(api, restaurant, customer, query, variables):
    body = api(query, variables, token=token_for(customer), expect_errors=True)
    assert clean(body)


def test_literal_in_query_is_checked_too(api, customer):
    q = "mutation { createAddress(addressInput: {latitude: 1, longitude: 1, label: 5}) { _id } }"
    assert clean(api(q, token=token_for(customer), expect_errors=True))


def test_valid_address_still_works(api, customer):
    res = api(ADDRESS, {"v": {"latitude": 39.5, "longitude": 67.6, "label": "Home", "deliveryAddress": "Rudaki 1",
                              "__typename": "Address", "selected": True}}, token=token_for(customer))
    assert res["createAddress"]


def test_long_geocoded_address_is_cut_not_refused(api, customer):
    res = api(ADDRESS, {"v": {"latitude": 39.5, "longitude": 67.6, "label": "Home", "deliveryAddress": "Rudaki " * 100}},
              token=token_for(customer))
    assert res["createAddress"]
    assert len(customer.addresses.get().delivery_address) == 255


def test_landmark_is_kept_cut_at_255_and_can_be_cleared(api, customer):
    tok = token_for(customer)
    note = "gate" * 100
    api(ADDRESS, {"v": {"latitude": 39.5, "longitude": 67.6, "label": "Home", "deliveryAddress": "Rudaki 1",
                        "details": note[:200]}}, token=tok)
    a = customer.addresses.get()
    assert a.details == note[:200]
    api(ADDRESS, {"v": {"latitude": 39.5, "longitude": 67.6, "label": "Home", "deliveryAddress": "Rudaki 2",
                        "details": note * 2}}, token=tok)
    assert max(len(x.details) for x in customer.addresses.all()) == 255
    api(EDIT_ADDRESS, {"v": {"_id": str(a.pk), "details": ""}}, token=tok)
    a.refresh_from_db()
    assert a.details == ""


# ---- ids, coordinates, amounts reaching resolvers as plain arguments ----

@pytest.mark.parametrize("query", [
    'mutation { deleteAddress(id: "abc") { _id } }',
    'mutation { selectAddress(id: "99999999999999999999999") { _id } }',
    'mutation { addFavourite(id: "x") { _id } }',
    'mutation { abortOrder(id: "x") { _id } }',
    'query { order(id: "x") { _id } }',
    'query { orderTracking(id: "99999999999999999999") { _id } }',
    'query { chat(order: "x") { _id } }',
    'mutation { coupon(coupon: "A", restaurantId: "x") { success } }',
    'query { relatedItems(itemId: "x", restaurantId: "1") }',
    'query { popularItems(restaurantId: "x") { id } }',
    'query { subCategoriesByParentId(parentCategoryId: "x") { _id } }',
    'query { reviewsByRestaurant(restaurant: "x") { total } }',
])
def test_bad_id_argument(api, customer, query):
    body = api(query, token=token_for(customer), expect_errors=True)
    assert clean(body)


def test_restaurant_with_huge_id_is_not_found(api, db):
    assert api('query { restaurant(id: "99999999999999999999") { _id } }')["restaurant"] is None


@pytest.mark.parametrize("lat,lng", [(91, 0), (0, 181), (-90.5, 0)])
def test_out_of_range_coordinates(api, lat, lng):
    q = "query($a: Float!, $b: Float!) { topRatedVendors(latitude: $a, longitude: $b) { _id } }"
    assert clean(api(q, {"a": lat, "b": lng}, expect_errors=True))


@pytest.mark.parametrize("lat,lng", [(float("nan"), 1), (1, INF), (-INF, 1), (True, 1), ("x", 1), (None, 1), (95, 1),
                                     (1, -181)])
def test_parse_point_rejects(lat, lng):
    with pytest.raises(Exception):  # noqa: B017
        parse_point(lat, lng)


def test_parse_point_accepts():
    p = parse_point("39.5", 67.6)
    assert (p.y, p.x, p.srid) == (39.5, 67.6, 4326)


@pytest.mark.parametrize("value,ok", [(1, True), ("12", True), (2**63 - 1, True), (2**63, False), (0, False),
                                      (-1, False), ("", False), ("1e3", False), ("²", False), (True, False),
                                      (None, False), (1.5, False)])
def test_is_id(value, ok):
    assert is_id(value) is ok


def test_rider_location_rejects_range(api, rider):
    q = "mutation($a: String!, $b: String!) { updateRiderLocation(latitude: $a, longitude: $b) { _id } }"
    tok = token_for(rider.user)
    assert clean(api(q, {"a": "100", "b": "1"}, token=tok, expect_errors=True))
    assert clean(api(q, {"a": "nan", "b": "1"}, token=tok, expect_errors=True))
    assert api(q, {"a": "39.5", "b": "67.6"}, token=tok)["updateRiderLocation"]


@pytest.mark.parametrize("amount", [-5, 0, 1e300])
def test_withdraw_amount_limits(api, rider, amount):
    q = "mutation($a: Float!) { createWithdrawRequest(requestAmount: $a) { _id } }"
    assert clean(api(q, {"a": amount}, token=token_for(rider.user), expect_errors=True))


def test_earnings_bad_date(api, rider):
    q = 'query { riderEarningsGraph(riderId: "%d", startDate: "2024-13-45") { totalCount } }' % rider.pk
    assert clean(api(q, token=token_for(rider.user), expect_errors=True))


PLACE_FULL = """mutation($r: String!, $a: AddressInput!, $v: [OrderInput!]!, $d: String!) { placeOrder(restaurant: $r,
  orderInput: $v, paymentMethod: "COD", tipping: 0, taxationAmount: 0, address: $a, orderDate: $d, isPickedUp: false,
  deliveryCharges: 0) { _id } }"""


@pytest.mark.parametrize("patch", [
    {"d": "2030-13-45T00:00:00"}, {"r": "abc"}, {"r": "99999999999999999999"}, {"a": {"latitude": 39.5}},
])
def test_place_order_bad_values(api, customer, restaurant, menu, patch):
    variables = {"r": str(restaurant.pk), "a": {"latitude": 39.5, "longitude": 67.6}, "d": "",
                 "v": [{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}], **patch}
    assert clean(api(PLACE_FULL, variables, token=token_for(customer), expect_errors=True))


# ---- office ----

MERCHANT = "mutation($v: OfficeMerchantInput!) { officeSaveMerchant(input: $v) { id } }"


@pytest.mark.parametrize("patch", [
    {"minimumOrder": 1e300}, {"minimumOrder": -1}, {"latitude": 123}, {"longitude": -200}, {"name": ""},
    {"openingTimes": [{"day": "MON", "times": [{"startTime": ["99", "00"], "endTime": ["1", "0"]}]}]},
    {"zoneId": "zzz"}, {"shopTypeId": "99999999999999999999"}, {"deliveryTime": 100000},
])
def test_office_merchant_bad_values(api, zone, patch):
    v = {"name": "Cafe", "address": "Rudaki", "latitude": 39.5, "longitude": 67.6, **patch}
    assert clean(api(MERCHANT, {"v": v}, token=office_token("catalog.change_restaurant"), expect_errors=True))


@pytest.mark.parametrize("query", [
    'query { officeMenu(restaurantId: "x") { _id } }',
    'mutation { officeAcceptOrder(orderId: "x") { _id } }',
    'mutation { officeDeleteFood(id: "x") }',
    'mutation { officeAssignRider(orderId: "99999999999999999999", riderId: "1") { _id } }',
])
def test_office_bad_ids(api, restaurant, query):
    tok = office_token("catalog.change_restaurant", "orders.change_order", "delivery.view_rider")
    assert clean(api(query, token=tok, expect_errors=True))


def test_addon_group_size_capped(api, restaurant):
    q = "mutation($v: OfficeAddonInput!) { officeSaveAddon(input: $v) { _id } }"
    v = {"restaurantId": str(restaurant.pk), "title": "Sauce", "quantityMinimum": 0, "quantityMaximum": 2000000000,
         "options": [{"title": "A", "price": 1}]}
    assert clean(api(q, {"v": v}, token=office_token("catalog.change_restaurant"), expect_errors=True))


# ---- parsers directly ----

def test_parser_cleans_known_keys():
    out = inputs.address_input({"_id": "7", "label": " Home ", "latitude": "39.5", "longitude": 67.6, "junk": 1})
    assert out == {"_id": 7, "label": "Home", "latitude": 39.5, "longitude": 67.6}
    line = {"food": "1", "variation": 2, "quantity": "3", "addons": [{"_id": 4, "options": ["5"]}]}
    assert inputs.order_lines(line) == {"food": 1, "variation": 2, "quantity": 3, "addons": [{"_id": 4, "options": [5]}]}
    assert inputs.timings({"day": "mon", "times": [{"startTime": ["9", "5"], "endTime": [10, 0]}]}) == {
        "day": "MON", "times": [{"startTime": ["09", "05"], "endTime": ["10", "00"]}]}


@pytest.mark.parametrize("fn,value", [
    (inputs.review_input, {"order": 1, "rating": 0}), (inputs.review_input, None),
    (inputs.order_lines, {"food": 1, "variation": 1, "quantity": 100}),
    (inputs.order_lines, {"food": 1, "variation": 1, "quantity": 1, "addons": [{"_id": 1, "options": list(range(1, 80))}]}),
    (inputs.address_input, {"latitude": INF, "longitude": 0}),
    (inputs.day_schedule, {"day": "MON", "slots": [{"startTime": "1", "endTime": "2"}]}),
    (inputs.pagination, {"a": INF}), (inputs.date_filter, {str(i): i for i in range(40)}),
])
def test_parser_rejects(fn, value):
    with pytest.raises(inputs.InputError):
        fn(value)


def test_money_bounds():
    assert str(inputs.money("12.346", "x")) == "12.35"
    for bad in (float("nan"), INF, -1, 10**10, "abc", True, None):
        with pytest.raises(inputs.InputError):
            inputs.money(bad, "x")
