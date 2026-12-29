from typing import Literal

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_current_user
from app.core.ratelimit import limiter
from app.db import get_db
from app.models import User
from app.services.speech import clip_path, get_synth, store

router = APIRouter(tags=["speech"])


class SpeechIn(BaseModel):
    text: str = Field(min_length=1, max_length=600, pattern=r"[A-Za-z]")
    voice: Literal["emma", "george", "isabella", "fable", "heart"] = "emma"


@router.post("/speech", response_class=FileResponse)
async def speech(data: SpeechIn, user: User = Depends(get_current_user), db: Session = Depends(get_db),
                 synth=Depends(get_synth)):
    """One text read by a natural voice. Only texts nobody has asked for before count towards the limit."""
    text = " ".join(data.text.split())
    path = clip_path(text, data.voice)
    if not path.exists():
        limiter.check(f"speech:{user.id}", get_settings().speech_clips_per_day, 24 * 3600)
        db.commit()  # release the connection while the voice is made
        store(path, await synth(text, data.voice))
    return FileResponse(path, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=86400"})
