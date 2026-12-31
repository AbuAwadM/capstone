"""Two small protections for a backend that's open to the internet."""

import logging

from fastapi import HTTPException

# The largest legitimate request is a 2 MB product image.
MAX_BODY_BYTES = 3 * 1024 * 1024


class BodyLimitMiddleware:
    """Refuse (413) bodies over MAX_BODY_BYTES, without reading the rest into memory."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        received = 0

        # Counts what really arrives, because Content-Length can be missing.
        async def limited_receive():
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > MAX_BODY_BYTES:
                raise HTTPException(status_code=413, detail="The request is too large")
            return message

        await self.app(scope, limited_receive, send)


class HideWebhookQuery(logging.Filter):
    """Meta's verification request carries the verify token in the URL: keep it out of the log."""

    def filter(self, record: logging.LogRecord) -> bool:
        # uvicorn.access logs (client, method, path with query, HTTP version, status).
        if isinstance(record.args, tuple) and len(record.args) == 5:
            path = str(record.args[2])
            if "/webhooks/" in path and "?" in path:
                args = list(record.args)
                args[2] = path.split("?")[0] + "?[hidden]"
                record.args = tuple(args)
        return True
