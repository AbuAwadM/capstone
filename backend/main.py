import logging
from contextlib import asynccontextmanager

# Import every module's models so SQLAlchemy knows all tables and
# relationships (e.g. Conversation.customer -> Customer) before the first query.
import modules.agents.models  # noqa: F401
import modules.conversations.models  # noqa: F401
import modules.customers.models  # noqa: F401
import modules.orders.models  # noqa: F401
import modules.products.models  # noqa: F401
from core.config import settings
from core.http_safety import BodyLimitMiddleware, HideWebhookQuery
from db.database import create_tables
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from modules.agents.router import router as human_agents_router
from modules.auth.router import router as auth_router
from integrations.ai_agent.router import router as ai_router
from modules.conversations.router import router as conversations_router
from modules.conversations.webhooks import router as webhooks_router
from modules.customers.router import router as customers_router
from modules.orders.router import router as orders_router
from modules.products.categories_router import router as categories_router
from modules.products.router import router as products_router


logging.getLogger("uvicorn.access").addFilter(HideWebhookQuery())


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    yield


app = FastAPI(
    title="Omnishop",
    description="An e-commerce platform for buying and selling products online.",
    version="0.1.0",
    # The API docs are for development: only with DEBUG=True.
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url="/redoc" if settings.DEBUG else None,
    openapi_url="/openapi.json" if settings.DEBUG else None,
    lifespan=lifespan,
)

app.add_middleware(BodyLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,  # List of allowed origins for CORS
    allow_credentials=True,  # Allow credentials to be included
    allow_methods=["*"],  # Get, Post, Put, Delete, etc.
    allow_headers=[
        "*"
    ],  # Addition information about the request, such as content type, authorization, etc.
)

# All routes live under /api (e.g. /api/conversations), which is what the
# Vite dev server proxies to this backend.
app.include_router(auth_router, prefix=settings.API_PREFIX)
app.include_router(human_agents_router, prefix=settings.API_PREFIX)
app.include_router(conversations_router, prefix=settings.API_PREFIX)
app.include_router(webhooks_router, prefix=settings.API_PREFIX)
app.include_router(customers_router, prefix=settings.API_PREFIX)
app.include_router(products_router, prefix=settings.API_PREFIX)
app.include_router(categories_router, prefix=settings.API_PREFIX)
app.include_router(orders_router, prefix=settings.API_PREFIX)
app.include_router(ai_router, prefix=settings.API_PREFIX)


@app.get("/health", include_in_schema=False)
def health():
    """Liveness check used by Render and the CI/CD smoke tests."""
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
