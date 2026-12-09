"""Small helpers shared by several apps."""
from decimal import Decimal
from math import asin, cos, radians, sin, sqrt

TWO = Decimal("0.01")


def haversine_km(a, b) -> float:
    """Great-circle distance between two GEOS points (x = lon, y = lat)."""
    lon1, lat1, lon2, lat2 = map(radians, [a.x, a.y, b.x, b.y])
    h = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 2 * 6371 * asin(sqrt(h))
