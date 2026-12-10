"""Push notifications (MU-065), sent through Expo's push service.

``queue`` adds a push for each phone of the recipients to the current transaction; the
pushes are sent only after it commits (a rolled-back save sends nothing) and in the
background, so a slow push service never slows a save down. Sending is off unless a sender
is configured (``PUSH_ENABLED``), and in tests a fake sender records what would be sent.

What leaves the server is kept small: the app name, the notification's short title (who and
what, e.g. "Homework for Aisha Khan") and ids to open the right screen; never lesson details,
remarks or notes. Tokens Expo reports as no longer registered are removed.
"""

import json
import logging
import urllib.request
import uuid
from collections.abc import Callable, Iterable, Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from typing import Any, Protocol

from sqlalchemy import delete, event, select
from sqlalchemy.orm import Session, sessionmaker

from app.models import PushDevice

logger = logging.getLogger(__name__)

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
BATCH = 100  # Expo accepts at most 100 messages per request
QUEUE_KEY = "muallim_push_queue"


@dataclass(frozen=True)
class PushMessage:
    token: str
    title: str
    body: str
    data: dict[str, str]

    def as_expo(self) -> dict[str, Any]:
        return {
            "to": self.token,
            "title": self.title,
            "body": self.body,
            "data": self.data,
            "sound": "default",
            "channelId": "default",
            "priority": "high",
        }


class PushSender(Protocol):
    def send(self, messages: Sequence[PushMessage]) -> None: ...


_sender: PushSender | None = None


def configure(sender: PushSender | None) -> None:
    """Set (or with None, turn off) the sender used after each commit."""
    global _sender
    _sender = sender


def queue(db: Session, user_ids: Iterable[uuid.UUID], title: str, data: dict[str, str]) -> None:
    """Push ``title`` to every phone of ``user_ids`` once this transaction commits."""
    ids = list(user_ids)
    if _sender is None or not ids:
        return
    tokens = db.scalars(select(PushDevice.token).where(PushDevice.user_id.in_(ids))).all()
    pending: list[PushMessage] = db.info.setdefault(QUEUE_KEY, [])
    pending.extend(PushMessage(token, "Muallim", title, data) for token in tokens)


@event.listens_for(Session, "after_commit")
def _send_after_commit(session: Session) -> None:
    messages: list[PushMessage] = session.info.pop(QUEUE_KEY, [])
    if messages and _sender is not None:
        try:
            _sender.send(messages)
        except Exception:  # never let a push problem break a saved request
            logger.exception("push: could not hand %d messages to the sender", len(messages))


@event.listens_for(Session, "after_rollback")
def _drop_after_rollback(session: Session) -> None:
    session.info.pop(QUEUE_KEY, None)


Post = Callable[[list[dict[str, Any]]], dict[str, Any]]


def _post_to_expo(access_token: str | None) -> Post:
    def post(batch: list[dict[str, Any]]) -> dict[str, Any]:
        headers = {"content-type": "application/json", "accept": "application/json"}
        if access_token:
            headers["authorization"] = f"Bearer {access_token}"
        request = urllib.request.Request(
            EXPO_PUSH_URL, data=json.dumps(batch).encode(), headers=headers, method="POST"
        )
        with urllib.request.urlopen(request, timeout=10) as response:  # noqa: S310
            result: dict[str, Any] = json.load(response)
            return result

    return post


class ExpoPushSender:
    """Sends in a background thread, in batches; forgets tokens Expo no longer knows."""

    def __init__(
        self,
        session_factory: sessionmaker[Session],
        *,
        access_token: str | None = None,
        post: Post | None = None,
        executor: ThreadPoolExecutor | None = None,
    ) -> None:
        self.session_factory = session_factory
        self.post = post or _post_to_expo(access_token)
        self.executor = executor or ThreadPoolExecutor(max_workers=1, thread_name_prefix="push")

    def send(self, messages: Sequence[PushMessage]) -> None:
        self.executor.submit(self.deliver, list(messages))

    def deliver(self, messages: list[PushMessage]) -> None:
        gone: list[str] = []
        for start in range(0, len(messages), BATCH):
            batch = messages[start : start + BATCH]
            try:
                tickets = self.post([message.as_expo() for message in batch]).get("data", [])
            except Exception:
                logger.warning("push: sending %d messages failed", len(batch), exc_info=True)
                continue
            for message, ticket in zip(batch, tickets, strict=False):
                if ticket.get("status") == "error":
                    reason = (ticket.get("details") or {}).get("error", "unknown")
                    if reason == "DeviceNotRegistered":
                        gone.append(message.token)
                    else:
                        logger.warning("push: a message was refused (%s)", reason)
        if gone:
            with self.session_factory() as db:
                db.execute(delete(PushDevice).where(PushDevice.token.in_(gone)))
                db.commit()
            logger.info("push: removed %d phones that are no longer registered", len(gone))
