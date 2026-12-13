from typing import Annotated

from db.database import get_db
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from modules.orders import service
from modules.orders.schemas import OrderCreate, OrderOut, OrderUpdate

DbSession = Annotated[Session, Depends(get_db)]

router = APIRouter(prefix="/orders", tags=["orders"])


@router.get("", response_model=list[OrderOut])
def list_orders(db: DbSession, customer_id: int | None = None):
    """List orders, newest first. Pass ?customer_id= for one customer's orders."""
    return service.list_orders(db, customer_id)


@router.get("/{order_id}", response_model=OrderOut)
def get_order(order_id: int, db: DbSession):
    return service.get_order_or_404(db, order_id)


@router.post("", response_model=OrderOut, status_code=201)
def create_order(order_in: OrderCreate, db: DbSession):
    """Place an order. Prices are copied from the products and their stock goes down."""
    return service.create_order(db, order_in)


@router.patch("/{order_id}", response_model=OrderOut)
def update_order(order_id: int, order_in: OrderUpdate, db: DbSession):
    """Change the status or delivery details. Fields left out stay as they are."""
    return service.update_order(db, order_id, order_in)
