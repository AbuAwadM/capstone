from datetime import UTC, datetime

from db.database import Base
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Text,
)
from sqlalchemy.orm import relationship


def utc_now() -> datetime:
    return datetime.now(UTC)


class Category(Base):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True)
    name = Column(String(100), unique=True, nullable=False)

    # Relationships let you write `category.products`.
    # No delete cascade: a category that still has products can't be deleted
    # (the foreign key below refuses it), so products are never lost by accident.
    products = relationship("Product", back_populates="category")


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        CheckConstraint("price > 0", name="ck_products_price_positive"),
        # Orders take stock away; this stops two orders selling the last item twice.
        CheckConstraint("stock_quantity >= 0", name="ck_products_stock_not_negative"),
    )

    id = Column(Integer, primary_key=True)
    # Optional, but no two products can share one. Postgres allows many NULLs.
    sku = Column(String(50), unique=True, nullable=True)
    category_id = Column(
        Integer,
        ForeignKey("categories.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    name = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    price = Column(Integer, nullable=False)
    image_url = Column(String(500), nullable=True)
    # Hidden products are left out of what the AI agent can offer customers.
    visible_to_ai = Column(Boolean, nullable=False, default=True)
    # Goes down when an order is created and back up when it's cancelled or returned.
    stock_quantity = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)

    # There's no stored status column: in stock / low stock / out of stock is
    # worked out from stock_quantity and the low-stock threshold in Settings,
    # so it can never go stale. See stock_status() below.

    # Relationships let you write `product.category`.
    category = relationship("Category", back_populates="products")
    # The uploaded image, if any. Its own table so listing products never loads the bytes.
    image = relationship(
        "ProductImage",
        back_populates="product",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    # orders = relationship("OrderItem", back_populates="product")

    def stock_status(self, low_stock_threshold: int) -> str:
        """"out-of-stock" at 0, "low-stock" at or below the threshold, else "active"."""
        if self.stock_quantity <= 0:
            return "out-of-stock"
        if self.stock_quantity <= low_stock_threshold:
            return "low-stock"
        return "active"


class ProductImage(Base):
    """A product's uploaded image, stored in the database.

    Render's free plan wipes files saved on the server at every deploy, so the
    bytes live here instead. Served by GET /api/products/{id}/image.
    """

    __tablename__ = "product_images"

    # One image per product: the product's id is also this row's id.
    product_id = Column(
        Integer, ForeignKey("products.id", ondelete="CASCADE"), primary_key=True
    )
    content_type = Column(String(50), nullable=False)
    data = Column(LargeBinary, nullable=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)

    product = relationship("Product", back_populates="image")
