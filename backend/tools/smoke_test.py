"""End-to-end check of a running Dastras server, using the apps' own GraphQL documents.

Runs one cash order through customer, store and courier, over HTTPS and the
websocket, the way the phones do. Meant for a fresh server after
`python manage.py seed_demo`, with a test number in OTP_TEST_NUMBERS so no SMS
is sent:

    OTP_TEST_NUMBERS=+992900000099:123456        (server .env)
    python tools/smoke_test.py https://api.your-domain.tj --phone +992900000099 --code 123456

Add --insecure for a server with a self-signed certificate (local Caddy).
Exit code 0 means every step passed.
"""
import argparse
import asyncio
import json
import ssl
import sys
from pathlib import Path

import httpx
import websockets

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tests.contract import operation as op  # noqa: E402

LAT, LNG = 39.495, 67.609  # Panjakent centre (inside the demo zone)


class Server:
    def __init__(self, url, insecure):
        self.url = url.rstrip("/")
        self.verify = not insecure
        self.http = httpx.Client(verify=self.verify, timeout=20, trust_env=False)

    def gql(self, doc, variables=None, token=None):
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        r = self.http.post(f"{self.url}/graphql", json={"query": doc, "variables": variables or {}}, headers=headers)
        r.raise_for_status()
        body = r.json()
        if body.get("errors"):
            raise RuntimeError(body["errors"][0]["message"])
        return body["data"]

    async def watch(self, token, doc, variables, n, ready, events, legacy=False, timeout=30):
        """Subscribe like the apps do and collect n events into `events`.

        Default: graphql-transport-ws (the `graphql-ws` package the apps use now). `legacy=True` speaks the
        deprecated subscriptions-transport-ws protocol that old app builds still use.
        """
        ws_url = self.url.replace("http", "ws", 1) + "/graphql"
        ctx = None
        if ws_url.startswith("wss"):
            ctx = ssl.create_default_context()
            if not self.verify:
                ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE
        proto = "graphql-ws" if legacy else "graphql-transport-ws"
        sub = ({"id": "1", "type": "start", "payload": {"query": doc, "variables": variables}} if legacy else
               {"id": "1", "type": "subscribe", "payload": {"query": doc, "variables": variables}})
        async with websockets.connect(ws_url, subprotocols=[proto], ssl=ctx, proxy=None) as ws:
            await ws.send(json.dumps({"type": "connection_init", "payload": {"authorization": f"Bearer {token}"}}))
            async with asyncio.timeout(timeout):
                if json.loads(await ws.recv())["type"] != "connection_ack":
                    raise RuntimeError(f"{proto}: connection was not acknowledged")
                await ws.send(json.dumps(sub))
                ready.set()
                while len(events) < n:
                    msg = json.loads(await ws.recv())
                    if msg["type"] in ("data", "next"):
                        if msg["payload"].get("errors"):
                            raise RuntimeError(msg)
                        events.append(msg["payload"]["data"])
                    elif msg["type"] in ("error", "connection_error"):
                        raise RuntimeError(msg)
                    elif msg["type"] == "ping":
                        await ws.send(json.dumps({"type": "pong"}))
        return events


def step(text):
    print(f"  ok  {text}")


