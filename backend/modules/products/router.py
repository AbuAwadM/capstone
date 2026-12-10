from typing import Annotated

from db.database import get_db
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from modules.products.models import Product
from modules.products.schemas import ProductOut

DbSession = Annotated[Session, Depends(get_db)]

# Settings → Inventory isn't stored on the backend yet; this matches the
# frontend's default until it is.
LOW_STOCK_THRESHOLD = 25

router = APIRouter(
    prefix="/products",
    tags=["products"],
)

@router.get("", response_model=list[ProductOut])
def list_products(db: DbSession):
    """List all products, newest first."""
    products = (
        db.query(Product)
        .options(joinedload(Product.category))
        .order_by(Product.created_at.desc())
        .all()
    )
    return [ProductOut.from_product(p, LOW_STOCK_THRESHOLD) for p in products]