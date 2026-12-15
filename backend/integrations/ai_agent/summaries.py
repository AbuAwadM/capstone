"""Verified entity summaries for the OmniShop AI Agent."""

from fastapi import HTTPException

from .data_access import (
    fetch_product,
    fetch_order_summary,
    fetch_customer_summary,
    fetch_sales_summary,
)


def generate_product_summary(product_id: int) -> dict:
    """Return a summary of a visible product."""

    product = fetch_product(product_id)

    if product is None:
        return {
            "found": False,
            "message": "Product not available.",
        }

    return {
        "found": True,
        "entity": "product",
        "summary": {
            "id": product["id"],
            "name": product["name"],
            "description": product["description"],
            "category": product["category"]["name"],
            "price": product["price"],
            "stock_quantity": product["stock_quantity"],
            "stock_status": product["status"],
        },
    }


def generate_order_summary(
    order_id: int,
    customer_id: int,
) -> dict:
    """Return a summary of an authorized customer's order."""

    order = fetch_order_summary(order_id, customer_id)

    if order is None:
        return {
            "found": False,
            "message": "Order not available.",
        }

    return {
        "found": True,
        "entity": "order",
        "summary": {
            "id": order["id"],
            "status": order["status"],
            "payment_status": order["payment_status"],
            "expected_delivery": order["expected_delivery"],
            "delivery_fee": order["delivery_fee"],
            "total_amount": order["total_amount"],
            "total_items": sum(item["quantity"] for item in order["order_items"]),
            "items": order["order_items"],
            "created_at": order["created_at"],
        },
    }


def generate_customer_summary(customer_id: int) -> dict:
    """Return a customer summary using the backend service."""

    try:
        customer = fetch_customer_summary(customer_id)
    except HTTPException as error:
        if error.status_code != 404:
            raise
        return {
            "found": False,
            "message": "Customer not available.",
        }

    return {
        "found": True,
        "entity": "customer",
        "summary": customer,
    }


def generate_sales_summary() -> dict:
    """Return verified business sales metrics."""

    return {
        "found": True,
        "entity": "sales",
        "summary": fetch_sales_summary(),
    }
