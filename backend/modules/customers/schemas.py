from pydantic import BaseModel

from modules.conversations.schemas import Platform
from modules.products.schemas import UTCDateTime


class CustomerOut(BaseModel):
    """One row on the Customers page (the frontend's Customer type).

    Customers are created only when someone messages the shop, so there's no
    create, update or delete body. Everything after created_at is worked out
    from their channel accounts, orders and conversations, not stored.
    """

    id: int
    name: str
    profile_picture_url: str | None
    created_at: UTCDateTime

    channels: list[Platform]  # every platform they've messaged from
    phone: str | None  # from their latest order's shipping address
    city: str | None  # same
    orders_count: int
    open_orders_count: int  # pending, processing or shipped
    total_spent: int  # paid orders only (cash collected)
    last_contact_at: UTCDateTime | None  # their latest message, on any channel