async def main(a):
    s = Server(a.url, a.insecure)
    print(f"Smoke test against {s.url}")
    if s.http.get(f"{s.url}/health").json() != {"ok": True}:
        raise RuntimeError("health check failed")
    step("health")

    s.gql(op("sendOtpToPhoneNumber", "customer"), {"phone": a.phone})
    me = s.gql(op("verifyOtp", "customer"), {"otp": a.code, "phone": a.phone})["verifyOtp"]
    customer = me["token"]
    step(f"customer signed in with {a.phone}")

    near = s.gql(op("nearByRestaurantsPreview", "customer"), {"latitude": LAT, "longitude": LNG}, customer)
    shops = near["nearByRestaurantsPreview"]["restaurants"]
    if not shops:
        raise RuntimeError("no open merchant near Panjakent centre (run seed_demo?)")
    login = s.gql(op("restaurantLogin", "store"), {"username": a.store_user, "password": a.store_password})
    store, rid = login["restaurantLogin"]["token"], login["restaurantLogin"]["restaurantId"]
    if rid not in {r["_id"] for r in shops}:
        raise RuntimeError(f"{a.store_user}'s merchant is not open near Panjakent centre")
    menu = s.gql(op("restaurant", "customer"), {"id": rid}, customer)["restaurant"]
    food = next(f for c in menu["categories"] for f in c["foods"] if f["variations"])
    step(f"menu of {menu['name']}: {food['title']}")

    placed = s.gql(op("placeOrder", "customer"), {
        "restaurant": rid,
        "orderInput": [{"food": food["_id"], "variation": food["variations"][0]["_id"], "quantity": 1, "addons": []}],
        "paymentMethod": "COD", "tipping": 0, "taxationAmount": 0, "orderDate": "2026-12-05T12:00:00Z",
        "isPickedUp": False, "deliveryCharges": 0,
        "address": {"label": "Home", "deliveryAddress": "Smoke test", "latitude": str(LAT), "longitude": str(LNG)},
    }, customer)["placeOrder"]
    oid = placed["_id"]
    step(f"order {placed['orderId']} placed, total {placed['orderAmount']}")

    # the customer app follows its order live while the others work
    doc = op("subscriptionOrder", "customer")
    ready, events = [asyncio.Event(), asyncio.Event()], [[], []]
    watcher = asyncio.create_task(s.watch(customer, doc, {"id": oid}, 4, ready[0], events[0]))
    legacy_watcher = asyncio.create_task(s.watch(customer, doc, {"id": oid}, 4, ready[1], events[1], legacy=True))

    async def delivered(n):
        # An event carries the order as it is when the event is sent, so a faster next step would hide this status.
        for _ in range(200):
            if all(len(e) >= n for e in events) or watcher.done() or legacy_watcher.done():
                return
            await asyncio.sleep(0.05)

    await asyncio.wait_for(asyncio.gather(*(r.wait() for r in ready)), 10)
    await asyncio.sleep(1)

    s.gql(op("acceptOrder", "store"), {"_id": oid, "time": "15"}, store)
    await delivered(1)
    step("store accepted")

    courier = s.gql(op("riderLogin", "courier"), {"username": a.rider_user, "password": a.rider_password,
                                                  "notificationToken": None, "timeZone": "Asia/Dushanbe"})
    rider_id, courier = courier["riderLogin"]["userId"], courier["riderLogin"]["token"]
    if not s.gql(op("rider", "courier", name="rider"), {"id": rider_id}, courier)["rider"]["available"]:
        s.gql(op("toggleAvailablity", "courier"), {"id": rider_id}, courier)  # only an online courier can take orders
    s.gql(op("assignOrder", "courier"), {"id": oid}, courier)
    await delivered(2)
    s.gql(op("updateOrderStatusRider", "courier"), {"id": oid, "status": "PICKED"}, courier)
    await delivered(3)
    s.gql(op("updateOrderStatusRider", "courier"), {"id": oid, "status": "DELIVERED"}, courier)
    step("courier took, picked up and delivered it")

    for name, task in (("graphql-transport-ws", watcher), ("legacy graphql-ws", legacy_watcher)):
        seen = [e["subscriptionOrder"]["orderStatus"] for e in await task]
        if seen != ["ACCEPTED", "ASSIGNED", "PICKED", "DELIVERED"]:
            raise RuntimeError(f"live updates over {name} were {seen}")
        step(f"customer app received every status live over the websocket ({name})")
    print("All steps passed.")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("url")
    p.add_argument("--phone", required=True)
    p.add_argument("--code", required=True)
    p.add_argument("--store-user", default="demo-store")
    p.add_argument("--store-password", default="demo-store-123")
    p.add_argument("--rider-user", default="demo-rider")
    p.add_argument("--rider-password", default="demo-rider-123")
    p.add_argument("--insecure", action="store_true")
    try:
        asyncio.run(main(p.parse_args()))
    except Exception as e:  # report one clear line
        print(f"FAILED: {e}")
        sys.exit(1)
