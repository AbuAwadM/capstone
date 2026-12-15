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

from .data_access import (
    fetch_products,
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


class EmptyArgs(ToolArguments):
    pass


TOOL_DEFINITIONS = {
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

    if tool_name == "search_products":
        products = fetch_products(**args)

        return {
            "found": bool(products),
            "products": products,
        }

    if tool_name == "get_product_summary":
        return generate_product_summary(args["product_id"])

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
