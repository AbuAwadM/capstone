import logging
from contextlib import asynccontextmanager

from core.config import settings
from db.migrate import upgrade_to_head
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Registers every model so SQLAlchemy knows all tables and relationships
# (e.g. Conversation.customer -> Customer) before the first query.
import db.models  # noqa: F401
from modules.auth.router import router as auth_router
from modules.conversations.router import router as conversations_router
from modules.conversations.webhooks import router as webhooks_router

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Brings the database up to the latest migration (see migrations/).
    upgrade_to_head()
    yield


app = FastAPI(
    title="Omnishop",
    description="An e-commerce platform for buying and selling products online.",
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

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
app.include_router(conversations_router, prefix=settings.API_PREFIX)
app.include_router(webhooks_router, prefix=settings.API_PREFIX)


@app.get("/health", include_in_schema=False)
def health():
    """Liveness check used by Render and the CI/CD smoke tests."""
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
