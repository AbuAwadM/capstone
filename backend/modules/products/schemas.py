from datetime import UTC, datetime
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

from modules.products.models import Product

# Not stored: worked out from stock_quantity and the low-stock threshold
# in Settings (see Product.stock_status). Same values as the frontend's ProductStatus.
StockStatus = Literal["active", "low-stock", "out-of-stock"]

# Times are always stored in UTC. If one ever comes back "naive" (no timezone),
# mark it as UTC so the JSON always ends with "+00:00".
UTCDateTime = Annotated[
    datetime,
    AfterValidator(lambda d: d.replace(tzinfo=UTC) if d.tzinfo is None else d),
]


class ORMModel(BaseModel):
    # Lets a schema be built straight from a database object.
    model_config = ConfigDict(from_attributes=True)


# ---------- Categories ----------


class CategoryOut(ORMModel):
    id: int
    name: str


class CategoryWithCount(CategoryOut):
    """A row in Settings → Inventory: the category and how many products are in it."""

    product_count: int


# Spaces around the name are dropped, so " Home " and "Home" are the same category.
CategoryName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class CategoryCreate(BaseModel):
    """Body of POST /api/categories (the "Add" button) and PATCH (renaming)."""

    name: CategoryName


# ---------- Products ----------


class ProductBase(BaseModel):
    """Fields the admin fills in on the product form."""

    sku: str | None = Field(default=None, min_length=1, max_length=50)
    name: str = Field(min_length=1, max_length=200)
    description: str | None = None
    price: int = Field(gt=0)
    image_url: str | None = Field(default=None, max_length=500)
    category_id: int
    visible_to_ai: bool = True
    stock_quantity: int = Field(default=0, ge=0)


class ProductCreate(ProductBase):
    """Body of "New Product". The status isn't sent: the server works it out."""


class ProductUpdate(BaseModel):
    """Changes from the product side panel or the "Visible to AI" switch.

    Every field is optional, so the frontend only sends what changed
    (the switch is just {"visible_to_ai": false}).
    """

    sku: str | None = Field(default=None, min_length=1, max_length=50)
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    price: int | None = Field(default=None, gt=0)
    image_url: str | None = Field(default=None, max_length=500)
    category_id: int | None = None
    visible_to_ai: bool | None = None
    stock_quantity: int | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def required_fields_not_null(self) -> "ProductUpdate":
        """Leaving a field out keeps it; sending null is only allowed for optional ones."""
        required = ("name", "price", "category_id", "visible_to_ai", "stock_quantity")
        cleared = [f for f in required if f in self.model_fields_set and getattr(self, f) is None]
        if cleared:
            raise ValueError(f"These fields can't be empty: {', '.join(cleared)}")
        return self


class ProductOut(ORMModel):
    """One row in the products table."""

    id: int
    sku: str | None
    name: str
    description: str | None
    price: int
    image_url: str | None
    category: CategoryOut
    visible_to_ai: bool
    stock_quantity: int
    status: StockStatus
    created_at: UTCDateTime
    updated_at: UTCDateTime

    @classmethod
    def from_product(cls, product: Product, low_stock_threshold: int) -> "ProductOut":
        """Build the response, adding the status worked out from the stock.

        The threshold comes from Settings → Inventory, so the service reads it
        once and passes it in for every product in the list.
        """
        fields = {name: getattr(product, name) for name in cls.model_fields if name != "status"}
        return cls.model_validate(
            {**fields, "status": product.stock_status(low_stock_threshold)}
        )


class ProductStats(BaseModel):
    """The four cards at the top of the Products page, worked out in SQL."""

    total_products: int
    items_in_inventory: int
    inventory_value: int
    low_or_out_of_stock: int
