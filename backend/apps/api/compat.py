"""What the Enatega apps expect but this backend has no data for: fixed values, one place."""

# Cities offered by the customer app's city picker; more Tajik cities are added when we expand.
CITIES = {
    "TJ": [
        {"id": "panjakent", "name": "Панҷакент / Пенджикент", "latitude": 39.4952, "longitude": 67.6093},
    ]
}

# configuration / publicConfiguration: payment, analytics and error-reporting keys the apps read but we do not use
CONFIGURATION = {
    "publishableKey": "",
    "appAmplitudeApiKey": "",
    "customerAppSentryUrl": "",
    "riderAppSentryUrl": "",
    "restaurantAppSentryUrl": "",
    "enableCustomerDemoMode": False,
    "customerDemoZoneId": None,
}

# Tax is set per merchant (Restaurant.tax), as the apps compute it
TAXES = {"_id": "1", "taxationCharges": 0, "enabled": False}

RESTAURANT = {
    "orderId": 0,
    "restaurantUrl": "",
    "freeDelivery": False,
    "acceptVouchers": True,
    "stripeDetailsSubmitted": False,
}

USER = {"stripe_plan_id": None}
