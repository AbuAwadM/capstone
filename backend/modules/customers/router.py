from typing import Annotated

from db.database import get_db
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from modules.auth.dependencies import LOGGED_IN, allow
from modules.conversations.schemas import Platform
from modules.customers import service
from modules.customers.schemas import CustomerOut

DbSession = Annotated[Session, Depends(get_db)]

# Read-only: customers come from the channels, so there's no POST, PATCH or DELETE.
router = APIRouter(prefix="/customers", tags=["customers"], dependencies=[LOGGED_IN])


@router.get("", response_model=list[CustomerOut], dependencies=[allow("viewCustomers")])
def list_customers(
    db: DbSession,
    search: str | None = None,
    channel: Platform | None = None,
    has_orders: bool | None = None,
):
    """Customers with their totals, most recently in touch first.

    Optional filters: ?search= (part of the name), ?channel=whatsapp, ?has_orders=true.
    """
    return service.list_customers(db, search, channel, has_orders)


@router.get("/{customer_id}", response_model=CustomerOut, dependencies=[allow("viewCustomers")])
def get_customer(customer_id: int, db: DbSession):
    return service.get_customer_or_404(db, customer_id)
