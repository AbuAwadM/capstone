
import os
import secrets

from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Depends
from fastapi.security import APIKeyHeader
from pydantic import BaseModel, Field, ConfigDict

from openai import (
    APIConnectionError,
    APITimeoutError,
    APIStatusError,
)

from integrations.ai_agent.service import ask_agent


load_dotenv()

app = FastAPI(title="OmniShop AI Agent API")


# ==================================================
# 1. INTERNAL API SECURITY
# ==================================================

INTERNAL_API_KEY = os.getenv("AGENT_INTERNAL_API_KEY")

if not INTERNAL_API_KEY:
    raise RuntimeError(
        "AGENT_INTERNAL_API_KEY is not configured"
    )


api_key_header = APIKeyHeader(
    name="X-Agent-Key",
    auto_error=False,
)


def verify_internal_key(
    x_agent_key: str | None = Depends(api_key_header)
):

    if (
        not x_agent_key
        or not secrets.compare_digest(
            x_agent_key,
            INTERNAL_API_KEY,
        )
    ):
        raise HTTPException(
            status_code=401,
            detail="Unauthorized API request",
        )


# ==================================================
# 2. REQUEST SCHEMAS
# ==================================================

class ConversationMessage(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    role: Literal["user", "assistant"]

    content: str = Field(
        min_length=1,
        max_length=2000,
    )


class ChatRequest(BaseModel):

    message: str = Field(
        min_length=1,
        max_length=4000,
    )

    role: str

    customer_id: str | None = None

    conversation_history: list[
        ConversationMessage
    ] = Field(
        default_factory=list,
        max_length=10,
    )


# ==================================================
# 3. HEALTH ENDPOINT
# ==================================================

@app.get("/health")
def health_check():

    return {"status": "ok"}


# ==================================================
# 4. AGENT CHAT ENDPOINT
# ==================================================

@app.post(
    "/agent/chat",
    dependencies=[Depends(verify_internal_key)],
)
def agent_chat(request: ChatRequest):

    if request.role not in ("owner", "customer"):
        raise HTTPException(
            status_code=403,
            detail="Invalid role",
        )

    if request.role == "customer" and (
        not request.customer_id
        or not request.customer_id.strip()
    ):
        raise HTTPException(
            status_code=403,
            detail="Customer identity required",
        )

    if not request.message.strip():
        raise HTTPException(
            status_code=422,
            detail="Message cannot be empty",
        )

    history = [
        item.model_dump()
        for item in request.conversation_history
    ]

    try:

        if history:

            answer = ask_agent(
                message=request.message,
                role=request.role,
                customer_id=request.customer_id,
                conversation_history=history,
            )

        else:

            answer = ask_agent(
                message=request.message,
                role=request.role,
                customer_id=request.customer_id,
            )

        return {"reply": answer}

    except APITimeoutError:

        raise HTTPException(
            status_code=504,
            detail="AI service timed out",
        )

    except APIConnectionError:

        raise HTTPException(
            status_code=503,
            detail="AI service connection failed",
        )

    except APIStatusError:

        raise HTTPException(
            status_code=502,
            detail="AI provider returned an error",
        )

    except (ValueError, KeyError, TypeError):

        raise HTTPException(
            status_code=502,
            detail="AI response could not be processed",
        )

