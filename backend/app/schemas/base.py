"""Base class for request/response schemas: strict input by default."""

from pydantic import BaseModel, ConfigDict


class APIModel(BaseModel):
    """Rejects unknown fields and strips surrounding whitespace from strings."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
