"""Clubs, club posts, speaking sessions (rooms), partners, blocks and reports."""
import re
import uuid
from functools import partial
from datetime import datetime, timezone
from typing import Literal

from anyio import from_thread
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_current_user, session_user
from app.core.ratelimit import limiter
from app.db import get_db
from app.models import (
    Answer, Block, Club, ClubMember, ClubPost, PostReaction, PartnerRequest, PracticeSession, Question, Report, RoomMember,
    RoomMessage, SpeakingRoom, User,
)
from app.schemas import QuestionOut
from app.services.community import (
    blocked_ids, delete_voice_files, display_name, drop_old_recordings, estimate, hub, partner_ids, public_user, save_voice_file,
)
from app.services.notifications import forget_actor, notify, notify_once

router = APIRouter(tags=["community"])


def _404(what="Not found."):
    return HTTPException(404, detail={"code": "not_found", "message": what})


def _403(msg="You don't have access to this."):
    return HTTPException(403, detail={"code": "forbidden", "message": msg})


def _member(db: Session, club_id: int, user_id: int) -> ClubMember | None:
    return db.scalar(select(ClubMember).where(ClubMember.club_id == club_id, ClubMember.user_id == user_id))


# ============================================================================ clubs

class ClubIn(BaseModel):
    name: str = Field(min_length=3, max_length=120)
    description: str = Field(min_length=10, max_length=1000)
    focus: str = Field(default="general", max_length=40)
    band_min: float = Field(default=4.0, ge=0, le=9)
    band_max: float = Field(default=9.0, ge=0, le=9)


def club_out(db: Session, c: Club, user: User) -> dict:
    count = db.scalar(select(func.count()).select_from(ClubMember).where(ClubMember.club_id == c.id)) or 0
    m = _member(db, c.id, user.id)
    return {"id": c.id, "slug": c.slug, "name": c.name, "description": c.description, "focus": c.focus,
            "band_min": c.band_min, "band_max": c.band_max, "is_official": c.is_official, "member_count": count,
            "is_member": m is not None, "role": m.role if m else None, "created_at": c.created_at}


