"""Order rules: prices, totals, stock and which status changes are allowed.

- Creating an order takes its items out of stock (409 if there isn't enough).
- Cancelling or returning an order puts the stock back.
- Cash on delivery: an order becomes paid when it's delivered. A returned one stays unpaid.
- Orders are never deleted: an unwanted order is cancelled instead, which keeps its history.
"""

from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload, selectinload

from modules.customers.models import Customer
from modules.orders.models import Order, OrderItem
from modules.orders.schemas import OrderCreate, OrderUpdate
from modules.products.models import Product

# Settings → Orders (delivery fee per city, free-delivery threshold) isn't stored on
# the backend yet; this flat fee matches the frontend's default until it is.
DEFAULT_DELIVERY_FEE = 3

# The happy path, in order. Statuses after a step's index are "later".
STEPS = ["pending", "processing", "shipped", "delivered"]
# Still on the way to the customer: the delivery details can be changed.
OPEN_STATUSES = {"pending", "processing", "shipped"}
# Stock goes back when an order reaches one of these.
RESTOCK_STATUSES = {"cancelled", "returned"}


def can_change_status(current: str, new: str) -> bool:
    """One step ahead or back along the path, cancel before shipping, return once shipped.

    Cancelled and returned are final: their stock is already back on the shelf.
    Delivered can still step back to shipped, to undo a mistake.
    """
    if current in RESTOCK_STATUSES:
        return False
    if new == "cancelled":
        return current in {"pending", "processing"}
    if new == "returned":
        return current == "shipped"
    return abs(STEPS.index(new) - STEPS.index(current)) == 1


def _query(db: Session):
    return db.query(Order).options(
        joinedload(Order.customer), selectinload(Order.order_items)
    )


def list_orders(db: Session, customer_id: int | None = None) -> list[Order]:
    query = _query(db)
    if customer_id is not None:
        query = query.filter(Order.customer_id == customer_id)
    return query.order_by(Order.created_at.desc(), Order.id.desc()).all()


def get_order_or_404(db: Session, order_id: int) -> Order:
    order = _query(db).filter(Order.id == order_id).one_or_none()
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


def _restock(db: Session, order: Order) -> None:
    """Put the order's items back in stock (products deleted since are skipped)."""
    for item in order.order_items:
        if item.product_id is None:
            continue
        product = db.get(Product, item.product_id, with_for_update=True)
        if product is not None:
            product.stock_quantity += item.quantity


def create_order(db: Session, order_in: OrderCreate, *, commit: bool = True) -> Order:
    if db.get(Customer, order_in.customer_id) is None:
        raise HTTPException(status_code=404, detail="Customer not found")

    # Lock the products so two orders can't sell the last item twice.
    ids = [item.product_id for item in order_in.items]
    products = {
        p.id: p
        for p in db.query(Product).filter(Product.id.in_(ids)).with_for_update().all()
    }

    items: list[OrderItem] = []
    for line in order_in.items:
        product = products.get(line.product_id)
        if product is None:
            raise HTTPException(status_code=404, detail=f"Product {line.product_id} not found")
        if product.stock_quantity < line.quantity:
            raise HTTPException(
                status_code=409,
                detail=f'Only {product.stock_quantity} of "{product.name}" left in stock',
            )
        product.stock_quantity -= line.quantity
        items.append(
            OrderItem(
                product_id=product.id,
                name=product.name,
                image_url=product.image_url,
                price=product.price,
                quantity=line.quantity,
            )
        )

    subtotal = sum(item.price * item.quantity for item in items)
    order = Order(
        **order_in.model_dump(exclude={"items"}),
        status="pending",
        payment_status="unpaid",
        delivery_fee=DEFAULT_DELIVERY_FEE,
        total_amount=subtotal + DEFAULT_DELIVERY_FEE,
        order_items=items,
    )
    db.add(order)
    # AI checkout can commit the order and its confirmation together.
    if not commit:
        db.flush()
        return order
    db.commit()
    return get_order_or_404(db, order.id)


def update_order(db: Session, order_id: int, order_in: OrderUpdate) -> Order:
    order = get_order_or_404(db, order_id)
    changes = order_in.model_dump(exclude_unset=True)
    new_status = changes.pop("status", None)

    # The address and date only matter while the order is on its way.
    if changes and order.status not in OPEN_STATUSES:
        raise HTTPException(
            status_code=409,
            detail=f"A {order.status} order's delivery details can't be changed",
        )
    for field, value in changes.items():
        setattr(order, field, value)

    if new_status is not None and new_status != order.status:
        if not can_change_status(order.status, new_status):
            raise HTTPException(
                status_code=409,
                detail=f"A {order.status} order can't be marked {new_status}",
            )
        if new_status in RESTOCK_STATUSES:
            _restock(db, order)
        if new_status == "delivered":
            order.payment_status = "paid"  # cash collected on delivery
        elif order.status == "delivered":
            order.payment_status = "unpaid"  # stepped back: not delivered, so not paid
        order.status = new_status

    db.commit()
    return get_order_or_404(db, order_id)
