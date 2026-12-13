from typing import Annotated

from db.database import get_db
from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from core.config import settings
from modules.auth.dependencies import LOGGED_IN, allow
from modules.products.models import Category, Product, ProductImage
from modules.products.schemas import ProductCreate, ProductOut, ProductUpdate

DbSession = Annotated[Session, Depends(get_db)]

# Settings → Inventory isn't stored on the backend yet; this matches the
# frontend's default until it is.
LOW_STOCK_THRESHOLD = 25

# Viewing needs viewProducts, changing needs manageProducts (see each route).
router = APIRouter(
    prefix="/products",
    tags=["products"],
    dependencies=[LOGGED_IN],
)

@router.get("", response_model=list[ProductOut], dependencies=[allow("viewProducts")])
def list_products(db: DbSession):
    """List all products, newest first."""
    products = (
        db.query(Product)
        .options(joinedload(Product.category))
        .order_by(Product.created_at.desc())
        .all()
    )
    return [ProductOut.from_product(p, LOW_STOCK_THRESHOLD) for p in products]


@router.post("", response_model=ProductOut, status_code=201, dependencies=[allow("manageProducts")])
def create_product(product_in: ProductCreate, db: DbSession):
    """Create a new product."""
    if db.get(Category, product_in.category_id) is None:
        raise HTTPException(status_code=404, detail="Category not found")
    product = Product(**product_in.model_dump())
    db.add(product)
    try:
        db.commit()
    except IntegrityError:
        # The only unique column a new product can clash on is the SKU.
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Another product already uses this SKU"
        ) from None
    db.refresh(product)
    return ProductOut.from_product(product, LOW_STOCK_THRESHOLD)


@router.patch("/{product_id}", response_model=ProductOut, dependencies=[allow("manageProducts")])
def update_product(product_id: int, product_in: ProductUpdate, db: DbSession):
    """Change some fields of a product. Fields left out of the body stay as they are."""
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    # Only what the frontend actually sent, e.g. {"visible_to_ai": false}.
    changes = product_in.model_dump(exclude_unset=True)
    if "category_id" in changes and db.get(Category, changes["category_id"]) is None:
        raise HTTPException(status_code=404, detail="Category not found")
    for field, value in changes.items():
        setattr(product, field, value)
    try:
        db.commit()
    except IntegrityError:
        # Required fields can't be null (ProductUpdate checks), so this is the SKU.
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Another product already uses this SKU"
        ) from None
    db.refresh(product)
    return ProductOut.from_product(product, LOW_STOCK_THRESHOLD)


@router.delete("/{product_id}", status_code=204, dependencies=[allow("manageProducts")])
def delete_product(product_id: int, db: DbSession) -> None:
    """Delete a product. Returns nothing (204) when it's gone."""
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    db.delete(product)
    db.commit()


# ---------- Image ----------

MAX_IMAGE_BYTES = 2 * 1024 * 1024  # 2 MB: images live in the database, so keep them small.

# Recognised by their first bytes, not by the name or type the browser sends.
# SVG is left out on purpose: it can carry scripts.
IMAGE_SIGNATURES = {
    b"\xff\xd8\xff": "image/jpeg",
    b"\x89PNG\r\n\x1a\n": "image/png",
    b"GIF87a": "image/gif",
    b"GIF89a": "image/gif",
}


def detect_image_type(data: bytes) -> str | None:
    """The image's MIME type from its first bytes, or None if it isn't a supported image."""
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    for signature, content_type in IMAGE_SIGNATURES.items():
        if data.startswith(signature):
            return content_type
    return None


def get_product_or_404(db: Session, product_id: int) -> Product:
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return product


@router.put("/{product_id}/image", response_model=ProductOut, dependencies=[allow("manageProducts")])
async def upload_product_image(product_id: int, file: UploadFile, db: DbSession):
    """Upload or replace a product's image (multipart form field "file").

    JPEG, PNG, WebP or GIF, up to 2 MB. Sets the product's image_url to the
    endpoint below and returns the updated product.
    """
    product = get_product_or_404(db, product_id)
    # Read one byte past the limit, so a huge upload isn't read in full.
    data = await file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="The image must be 2 MB or smaller")
    content_type = detect_image_type(data)
    if content_type is None:
        raise HTTPException(
            status_code=415, detail="The image must be a JPEG, PNG, WebP or GIF"
        )

    if product.image is None:
        product.image = ProductImage(content_type=content_type, data=data)
    else:
        product.image.content_type = content_type
        product.image.data = data
    db.flush()  # sets image.updated_at, used just below
    # ?v= changes with every upload, so browsers don't keep showing the old image.
    version = int(product.image.updated_at.timestamp())
    product.image_url = f"{settings.API_PREFIX}/products/{product_id}/image?v={version}"
    db.commit()
    db.refresh(product)
    return ProductOut.from_product(product, LOW_STOCK_THRESHOLD)


# Only a login, not viewProducts: order receipts show these images too.
@router.get("/{product_id}/image", response_class=Response)
def get_product_image(product_id: int, db: DbSession):
    """The product's uploaded image, as the image itself (for <img src>)."""
    image = db.get(ProductImage, product_id)
    if image is None:
        raise HTTPException(status_code=404, detail="This product has no uploaded image")
    return Response(
        content=image.data,
        media_type=image.content_type,
        # Safe to cache for long: a new upload changes the ?v= in image_url.
        # private: only the logged-in browser keeps it, not shared caches such as a CDN.
        headers={"Cache-Control": "private, max-age=31536000, immutable"},
    )


@router.delete("/{product_id}/image", response_model=ProductOut, dependencies=[allow("manageProducts")])
def delete_product_image(product_id: int, db: DbSession):
    """Remove the product's image and clear its image_url. Returns the updated product."""
    product = get_product_or_404(db, product_id)
    product.image = None  # delete-orphan removes the row
    product.image_url = None
    db.commit()
    db.refresh(product)
    return ProductOut.from_product(product, LOW_STOCK_THRESHOLD)
