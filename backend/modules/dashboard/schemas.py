from datetime import date, datetime
from typing import Annotated
from zoneinfo import available_timezones

from pydantic import AfterValidator, BaseModel


def _known_timezone(name: str) -> str:
    # Checked against the list rather than by opening ZoneInfo(name): the name is a
    # file path to ZoneInfo, and Postgres has to know it too.
    if name not in available_timezones():
        raise ValueError("Unknown time zone")
    return name


# An IANA name as the browser reports it, e.g. "Asia/Amman".
TimezoneName = Annotated[str, AfterValidator(_known_timezone)]


class Period(BaseModel):
    """The last `days` days up to and including today, in the viewer's time zone."""

    timezone: str
    today: date
    first_day: date
    starts_at: datetime  # midnight at the start of first_day
    today_starts_at: datetime


class DashboardStats(BaseModel):
    """The cards at the top. They describe the shop now, whatever period is picked."""

    total_sales: int  # paid orders, all time, delivery fees included
    open_orders: int
    inventory_value: int  # stock at its current selling price
    items_in_inventory: int
    total_products: int
    customers_today: int  # different customers who wrote to the shop today


class Attention(BaseModel):
    """Things a human agent should act on now."""

    pending_orders: int
    overdue_orders: int
    low_stock_products: int
    out_of_stock_products: int


class DailyOrders(BaseModel):
    day: date
    orders: int
    amount: int


class TopProduct(BaseModel):
    id: int
    name: str
    image_url: str | None
    units_sold: int
    amount: int  # without delivery fees


class DashboardOut(BaseModel):
    stats: DashboardStats
    attention: Attention
    # Every day of the period, oldest first, including days without orders.
    daily_orders: list[DailyOrders]
    top_products: list[TopProduct]
