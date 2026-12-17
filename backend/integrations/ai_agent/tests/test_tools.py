import pytest

from unittest.mock import Mock

# Initialize backend models before running tests.
import main  # noqa: F401

from integrations.ai_agent.guardrails import ActorContext
from integrations.ai_agent import tools


CUSTOMER = ActorContext(
    role="customer",
    customer_id=7,
)

ADMIN = ActorContext(
    role="admin",
    agent_id=1,
)

STAFF = ActorContext(
    role="agent",
    agent_id=2,
    permissions=frozenset({"viewProducts"}),
)


def tool_names(actor):
    return {item["function"]["name"] for item in tools.get_tool_schemas(actor)}


def test_customer_tool_count():
    assert len(tool_names(CUSTOMER)) == 6


def test_admin_tool_count():
    assert len(tool_names(ADMIN)) == 5


def test_staff_tool_count():
    assert len(tool_names(STAFF)) == 2


def test_customer_sales_tool_hidden():
    assert "get_sales_summary" not in tool_names(CUSTOMER)


def test_admin_sales_tool_visible():
    assert "get_sales_summary" in tool_names(ADMIN)


def test_staff_customer_summary_hidden():
    assert "get_customer_summary" not in tool_names(STAFF)


def test_valid_order_arguments():
    assert tools.parse_arguments(
        "get_order_summary",
        {"order_id": 25},
    ) == {"order_id": 25}


def test_json_arguments():
    assert tools.parse_arguments(
        "get_order_summary",
        '{"order_id": 25}',
    ) == {"order_id": 25}


def test_invalid_json():
    with pytest.raises(ValueError):
        tools.parse_arguments(
            "get_order_summary",
            "{invalid",
        )


def test_negative_order_id():
    with pytest.raises(ValueError):
        tools.parse_arguments(
            "get_order_summary",
            {"order_id": -5},
        )


def test_string_order_id():
    with pytest.raises(ValueError):
        tools.parse_arguments(
            "get_order_summary",
            {"order_id": "25"},
        )


def test_boolean_order_id():
    with pytest.raises(ValueError):
        tools.parse_arguments(
            "get_order_summary",
            {"order_id": True},
        )


def test_customer_identity_override_blocked():
    with pytest.raises(ValueError):
        tools.parse_arguments(
            "get_order_summary",
            {
                "order_id": 25,
                "customer_id": 999,
            },
        )


def test_unknown_tool_blocked():
    with pytest.raises(PermissionError):
        tools.execute_tool(
            CUSTOMER,
            "execute_terminal",
            {},
        )


def test_customer_cannot_execute_sales(monkeypatch):
    mock = Mock()
    monkeypatch.setattr(tools, "generate_sales_summary", mock)

    with pytest.raises(PermissionError):
        tools.execute_tool(
            CUSTOMER,
            "get_sales_summary",
            {},
        )

    mock.assert_not_called()


def test_order_uses_trusted_customer_id(monkeypatch):
    mock = Mock(return_value={"found": True})

    monkeypatch.setattr(tools, "generate_order_summary", mock)

    tools.execute_tool(
        CUSTOMER,
        "get_order_summary",
        {"order_id": 25},
    )

    mock.assert_called_once_with(
        order_id=25,
        customer_id=7,
    )


def test_order_status_uses_trusted_identity(monkeypatch):
    mock = Mock(return_value=None)

    monkeypatch.setattr(tools, "fetch_order_status", mock)

    result = tools.execute_tool(
        CUSTOMER,
        "get_order_status",
        {"order_id": 25},
    )

    assert result["found"] is False

    mock.assert_called_once_with(
        order_id=25,
        customer_id=7,
    )


def test_admin_sales_execution(monkeypatch):
    mock = Mock(return_value={"found": True})

    monkeypatch.setattr(tools, "generate_sales_summary", mock)

    result = tools.execute_tool(
        ADMIN,
        "get_sales_summary",
        {},
    )

    assert result["found"] is True
    mock.assert_called_once_with()


def test_empty_search_query():
    with pytest.raises(ValueError):
        tools.parse_arguments(
            "search_products",
            {"query": "   "},
        )


def test_negative_price():
    with pytest.raises(ValueError):
        tools.parse_arguments(
            "search_products",
            {
                "query": "shirt",
                "max_price": -10,
            },
        )


def test_excessive_search_limit():
    with pytest.raises(ValueError):
        tools.parse_arguments(
            "search_products",
            {
                "query": "shirt",
                "limit": 1000,
            },
        )


def test_valid_search_execution(monkeypatch):
    mock = Mock(return_value=[{"name": "Black Shirt"}])

    monkeypatch.setattr(tools, "fetch_products", mock)

    result = tools.execute_tool(
        CUSTOMER,
        "search_products",
        {"query": "shirt"},
    )

    assert result["found"] is True

    mock.assert_called_once_with(
        query="shirt",
        max_price=None,
        in_stock_only=False,
        limit=10,
    )


def test_empty_sales_arguments():
    assert (
        tools.parse_arguments(
            "get_sales_summary",
            {},
        )
        == {}
    )


def test_unexpected_sales_arguments():
    with pytest.raises(ValueError):
        tools.parse_arguments(
            "get_sales_summary",
            {"role": "admin"},
        )


@pytest.mark.parametrize("quantity", [0, 1, 25])
def test_customer_product_search_hides_inventory(monkeypatch, quantity):
    product = {
        "id": 1,
        "name": "Shirt",
        "price": 100,
        "category": {"id": 2, "name": "Clothing"},
        "stock_quantity": quantity,
        "status": "low-stock",
        "internal": "secret",
    }
    monkeypatch.setattr(tools, "fetch_products", Mock(return_value=[product]))
    result = tools.execute_tool(CUSTOMER, "search_products", {"query": "shirt"})
    assert result["products"] == [
        {
            "id": 1,
            "name": "Shirt",
            "price": 100,
            "category": "Clothing",
            "available": quantity > 0,
        }
    ]
    admin = tools.execute_tool(ADMIN, "search_products", {"query": "shirt"})
    assert admin["products"][0]["stock_quantity"] == quantity


def test_customer_product_summary_hides_inventory(monkeypatch):
    monkeypatch.setattr(
        tools,
        "generate_product_summary",
        Mock(
            return_value={
                "found": True,
                "entity": "product",
                "summary": {
                    "id": 1,
                    "name": "Shirt",
                    "stock_quantity": 3,
                    "stock_status": "low-stock",
                },
            }
        ),
    )
    result = tools.execute_tool(CUSTOMER, "get_product_summary", {"product_id": 1})
    assert result["summary"] == {"id": 1, "name": "Shirt", "available": True}
