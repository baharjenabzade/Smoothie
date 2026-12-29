"""Community helpers: privacy-safe user cards, blocks, partnerships, live room connections."""
import asyncio
import uuid
from collections import defaultdict
from pathlib import Path

from fastapi import WebSocket
from fastapi.encoders import jsonable_encoder
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.models import Answer, Block, PartnerRequest, PracticeSession, RoomMessage, SpeakingRoom, User
from app.services.bands import round_half


def display_name(u: User) -> str:
    """First name + last initial. Emails are never shown to other learners."""
    parts = u.name.split()
    return parts[0] if len(parts) == 1 else f"{parts[0]} {parts[-1][0]}."


def estimate(db: Session, user_id: int) -> float | None:
    bands = list(db.scalars(select(Answer.overall_band).join(PracticeSession)
                            .where(PracticeSession.user_id == user_id).order_by(Answer.created_at.desc()).limit(5)))
    return round_half(sum(bands) / len(bands)) if bands else None


def public_user(db: Session, u: User, with_band: bool = True) -> dict:
    return {"id": u.id, "name": display_name(u), "bio": u.bio, "avatar": u.avatar, "target_band": u.target_band,
            "band": estimate(db, u.id) if (with_band and u.show_band) else None}


def blocked_ids(db: Session, user_id: int) -> set[int]:
    rows = db.execute(select(Block.blocker_id, Block.blocked_id).where(
        or_(Block.blocker_id == user_id, Block.blocked_id == user_id))).all()
    return {b if a == user_id else a for a, b in rows}


def partner_ids(db: Session, user_id: int) -> set[int]:
    rows = db.execute(select(PartnerRequest.from_id, PartnerRequest.to_id).where(
        PartnerRequest.status == "accepted",
        or_(PartnerRequest.from_id == user_id, PartnerRequest.to_id == user_id))).all()
    return {b if a == user_id else a for a, b in rows}


class RoomHub:
    """In-memory WebSocket fan-out per speaking room (single process; use Redis pub/sub to scale out)."""

    def __init__(self) -> None:
        self.rooms: dict[int, dict[WebSocket, int]] = defaultdict(dict)
        self.lock = asyncio.Lock()

    async def join(self, room_id: int, ws: WebSocket, user_id: int) -> None:
        async with self.lock:
            self.rooms[room_id][ws] = user_id
        await self.presence(room_id)

    async def leave(self, room_id: int, ws: WebSocket) -> None:
        async with self.lock:
            self.rooms[room_id].pop(ws, None)
        await self.presence(room_id)

    def online(self, room_id: int) -> list[int]:
        return sorted(set(self.rooms.get(room_id, {}).values()))

    async def presence(self, room_id: int) -> None:
        await self.broadcast(room_id, {"type": "presence", "online": self.online(room_id)})

    async def broadcast(self, room_id: int, payload: dict, skip_user_ids: set[int] | None = None) -> None:
        dead = []
        payload = jsonable_encoder(payload)  # message rows carry datetimes; send_json can't encode them
        for ws, uid in list(self.rooms.get(room_id, {}).items()):
            if skip_user_ids and uid in skip_user_ids:
                continue
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.rooms[room_id].pop(ws, None)


hub = RoomHub()


# Free database hosting stops accepting any writes once it is full (Neon: 512 MB), so old recordings make room for new ones.
VOICE_KEEP_BYTES = 150 * 1024 * 1024


def save_voice_file(name: str, data: bytes) -> Path:
    from app.core.config import get_settings
    path = get_settings().upload_dir / "voice" / name
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{uuid.uuid4().hex}.tmp")
    tmp.write_bytes(data)
    tmp.replace(path)  # a reader never sees half a file
    return path


def drop_old_recordings(db: Session) -> None:
    """Clears the oldest recordings beyond VOICE_KEEP_BYTES. Their messages stay."""
    size, total = func.length(RoomMessage.audio_data), 0
    for mid, n in db.execute(select(RoomMessage.id, size).where(RoomMessage.audio_data.is_not(None)).order_by(RoomMessage.id.desc())):
        total += n
        if total > VOICE_KEEP_BYTES:
            db.execute(update(RoomMessage).where(RoomMessage.id <= mid).values(audio_data=None))
            return


def delete_voice_files(db: Session, *, user_id: int | None = None, club_id: int | None = None) -> None:
    """Removes voice-note files from disk before their messages are deleted: one learner's (account deletion)
    or every note in a club's sessions (club deletion). The database rows go with the cascade; files would not."""
    from app.core.config import get_settings
    stmt = select(RoomMessage).where(RoomMessage.kind == "voice")
    if user_id is not None:
        stmt = stmt.where(RoomMessage.user_id == user_id)
    if club_id is not None:
        stmt = stmt.join(SpeakingRoom, SpeakingRoom.id == RoomMessage.room_id).where(SpeakingRoom.club_id == club_id)
    folder = get_settings().upload_dir / "voice"
    for m in db.scalars(stmt):
        if m.audio_file:
            (folder / m.audio_file).unlink(missing_ok=True)
