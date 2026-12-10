"""Your own phones for push notifications (MU-065). Any signed-in user, own devices only."""

from datetime import UTC, datetime

from fastapi import APIRouter, Response, status
from sqlalchemy import delete, select

from app.api.deps import ActiveUserDep, DbSession
from app.models import PushDevice
from app.schemas.device import DeviceRegister, DeviceRemove

router = APIRouter(prefix="/devices", tags=["devices"])


@router.put("", status_code=status.HTTP_204_NO_CONTENT)
def register_device(body: DeviceRegister, user: ActiveUserDep, db: DbSession) -> Response:
    """Receive push notifications on this phone. A token already registered (a phone that
    changed hands) moves to you."""
    device = db.scalar(select(PushDevice).where(PushDevice.token == body.token))
    if device is None:
        db.add(PushDevice(user_id=user.id, token=body.token, platform=body.platform))
    else:
        device.user_id = user.id
        device.platform = body.platform
        device.last_seen_at = datetime.now(UTC)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/remove", status_code=status.HTTP_204_NO_CONTENT)
def remove_device(body: DeviceRemove, user: ActiveUserDep, db: DbSession) -> Response:
    """Stop push notifications on this phone (sign-out). Only your own phone is removed."""
    db.execute(
        delete(PushDevice).where(PushDevice.token == body.token, PushDevice.user_id == user.id)
    )
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
