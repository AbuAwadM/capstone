"""Customer rules.

- Customers are created only when someone messages the shop on a channel
  (get_or_create_from_channel, called by the webhooks). Staff can't add, merge or delete them.
- The totals on the Customers page are worked out from orders and conversations
  in one query, so they can never fall out of step with them.
"""

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from modules.conversations.models import Conversation
from modules.customers.models import Customer, CustomerIdentity
from modules.customers.schemas import CustomerOut
from modules.orders.models import Order
from modules.orders.service import OPEN_STATUSES


def _customers_query(db: Session):
    """Every customer with their order totals, latest address and last contact."""
    order_totals = (
        select(
            Order.customer_id,
            func.count(Order.id).label("orders_count"),
            func.count(Order.id).filter(Order.status.in_(OPEN_STATUSES)).label("open_orders_count"),
            func.sum(Order.total_amount).filter(Order.payment_status == "paid").label("total_spent"),
        )
        .group_by(Order.customer_id)
        .subquery()
    )
    # Number each customer's orders newest first; row 1 is the latest one.
    ranked_orders = select(
        Order.customer_id,
        Order.phone,
        Order.city,
        func.row_number()
        .over(partition_by=Order.customer_id, order_by=(Order.created_at.desc(), Order.id.desc()))
        .label("row"),
    ).subquery()
    latest_order = select(ranked_orders).where(ranked_orders.c.row == 1).subquery()
    last_contact = (
        select(
            Conversation.customer_id,
            func.max(Conversation.last_message_at).label("last_contact_at"),
        )
        .group_by(Conversation.customer_id)
        .subquery()
    )

    return (
        db.query(
            Customer,
            func.coalesce(order_totals.c.orders_count, 0),
            func.coalesce(order_totals.c.open_orders_count, 0),
            func.coalesce(order_totals.c.total_spent, 0),
            latest_order.c.phone,
            latest_order.c.city,
            last_contact.c.last_contact_at,
        )
        .outerjoin(order_totals, order_totals.c.customer_id == Customer.id)
        .outerjoin(latest_order, latest_order.c.customer_id == Customer.id)
        .outerjoin(last_contact, last_contact.c.customer_id == Customer.id)
        .options(selectinload(Customer.identities))
    ), order_totals, last_contact


def _to_out(row) -> CustomerOut:
    customer, orders_count, open_orders_count, total_spent, phone, city, last_contact_at = row
    # Each platform once, in the order they first used it.
    channels = list(dict.fromkeys(identity.platform for identity in customer.identities))
    return CustomerOut(
        id=customer.id,
        name=customer.name,
        profile_picture_url=customer.profile_picture_url,
        created_at=customer.created_at,
        channels=channels,
        phone=phone,
        city=city,
        orders_count=orders_count,
        open_orders_count=open_orders_count,
        total_spent=total_spent,
        last_contact_at=last_contact_at,
    )


def list_customers(
    db: Session,
    search: str | None = None,
    channel: str | None = None,
    has_orders: bool | None = None,
) -> list[CustomerOut]:
    """Customers, most recently in touch first. Every filter is optional."""
    query, order_totals, last_contact = _customers_query(db)

    if search and search.strip():
        # Escape % and _ so they're matched literally, not as wildcards.
        text = search.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        query = query.filter(Customer.name.ilike(f"%{text}%", escape="\\"))
    if channel is not None:
        query = query.filter(
            Customer.identities.any(CustomerIdentity.platform == channel)
        )
    if has_orders is not None:
        has_any = order_totals.c.orders_count.is_not(None)
        query = query.filter(has_any if has_orders else ~has_any)

    rows = query.order_by(
        last_contact.c.last_contact_at.desc().nulls_last(), Customer.id.desc()
    ).all()
    return [_to_out(row) for row in rows]


def get_customer_or_404(db: Session, customer_id: int) -> CustomerOut:
    query, _, _ = _customers_query(db)
    row = query.filter(Customer.id == customer_id).one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    return _to_out(row)


def get_or_create_from_channel(
    db: Session,
    platform: str,
    platform_user_id: str,
    name: str,
    profile_picture_url: str | None = None,
) -> Customer:
    """The customer behind a channel account, created on their first message.

    For the webhooks. It doesn't commit: the caller saves the customer together
    with the conversation and message, in one transaction.
    """
    identity = (
        db.query(CustomerIdentity)
        .filter_by(platform=platform, platform_user_id=platform_user_id)
        .one_or_none()
    )
    if identity is not None:
        return identity.customer

    customer = Customer(name=name, profile_picture_url=profile_picture_url)
    customer.identities.append(
        CustomerIdentity(platform=platform, platform_user_id=platform_user_id, username=name)
    )
    try:
        # A savepoint: if two messages from a new customer arrive at once, the
        # second insert fails here without undoing the caller's other work.
        with db.begin_nested():
            db.add(customer)
    except IntegrityError:
        identity = (
            db.query(CustomerIdentity)
            .filter_by(platform=platform, platform_user_id=platform_user_id)
            .one()
        )
        return identity.customer
    return customer