@router.get("/clubs")
def list_clubs(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    clubs = db.scalars(select(Club).order_by(Club.is_official.desc(), Club.created_at))
    return [club_out(db, c, user) for c in clubs]


@router.post("/clubs", status_code=201)
def create_club(data: ClubIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not user.is_admin:  # clubs are curated: only admins open new ones
        raise HTTPException(403, detail={"code": "forbidden", "message": "Only admins can create clubs."})
    if data.band_min > data.band_max:
        raise HTTPException(422, detail={"code": "validation_error", "message": "Band range is invalid.",
                                         "fields": {"band_min": "Band range is invalid"}})
    limiter.check(f"club-create:{user.id}", 3, 3600)
    slug = re.sub(r"[^a-z0-9]+", "-", data.name.lower()).strip("-")[:60] + "-" + uuid.uuid4().hex[:5]
    c = Club(slug=slug, name=data.name.strip(), description=data.description.strip(), focus=data.focus,
             band_min=data.band_min, band_max=data.band_max, created_by_id=user.id)
    db.add(c)
    db.flush()
    db.add(ClubMember(club_id=c.id, user_id=user.id, role="owner"))
    db.commit()
    return club_out(db, c, user)


@router.get("/clubs/{club_id}")
def get_club(club_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.get(Club, club_id)
    if not c:
        raise _404("Club not found.")
    hidden = blocked_ids(db, user.id)
    members = db.scalars(select(User).join(ClubMember, ClubMember.user_id == User.id)
                         .where(ClubMember.club_id == c.id).order_by(ClubMember.joined_at.desc()).limit(24))
    data = club_out(db, c, user)
    data["members"] = [public_user(db, u) for u in members if u.id not in hidden]
    rooms = db.scalars(select(SpeakingRoom).where(SpeakingRoom.club_id == c.id, SpeakingRoom.status == "open")
                       .order_by(SpeakingRoom.created_at.desc()).limit(20))
    data["rooms"] = [room_summary(db, r, user) for r in rooms]
    return data


@router.post("/clubs/{club_id}/join", status_code=204)
def join_club(club_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not db.get(Club, club_id):
        raise _404("Club not found.")
    db.add(ClubMember(club_id=club_id, user_id=user.id))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()


@router.post("/clubs/{club_id}/leave", status_code=204)
def leave_club(club_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    m = _member(db, club_id, user.id)
    if m:
        if m.role == "owner":
            raise HTTPException(400, detail={"code": "owner_cannot_leave", "message": "Owners can delete the club instead."})
        db.delete(m)
        db.commit()


@router.delete("/clubs/{club_id}", status_code=204)
def delete_club(club_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.get(Club, club_id)
    m = _member(db, club_id, user.id) if c else None
    if not c or not m or m.role != "owner" or c.is_official:
        raise _403()
    delete_voice_files(db, club_id=c.id)
    db.delete(c)
    db.commit()


# ============================================================================ posts

class PostIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)
    shared_answer_id: int | None = None
    parent_id: int | None = None  # set to reply to a top-level post


class ReactionIn(BaseModel):
    value: Literal[1, 0, -1]  # like, clear, dislike


def _reactions(db: Session, post_ids: list[int], viewer_id: int) -> dict[int, dict]:
    """Likes, dislikes and the viewer's own reaction for each post."""
    out = {i: {"likes": 0, "dislikes": 0, "my_reaction": 0} for i in post_ids}
    if not post_ids:
        return out
    for pid, value, n in db.execute(select(PostReaction.post_id, PostReaction.value, func.count())
                                    .where(PostReaction.post_id.in_(post_ids)).group_by(PostReaction.post_id, PostReaction.value)):
        out[pid]["likes" if value > 0 else "dislikes"] = n
    for pid, value in db.execute(select(PostReaction.post_id, PostReaction.value)
                                 .where(PostReaction.post_id.in_(post_ids), PostReaction.user_id == viewer_id)):
        out[pid]["my_reaction"] = value
    return out


def post_out(db: Session, p: ClubPost, viewer: User, reactions: dict[int, dict] | None = None,
             replies: list[dict] | None = None) -> dict:
    author = db.get(User, p.user_id)
    shared = None
    if p.shared_answer_id:
        a = db.get(Answer, p.shared_answer_id)
        if a:
            shared = {"question": a.question.text, "part": a.question.part, "band": a.overall_band,
                      "text": a.text, "input_mode": a.input_mode}
    r = (reactions or {}).get(p.id) or {"likes": 0, "dislikes": 0, "my_reaction": 0}
    out = {"id": p.id, "body": p.body, "author": public_user(db, author, with_band=False) if author else None,
           "mine": p.user_id == viewer.id, "shared": shared, "created_at": p.created_at, "parent_id": p.parent_id, **r}
    if p.parent_id is None:
        out["replies"] = replies or []
    return out


@router.get("/clubs/{club_id}/posts")
def list_posts(club_id: int, before: int | None = None, user: User = Depends(get_current_user),
               db: Session = Depends(get_db)):
    if not _member(db, club_id, user.id):
        raise _403("Join the club to read its posts.")
    hidden = blocked_ids(db, user.id)
    stmt = select(ClubPost).where(ClubPost.club_id == club_id, ClubPost.parent_id.is_(None))
    if hidden:
        stmt = stmt.where(ClubPost.user_id.not_in(hidden))
    if before:
        stmt = stmt.where(ClubPost.id < before)
    rows = list(db.scalars(stmt.order_by(ClubPost.id.desc()).limit(20)))
    # replies to this page of posts, oldest first, without blocked people
    rstmt = select(ClubPost).where(ClubPost.parent_id.in_([p.id for p in rows]))
    if hidden:
        rstmt = rstmt.where(ClubPost.user_id.not_in(hidden))
    reply_rows = list(db.scalars(rstmt.order_by(ClubPost.id))) if rows else []
    reactions = _reactions(db, [p.id for p in rows] + [r.id for r in reply_rows], user.id)
    by_parent: dict[int, list[dict]] = {}
    for r in reply_rows:
        by_parent.setdefault(r.parent_id, []).append(post_out(db, r, user, reactions))
    return {"items": [post_out(db, p, user, reactions, by_parent.get(p.id)) for p in rows], "has_more": len(rows) == 20}


@router.post("/clubs/{club_id}/posts", status_code=201)
def create_post(club_id: int, data: PostIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not _member(db, club_id, user.id):
        raise _403("Join the club to post.")
    limiter.check(f"post:{user.id}", 10, 600)
    parent = None
    if data.parent_id:
        parent = db.get(ClubPost, data.parent_id)
        if not parent or parent.club_id != club_id or parent.parent_id is not None or parent.user_id in blocked_ids(db, user.id):
            raise _404("Post not found.")
    if data.shared_answer_id:
        a = db.get(Answer, data.shared_answer_id)
        if not a or a.session.user_id != user.id:
            raise _404("Answer not found.")
    p = ClubPost(club_id=club_id, user_id=user.id, body=data.body.strip(), shared_answer_id=data.shared_answer_id,
                 parent_id=parent.id if parent else None)
    db.add(p)
    if parent and parent.user_id != user.id:
        club = db.get(Club, club_id)
        notify_once(db, parent.user_id, "club_reply", "post_id", parent.id, actor_id=user.id,
                    data={"name": display_name(user), "club": club.name if club else "", "post_id": parent.id},
                    link=f"/app/clubs/{club_id}")
    db.commit()
    return post_out(db, p, user)


@router.put("/posts/{post_id}/reaction")
def react(post_id: int, data: ReactionIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Like, dislike or clear. Members only; you cannot react to your own post."""
    p = db.get(ClubPost, post_id)
    if not p or not _member(db, p.club_id, user.id) or p.user_id in blocked_ids(db, user.id):
        raise _404("Post not found.")
    if p.user_id == user.id:
        raise _403("You can't react to your own post.")
    limiter.check(f"react:{user.id}", 120, 600)
    r = db.scalar(select(PostReaction).where(PostReaction.post_id == post_id, PostReaction.user_id == user.id))
    if data.value == 0:
        if r:
            db.delete(r)
    elif r:
        r.value = data.value
    else:
        db.add(PostReaction(post_id=post_id, user_id=user.id, value=data.value))
    try:
        db.commit()
    except IntegrityError:  # a double click raced us; the first one won
        db.rollback()
    return _reactions(db, [post_id], user.id)[post_id]


@router.delete("/posts/{post_id}", status_code=204)
def delete_post(post_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = db.get(ClubPost, post_id)
    if not p or p.user_id != user.id:
        raise _404()
    db.delete(p)  # replies and reactions go with it (ON DELETE CASCADE)
    db.commit()


# ============================================================================ rooms (speaking sessions)

class RoomIn(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    club_id: int | None = None
    question_id: int | None = None
    scheduled_at: datetime | None = None
    invite_user_ids: list[int] = Field(default_factory=list, max_length=10)


def _room_member(db: Session, room_id: int, user_id: int) -> RoomMember | None:
    return db.scalar(select(RoomMember).where(RoomMember.room_id == room_id, RoomMember.user_id == user_id))


def room_summary(db: Session, r: SpeakingRoom, user: User) -> dict:
    count = db.scalar(select(func.count()).select_from(RoomMember).where(RoomMember.room_id == r.id)) or 0
    host = db.get(User, r.host_id)
    return {"id": r.id, "title": r.title, "club_id": r.club_id, "status": r.status, "scheduled_at": r.scheduled_at,
            "created_at": r.created_at, "member_count": count, "is_member": _room_member(db, r.id, user.id) is not None,
            "host": public_user(db, host, with_band=False) if host else None, "is_host": r.host_id == user.id,
            "online": len(hub.online(r.id))}


def _can_view_room(db: Session, r: SpeakingRoom, user: User) -> bool:
    return bool(_room_member(db, r.id, user.id) or (r.club_id and _member(db, r.club_id, user.id)))


@router.get("/rooms")
def list_rooms(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    mine = select(RoomMember.room_id).where(RoomMember.user_id == user.id)
    clubs = select(ClubMember.club_id).where(ClubMember.user_id == user.id)
    rows = db.scalars(select(SpeakingRoom).where(
        or_(SpeakingRoom.id.in_(mine), (SpeakingRoom.club_id.in_(clubs)) & (SpeakingRoom.status == "open")))
        .order_by(SpeakingRoom.status, SpeakingRoom.created_at.desc()).limit(50))
    return [room_summary(db, r, user) for r in rows]


@router.post("/rooms", status_code=201)
def create_room(data: RoomIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    limiter.check(f"room-create:{user.id}", 10, 3600)
    if data.club_id and not _member(db, data.club_id, user.id):
        raise _403("Join the club first.")
    if data.question_id and not db.get(Question, data.question_id):
        raise _404("Question not found.")
    partners = partner_ids(db, user.id)
    invites = set(data.invite_user_ids) - {user.id}
    if not invites <= partners:
        raise _403("You can only invite your speaking partners.")
    if not data.club_id and not invites:
        raise HTTPException(422, detail={"code": "room_needs_people", "message": "Choose a club or invite a partner.",
                                         "fields": {"invite_user_ids": "room_needs_people"}})
    r = SpeakingRoom(host_id=user.id, club_id=data.club_id, title=data.title.strip(), question_id=data.question_id,
                     scheduled_at=data.scheduled_at)
    db.add(r)
    db.flush()
    for uid in {user.id} | invites:
        db.add(RoomMember(room_id=r.id, user_id=uid))
    for uid in invites:
        notify(db, uid, "room_invite", actor_id=user.id, data={"name": display_name(user), "title": r.title, "room_id": r.id},
               link=f"/app/sessions/{r.id}")
    db.add(RoomMessage(room_id=r.id, user_id=None, kind="system", body="room_created"))
    db.commit()
    return room_summary(db, r, user)


@router.get("/rooms/{room_id}")
def get_room(room_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = db.get(SpeakingRoom, room_id)
    if not r or not _can_view_room(db, r, user):
        raise _404("Session not found.")
    hidden = blocked_ids(db, user.id)
    members = db.scalars(select(User).join(RoomMember, RoomMember.user_id == User.id).where(RoomMember.room_id == r.id))
    data = room_summary(db, r, user)
    data["members"] = [public_user(db, u) for u in members if u.id not in hidden]
    data["question"] = QuestionOut.model_validate(r.question).model_dump() if r.question else None
    data["online_ids"] = hub.online(r.id)
    return data


def _broadcast(room_id: int, payload: dict, **kw) -> None:
    # Room routes are plain `def` so their DB waits run in the threadpool, not on the event loop;
    # the socket send hops back onto the loop.
    from_thread.run(partial(hub.broadcast, room_id, payload, **kw))


@router.post("/rooms/{room_id}/join", status_code=204)
def join_room(room_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = db.get(SpeakingRoom, room_id)
    if not r or not _can_view_room(db, r, user):
        raise _404("Session not found.")
    if r.status != "open":
        raise HTTPException(400, detail={"code": "room_closed", "message": "This session has ended."})
    if not _room_member(db, r.id, user.id):
        db.add(RoomMember(room_id=r.id, user_id=user.id))
        msg = RoomMessage(room_id=r.id, user_id=user.id, kind="system", body="joined")
        db.add(msg)
        db.commit()
        _broadcast(r.id, {"type": "message", "message": message_out(db, msg, user)})


@router.post("/rooms/{room_id}/leave", status_code=204)
def leave_room(room_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    m = _room_member(db, room_id, user.id)
    if m:
        db.delete(m)
        db.commit()


@router.post("/rooms/{room_id}/close", status_code=204)
def close_room(room_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = db.get(SpeakingRoom, room_id)
    if not r or r.host_id != user.id:
        raise _403()
    r.status = "closed"
    msg = RoomMessage(room_id=r.id, user_id=user.id, kind="system", body="closed")
    db.add(msg)
    db.commit()
    _broadcast(r.id, {"type": "message", "message": message_out(db, msg, user)})
    _broadcast(r.id, {"type": "closed"})


def message_out(db: Session, m: RoomMessage, viewer: User) -> dict:
    author = db.get(User, m.user_id) if m.user_id else None
    return {"id": m.id, "room_id": m.room_id, "kind": m.kind, "body": m.body,
            "author": public_user(db, author, with_band=False) if author else None,
            "mine": m.user_id == viewer.id,
            "audio_url": f"/api/media/voice/{m.id}" if m.kind == "voice" else None,
            "duration": m.duration, "created_at": m.created_at}


def _require_room_member(db: Session, room_id: int, user: User) -> SpeakingRoom:
    r = db.get(SpeakingRoom, room_id)
    if not r or not _room_member(db, room_id, user.id):
        raise _403("Join the session first.")
    return r


@router.get("/rooms/{room_id}/messages")
def list_messages(room_id: int, after: int | None = None, user: User = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    _require_room_member(db, room_id, user)
    hidden = blocked_ids(db, user.id)
    stmt = select(RoomMessage).where(RoomMessage.room_id == room_id)
    if after:
        stmt = stmt.where(RoomMessage.id > after)
    rows = list(db.scalars(stmt.order_by(RoomMessage.id.desc()).limit(200)))[::-1]
    return [message_out(db, m, user) for m in rows if m.user_id not in hidden]


class MessageIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


def _publish(db: Session, room: SpeakingRoom, msg: RoomMessage, user: User) -> dict:
    out = message_out(db, msg, user)
    away = set(db.scalars(select(RoomMember.user_id).where(RoomMember.room_id == room.id)))         - set(hub.online(room.id)) - {user.id} - blocked_ids(db, user.id)
    for uid in away:
        notify_once(db, uid, "room_message", "room_id", room.id, actor_id=user.id,
                    data={"room_id": room.id, "title": room.title, "name": display_name(user)},
                    link=f"/app/sessions/{room.id}")
    if away:
        db.commit()
    # Recipients compare author.id with their own id; people blocked with the sender don't receive it.
    _broadcast(room.id, {"type": "message", "message": {**out, "mine": False}},
                        skip_user_ids=blocked_ids(db, user.id))
    return out


@router.post("/rooms/{room_id}/messages", status_code=201)
def send_message(room_id: int, data: MessageIn, user: User = Depends(get_current_user),
                       db: Session = Depends(get_db)):
    r = _require_room_member(db, room_id, user)
    if r.status != "open":
        raise HTTPException(400, detail={"code": "room_closed", "message": "This session has ended."})
    limiter.check(f"msg:{user.id}", 30, 60)
    msg = RoomMessage(room_id=r.id, user_id=user.id, kind="text", body=data.body.strip())
    db.add(msg)
    db.commit()
    return _publish(db, r, msg, user)


VOICE_TYPES = {"audio/webm": ".webm", "audio/ogg": ".ogg", "audio/mp4": ".m4a", "audio/mpeg": ".mp3", "audio/wav": ".wav"}


@router.post("/rooms/{room_id}/voice", status_code=201)
def send_voice(room_id: int, duration: float = Form(0), audio: UploadFile = File(...),
                     user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = _require_room_member(db, room_id, user)
    if r.status != "open":
        raise HTTPException(400, detail={"code": "room_closed", "message": "This session has ended."})
    limiter.check(f"voice:{user.id}", 10, 60)
    limiter.check(f"voice-day:{user.id}", 60, 86400)  # one learner can't push everyone else's recordings out
    s = get_settings()
    mime = (audio.content_type or "").split(";")[0].lower()
    if mime not in VOICE_TYPES:
        raise HTTPException(415, detail={"code": "bad_audio", "message": "Unsupported audio format."})
    data = audio.file.read(s.max_voice_note_bytes + 1)
    if len(data) > s.max_voice_note_bytes:
        raise HTTPException(413, detail={"code": "audio_too_large", "message": "Voice notes can be up to about 2 minutes."})
    name = uuid.uuid4().hex + VOICE_TYPES[mime]
    save_voice_file(name, data)
    msg = RoomMessage(room_id=r.id, user_id=user.id, kind="voice", audio_file=name, audio_mime=mime, audio_data=data,
                      duration=max(0.0, min(float(duration), 600.0)))
    db.add(msg)
    db.flush()
    drop_old_recordings(db)
    db.commit()
    return _publish(db, r, msg, user)


@router.get("/media/voice/{message_id}")
def voice_file(message_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    m = db.get(RoomMessage, message_id)
    if not m or m.kind != "voice" or not _room_member(db, m.room_id, user.id):
        raise _404()
    path = get_settings().upload_dir / "voice" / m.audio_file
    if not path.is_file():
        if not m.audio_data:
            raise _404()
        save_voice_file(m.audio_file, m.audio_data)  # the disk was emptied by a restart
    return FileResponse(path, media_type=m.audio_mime, headers={"Cache-Control": "private, max-age=3600"})


@router.websocket("/ws/rooms/{room_id}")
async def room_socket(ws: WebSocket, room_id: int, db: Session = Depends(get_db)):
    origin = ws.headers.get("origin")
    if origin and origin.split("://", 1)[-1] != ws.headers.get("host") and origin not in get_settings().cors_origins:
        await ws.close(code=4403)  # another site's page can't listen in with the learner's cookie
        return
    def check() -> tuple[int | None, bool]:
        try:
            user = session_user(db, ws.cookies.get(get_settings().cookie_name))
            uid = user.id if user else None
            return uid, bool(uid and db.get(SpeakingRoom, room_id) and _room_member(db, room_id, uid))
        finally:
            db.close()  # don't hold a DB connection for the life of the socket

    # in the threadpool: waiting for a pooled connection on the event loop would stall every request
    user_id, ok = await run_in_threadpool(check)
    if not ok:
        await ws.close(code=4403)
        return
    await ws.accept()
    await hub.join(room_id, ws, user_id)
    try:
        while True:
            await ws.receive_text()  # clients only listen; messages are sent over REST
    except WebSocketDisconnect:
        pass
    finally:
        await hub.leave(room_id, ws)


# ============================================================================ partners

class PartnerRequestIn(BaseModel):
    to_user_id: int
    message: str = Field(default="", max_length=300)


def _shares_club(db: Session, a: int, b: int) -> bool:
    mine = select(ClubMember.club_id).where(ClubMember.user_id == a)
    return bool(db.scalar(select(ClubMember.id).where(ClubMember.user_id == b, ClubMember.club_id.in_(mine)).limit(1)))


def _open_request(db: Session, a: int, b: int) -> PartnerRequest | None:
    return db.scalar(select(PartnerRequest).where(
        PartnerRequest.status.in_(["pending", "accepted"]),
        or_((PartnerRequest.from_id == a) & (PartnerRequest.to_id == b),
            (PartnerRequest.from_id == b) & (PartnerRequest.to_id == a))))


@router.get("/partners/suggestions")
def suggestions(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not user.discoverable:
        return {"needs_opt_in": True, "items": []}
    mine = estimate(db, user.id)
    exclude = blocked_ids(db, user.id) | {user.id}
    pending = db.execute(select(PartnerRequest.from_id, PartnerRequest.to_id).where(
        PartnerRequest.status.in_(["pending", "accepted"]),
        or_(PartnerRequest.from_id == user.id, PartnerRequest.to_id == user.id))).all()
    exclude |= {x for pair in pending for x in pair}
    people = [u for u in db.scalars(select(User).where(User.discoverable.is_(True)).limit(500)) if u.id not in exclude]
    scored = []
    for u in people:
        theirs = estimate(db, u.id)
        gap = abs((theirs if theirs is not None else u.target_band - 1) - (mine if mine is not None else user.target_band - 1))
        gap += abs(u.target_band - user.target_band) * 0.5
        scored.append((gap, u))
    scored.sort(key=lambda x: x[0])
    return {"needs_opt_in": False, "items": [
        {**public_user(db, u), "shared_club": _shares_club(db, user.id, u.id)} for _, u in scored[:12]]}


@router.get("/partners")
def partners(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    hidden = blocked_ids(db, user.id)
    reqs = db.scalars(select(PartnerRequest).where(
        or_(PartnerRequest.from_id == user.id, PartnerRequest.to_id == user.id),
        PartnerRequest.status.in_(["pending", "accepted"])).order_by(PartnerRequest.created_at.desc()))
    out = {"partners": [], "incoming": [], "sent": []}
    for r in reqs:
        other_id = r.to_id if r.from_id == user.id else r.from_id
        if other_id in hidden:
            continue
        other = db.get(User, other_id)
        item = {"request_id": r.id, "user": public_user(db, other), "message": r.message, "created_at": r.created_at}
        if r.status == "accepted":
            out["partners"].append(item)
        elif r.to_id == user.id:
            out["incoming"].append(item)
        else:
            out["sent"].append(item)
    return out


@router.post("/partners/requests", status_code=201)
def send_request(data: PartnerRequestIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    limiter.check(f"partner-req:{user.id}", 20, 86400)
    target = db.get(User, data.to_user_id)
    if not target or target.id == user.id or target.id in blocked_ids(db, user.id):
        raise _404("Learner not found.")
    if not target.discoverable and not _shares_club(db, user.id, target.id):
        raise _404("Learner not found.")
    if _open_request(db, user.id, target.id):
        raise HTTPException(409, detail={"code": "request_exists", "message": "You already have a request or partnership with this learner."})
    r = PartnerRequest(from_id=user.id, to_id=target.id, message=data.message.strip())
    db.add(r)
    notify(db, target.id, "partner_request", actor_id=user.id, data={"name": display_name(user), "message": r.message},
           link="/app/clubs?tab=partners")
    db.commit()
    return {"request_id": r.id}


def _respond(db: Session, user: User, request_id: int, action: str) -> None:
    r = db.get(PartnerRequest, request_id)
    if not r or r.status != "pending":
        raise _404("Request not found.")
    if action in ("accept", "decline") and r.to_id != user.id:
        raise _404("Request not found.")
    if action == "withdraw" and r.from_id != user.id:
        raise _404("Request not found.")
    r.status = {"accept": "accepted", "decline": "declined", "withdraw": "withdrawn"}[action]
    r.responded_at = datetime.now(timezone.utc)
    if action == "accept":
        notify(db, r.from_id, "partner_accepted", actor_id=user.id, data={"name": display_name(user)}, link="/app/clubs?tab=partners")
    db.commit()


@router.post("/partners/requests/{request_id}/{action}", status_code=204)
def respond(request_id: int, action: Literal["accept", "decline", "withdraw"], user: User = Depends(get_current_user),
            db: Session = Depends(get_db)):
    _respond(db, user, request_id, action)


@router.delete("/partners/{other_id}", status_code=204)
def end_partnership(other_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = _open_request(db, user.id, other_id)
    if r and r.status == "accepted":
        r.status = "ended"
        db.commit()


# ============================================================================ safety

class BlockIn(BaseModel):
    user_id: int


@router.post("/blocks", status_code=204)
def block(data: BlockIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if data.user_id == user.id or not db.get(User, data.user_id):
        raise _404()
    db.add(Block(blocker_id=user.id, blocked_id=data.user_id))
    r = _open_request(db, user.id, data.user_id)
    if r:
        r.status = "ended" if r.status == "accepted" else "declined"
    forget_actor(db, user.id, data.user_id)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()


@router.delete("/blocks/{other_id}", status_code=204)
def unblock(other_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = db.scalar(select(Block).where(Block.blocker_id == user.id, Block.blocked_id == other_id))
    if b:
        db.delete(b)
        db.commit()


@router.get("/blocks")
def list_blocks(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    users = db.scalars(select(User).join(Block, Block.blocked_id == User.id).where(Block.blocker_id == user.id))
    return [public_user(db, u, with_band=False) for u in users]


class ReportIn(BaseModel):
    target_type: Literal["user", "post", "message", "club"]
    target_id: int
    reason: str = Field(min_length=3, max_length=500)


@router.post("/reports", status_code=204)
def report(data: ReportIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    limiter.check(f"report:{user.id}", 10, 3600)
    db.add(Report(reporter_id=user.id, target_type=data.target_type, target_id=data.target_id, reason=data.reason.strip()))
    db.commit()


# helper for the "share an answer" picker
@router.get("/community/my-answers")
def my_recent_answers(user: User = Depends(get_current_user), db: Session = Depends(get_db),
                      limit: int = Query(10, ge=1, le=30)):
    rows = db.scalars(select(Answer).join(PracticeSession).where(PracticeSession.user_id == user.id)
                      .order_by(Answer.created_at.desc()).limit(limit))
    return [{"id": a.id, "question": a.question.text, "part": a.question.part, "band": a.overall_band,
             "created_at": a.created_at} for a in rows]
