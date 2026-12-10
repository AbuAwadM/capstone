
from typing import Protocol

from integrations.ai_agent.schemas import (
    ProductSchema,
    OrderStatusSchema,
    SalesSummarySchema,
)


class DataProvider(Protocol):

    def find_product(
        self,
        product_name: str,
    ) -> ProductSchema | None:
        ...

    def find_order_status(
        self,
        order_id: str,
        customer_id: str,
    ) -> OrderStatusSchema | None:
        ...

    def get_sales_summary(
        self,
    ) -> SalesSummarySchema | None:
        ...


_provider: DataProvider | None = None


def configure_data_provider(provider: DataProvider):
    global _provider
    _provider = provider


def get_data_provider() -> DataProvider:
    if _provider is None:
        raise RuntimeError(
            "Business data provider is not configured."
        )

    return _provider


def find_product(product_name: str):
    if not isinstance(product_name, str) or not product_name.strip():
        return None

    return get_data_provider().find_product(product_name)


def find_order_status(order_id: str, customer_id: str):
    if not isinstance(order_id, str) or not order_id.strip():
        return None

    if not isinstance(customer_id, str) or not customer_id.strip():
        return None

    return get_data_provider().find_order_status(
        order_id,
        customer_id,
    )


def get_sales_summary_service():
    return get_data_provider().get_sales_summary()
