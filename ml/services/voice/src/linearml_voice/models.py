from __future__ import annotations

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class CloneRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profile_id: UUID
    sample_path: str = Field(min_length=1)
    artifact_dir: str = Field(min_length=1)


class CloneResponse(BaseModel):
    ok: Literal[True] = True
    artifact_path: str
    duration_ms: int = Field(ge=1)
    embedding_dim: int = Field(ge=0)


class DubRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    job_id: UUID
    mode: Literal["text", "audio"]
    artifact_path: str = Field(min_length=1)
    text: str = Field(min_length=1)
    source_audio_path: str | None = None
    output_path: str = Field(min_length=1)
    language: Literal["en"] = "en"

    @model_validator(mode="after")
    def validate_mode_inputs(self) -> DubRequest:
        if self.mode == "audio" and not self.source_audio_path:
            raise ValueError("source_audio_path is required for audio mode")
        return self


class DubResponse(BaseModel):
    ok: Literal[True] = True
    output_path: str
    duration_ms: int = Field(ge=1)
    mime: Literal["audio/wav"] = "audio/wav"
