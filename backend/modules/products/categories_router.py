from typing import Annotated

from db.database import get_db
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from modules.auth.dependencies import LOGGED_IN, allow
from modules.products.models import Category, Product
from modules.products.schemas import CategoryCreate, CategoryWithCount

DbSession = Annotated[Session, Depends(get_db)]

# Categories are part of the products: the same permissions apply.
router = APIRouter(
    prefix="/categories",
    tags=["categories"],
    dependencies=[LOGGED_IN],
)


def count_products(db: Session, category_id: int) -> int:
    return db.query(Product).filter(Product.category_id == category_id).count()


def to_out(db: Session, category: Category) -> CategoryWithCount:
    return CategoryWithCount(
        id=category.id, name=category.name, product_count=count_products(db, category.id)
    )


def ensure_name_free(db: Session, name: str, except_id: int | None = None) -> None:
    """409 if another category already has this name, ignoring upper/lower case."""
    query = db.query(Category).filter(func.lower(Category.name) == name.lower())
    if except_id is not None:
        query = query.filter(Category.id != except_id)
    if query.first() is not None:
        raise HTTPException(status_code=409, detail=f'A category named "{name}" already exists')


def get_category_or_404(db: Session, category_id: int) -> Category:
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    return category


@router.get("", response_model=list[CategoryWithCount], dependencies=[allow("viewProducts")])
def list_categories(db: DbSession):
    """Every category, A to Z, with how many products are in it (empty ones too)."""
    rows = (
        db.query(Category, func.count(Product.id))
        .outerjoin(Product, Product.category_id == Category.id)
        .group_by(Category.id)
        .order_by(Category.name)
        .all()
    )
    return [
        CategoryWithCount(id=category.id, name=category.name, product_count=count)
        for category, count in rows
    ]


@router.post("", response_model=CategoryWithCount, status_code=201, dependencies=[allow("manageProducts")])
def create_category(category_in: CategoryCreate, db: DbSession):
    """Add a category."""
    ensure_name_free(db, category_in.name)
    category = Category(name=category_in.name)
    db.add(category)
    db.commit()
    db.refresh(category)
    return to_out(db, category)


@router.patch("/{category_id}", response_model=CategoryWithCount, dependencies=[allow("manageProducts")])
def rename_category(category_id: int, category_in: CategoryCreate, db: DbSession):
    """Rename a category. Its products stay in it."""
    category = get_category_or_404(db, category_id)
    ensure_name_free(db, category_in.name, except_id=category_id)
    category.name = category_in.name
    db.commit()
    db.refresh(category)
    return to_out(db, category)


@router.delete("/{category_id}", status_code=204, dependencies=[allow("manageProducts")])
def delete_category(category_id: int, db: DbSession) -> None:
    """Delete an empty category. One that still has products is refused (409)."""
    category = get_category_or_404(db, category_id)
    count = count_products(db, category_id)
    if count > 0:
        noun = "product" if count == 1 else "products"
        raise HTTPException(
            status_code=409,
            detail=f'"{category.name}" still has {count} {noun}. Move them to another category first.',
        )
    db.delete(category)
    db.commit()
