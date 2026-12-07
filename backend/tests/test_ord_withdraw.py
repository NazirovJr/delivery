import threading
from decimal import Decimal

import pytest
from django.db import IntegrityError, connection, transaction

from apps.delivery.models import WithdrawRequest

MUTATION = "mutation($a: Float!) { createWithdrawRequest(requestAmount: $a) { _id } }"
OPEN = WithdrawRequest.Status.REQUESTED


@pytest.fixture
def balance(monkeypatch):
    monkeypatch.setattr("apps.api.resolvers.rider.rider_wallet", lambda r: {"current": 100.0})


def request(api, rider, amount):
    from tests.conftest import token_for
    return api(MUTATION, {"a": amount}, token=token_for(rider.user), expect_errors=True)


@pytest.mark.django_db
def test_constraints_reject_bad_rows(rider, restaurant):
    def bad(**kw):
        with pytest.raises(IntegrityError), transaction.atomic():
            WithdrawRequest.objects.create(**kw)

    bad(request_amount=Decimal("0"), rider=rider)
    bad(request_amount=Decimal("-5"), rider=rider)
    bad(request_amount=Decimal("5"))
    bad(request_amount=Decimal("5"), rider=rider, restaurant=restaurant)
    WithdrawRequest.objects.create(request_amount=Decimal("5"), rider=rider)
    bad(request_amount=Decimal("6"), rider=rider)
    WithdrawRequest.objects.create(request_amount=Decimal("5"), restaurant=restaurant)
    bad(request_amount=Decimal("6"), restaurant=restaurant)
    # a closed request does not block a new one
    WithdrawRequest.objects.filter(rider=rider).update(status=WithdrawRequest.Status.TRANSFERRED)
    WithdrawRequest.objects.create(request_amount=Decimal("6"), rider=rider)


@pytest.mark.django_db
def test_withdraw_rules(api, rider, balance):
    assert "errors" in request(api, rider, 150)
    assert WithdrawRequest.objects.count() == 0
    ok = request(api, rider, 40)
    assert "errors" not in ok
    again = request(api, rider, 10)
    assert "already" in again["errors"][0]["message"] or again["errors"]
    assert WithdrawRequest.objects.filter(rider=rider, status=OPEN).count() == 1


@pytest.mark.django_db(transaction=True)
def test_parallel_requests_make_one(api, rider, balance):
    from tests.conftest import Api, token_for
    token = token_for(rider.user)
    results = []
    barrier = threading.Barrier(2)

    def go():
        try:
            barrier.wait()
            results.append(Api()(MUTATION, {"a": 50}, token=token, expect_errors=True))
        finally:
            connection.close()

    threads = [threading.Thread(target=go) for _ in range(2)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert sum("errors" not in r for r in results) == 1
    assert WithdrawRequest.objects.filter(rider=rider, status=OPEN).count() == 1
