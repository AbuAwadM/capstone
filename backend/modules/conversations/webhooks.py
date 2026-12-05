"""One webhook endpoint for every channel: POST /api/webhooks/{platform}.

The channel's adapter checks the request really comes from the platform and
turns it into InboundMessage objects; storing them is the same for every
platform. Webhooks don't use login tokens: platforms prove themselves with
their own secret or signature instead.
"""

from typing import Annotated

from db.database import get_db
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from integrations.channels.registry import get_adapter
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from modules.conversations import events, service

router = APIRouter(prefix="/webhooks", tags=["webhooks"])


@router.post("/{platform}")
async def receive_webhook(
    platform: str,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    background_tasks: BackgroundTasks,
):
    adapter = get_adapter(platform)
    if adapter is None:
        raise HTTPException(status_code=404, detail="Channel not connected")

    body = await request.body()
    if not adapter.verify_request(request.headers, body):
        raise HTTPException(status_code=403, detail="Invalid webhook signature")

    def store() -> list[int]:
        stored = []
        for inbound in adapter.parse_webhook(body):
            message = service.receive_message(db, inbound)
            if message is not None:  # None = already stored
                stored.append(message.id)
        return stored

    # The database calls are blocking, so they run off the event loop.
    for message_id in await run_in_threadpool(store):
        background_tasks.add_task(events.publish, "message_received", message_id)

    # Answer quickly: platforms retry webhooks that are slow or fail.
    return {"ok": True}
