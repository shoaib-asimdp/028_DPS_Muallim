"""Phones registered for push notifications (MU-065)."""

from typing import Annotated, Literal

from pydantic import Field

from app.schemas.base import APIModel

# Expo push tokens look like ExponentPushToken[xxxxxxxx] (or ExpoPushToken[...]).
PushToken = Annotated[
    str, Field(pattern=r"^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,100}\]$", max_length=200)
]


class DeviceRegister(APIModel):
    token: PushToken
    platform: Literal["ios", "android"]


class DeviceRemove(APIModel):
    token: PushToken
