"""Restricted business tools for the OmniShop AI Agent."""

import json

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    ValidationError,
)

from .guardrails import (
    ActorContext,
    authorize_tool,
    get_allowed_tools,
)

from .checkout import prepare_order

from .data_access import (
    fetch_products,
    fetch_categories,
    fetch_order_status,
    fetch_customer_orders,
)

from .summaries import (
    generate_product_summary,
    generate_order_summary,
    generate_customer_summary,
    generate_sales_summary,
)


MAX_ID = 2147483647


class ToolArguments(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        strict=True,
        str_strip_whitespace=True,
    )


class ProductSearchArgs(ToolArguments):
    query: str = Field(min_length=1, max_length=200)
    max_price: int | None = Field(default=None, ge=0)
    in_stock_only: bool = False
    limit: int = Field(default=10, ge=1, le=20)


class ProductSummaryArgs(ToolArguments):
    product_id: int = Field(gt=0, le=MAX_ID)


class OrderArgs(ToolArguments):
    order_id: int = Field(gt=0, le=MAX_ID)


class CustomerOrdersArgs(ToolArguments):
    limit: int = Field(default=10, ge=1, le=20)


class CustomerSummaryArgs(ToolArguments):
    customer_id: int = Field(gt=0, le=MAX_ID)


class StaffOrderArgs(ToolArguments):
    customer_id: int = Field(gt=0, le=MAX_ID)
    order_id: int = Field(gt=0, le=MAX_ID)


class CheckoutItem(ToolArguments):
    product_id: int = Field(gt=0, le=MAX_ID)
    quantity: int = Field(gt=0, le=1000)


class PrepareOrderArgs(ToolArguments):
    recipient_name: str = Field(min_length=1, max_length=100)
    phone: str = Field(min_length=3, max_length=30)
    city: str = Field(min_length=1, max_length=100)
    address_details: str = Field(min_length=1, max_length=500)
    items: list[CheckoutItem] = Field(min_length=1, max_length=20)


class EmptyArgs(ToolArguments):
    pass


TOOL_DEFINITIONS = {
    "list_categories": (
        EmptyArgs,
        "List real shop categories containing customer-visible products. Use for general catalog questions.",
    ),
    "prepare_order": (
        PrepareOrderArgs,
        "Prepare a customer order quote once the customer requests to buy and supplies "
        "products, quantities and delivery details. Does not place an order. "
        "The customer must send CONFIRM ORDER after receiving the quote.",
    ),
    "search_products": (
        ProductSearchArgs,
        "Search current visible products by name or category. "
        "Optionally filter by maximum price and availability.",
    ),
    "get_product_summary": (
        ProductSummaryArgs,
        "Retrieve verified product details, price, category "
        "and current stock availability.",
    ),
    "get_order_status": (
        OrderArgs,
        "Retrieve the authenticated customer's order status, "
        "payment status and expected delivery date.",
    ),
    "get_order_summary": (
        OrderArgs,
        "Retrieve a detailed summary of an order belonging "
        "to the authenticated customer.",
    ),
    "get_my_orders": (
        CustomerOrdersArgs,
        "Retrieve recent orders belonging to the authenticated customer.",
    ),
    "get_customer_summary": (
        CustomerSummaryArgs,
        "Retrieve an authorized customer business summary. "
        "Available only to permitted staff and administrators.",
    ),
    "get_customer_order_summary": (
        StaffOrderArgs,
        "Retrieve a specific customer's order summary. "
        "Available only to permitted staff and administrators.",
    ),
    "get_sales_summary": (
        EmptyArgs,
        "Retrieve paid and delivered sales statistics, "
        "product revenue, units sold, and highest and lowest "
        "selling products among products with recorded sales. "
        "Available only to administrators.",
    ),
}


def get_tool_schemas(actor: ActorContext) -> list[dict]:
    """Expose only tools authorized for the current actor."""

    allowed = get_allowed_tools(actor)

    return [
        {
            "type": "function",
            "function": {
                "name": name,
                "description": description,
                "parameters": model.model_json_schema(),
            },
        }
        for name, (model, description) in TOOL_DEFINITIONS.items()
        if name in allowed
    ]


def parse_arguments(
    tool_name: str,
    arguments: str | dict,
) -> dict:
    """Validate arguments before any database operation."""

    if tool_name not in TOOL_DEFINITIONS:
        raise PermissionError("Unknown tool.")

    if isinstance(arguments, str):
        if len(arguments) > 10000:
            raise ValueError("Tool arguments are too large.")

        try:
            arguments = json.loads(arguments)
        except json.JSONDecodeError:
            raise ValueError("Invalid tool argument JSON.") from None

    if not isinstance(arguments, dict):
        raise ValueError("Tool arguments must be an object.")

    model = TOOL_DEFINITIONS[tool_name][0]

    try:
        return model.model_validate(arguments).model_dump()
    except ValidationError:
        raise ValueError("Invalid tool arguments.") from None


def _customer_product(product: dict) -> dict:
    """Keep only customer-facing product fields; never return low-stock status."""
    public = {
        key: product[key]
        for key in ("id", "name", "description", "price", "category")
        if key in product
    }
    public["available"] = product.get("stock_quantity", 0) > 0
    # Category has a fixed public schema in the data layer.
    if isinstance(public.get("category"), dict):
        public["category"] = public["category"].get("name")
    return public


def execute_tool(
    actor: ActorContext,
    tool_name: str,
    arguments: str | dict,
) -> dict:
    """Execute an authorized, validated business tool."""

    authorize_tool(actor, tool_name)

    args = parse_arguments(
        tool_name,
        arguments,
    )

    if tool_name == "list_categories":
        return {"categories": fetch_categories()}

    if tool_name == "prepare_order":
        return prepare_order(actor, args)

    if tool_name == "search_products":
        products = fetch_products(**args)
        if actor.role == "customer":
            products = [_customer_product(p) for p in products]

        return {
            "found": bool(products),
            "products": products,
        }

    if tool_name == "get_product_summary":
        result = generate_product_summary(args["product_id"])
        if actor.role == "customer" and result.get("found"):
            return {
                "found": True,
                "entity": "product",
                "summary": _customer_product(result["summary"]),
            }
        return result

    if tool_name == "get_order_status":
        order = fetch_order_status(
            order_id=args["order_id"],
            customer_id=actor.customer_id,
        )

        if order is None:
            return {
                "found": False,
                "message": "Order not available.",
            }

        return {
            "found": True,
            "order": order,
        }

    if tool_name == "get_order_summary":
        return generate_order_summary(
            order_id=args["order_id"],
            customer_id=actor.customer_id,
        )

    if tool_name == "get_my_orders":
        orders = fetch_customer_orders(
            customer_id=actor.customer_id,
            limit=args["limit"],
        )

        return {
            "found": bool(orders),
            "orders": orders,
        }

    if tool_name == "get_customer_summary":
        return generate_customer_summary(args["customer_id"])

    if tool_name == "get_customer_order_summary":
        return generate_order_summary(
            order_id=args["order_id"],
            customer_id=args["customer_id"],
        )

    if tool_name == "get_sales_summary":
        return generate_sales_summary()

    raise PermissionError("Tool execution denied.")
