"""Error alerts and visitor numbers, kept in our own database: no outside service, no cookies.

A problem is saved once and counted; the admins (ADMIN_EMAILS) get one email per problem per day.
Exception messages are never saved or sent: database errors, for one, quote the learner's data in them.
"""
import hashlib
import hmac
import html
import logging
import re
import traceback
from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import delete, distinct, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.ratelimit import limiter
from app.db import SessionLocal
from app.models import ErrorEvent, PageView, User, utcnow
from app.services import mailer

log = logging.getLogger("smoothie.monitor")

TEHRAN = timezone(timedelta(hours=3, minutes=30))
KEEP_DAYS = 90
DAY = 86400
BOTS = re.compile(r"bot|crawl|spider|slurp|preview|headless|lighthouse|curl|python|monitor", re.I)
_pruned: date | None = None


def today() -> date:
    return datetime.now(TEHRAN).date()


def page_kind(path: str) -> str:
    """/app/stories/12 -> /app/stories, /exam/cambridge-9-1-reading -> /exam: never an id, never what is after "?"."""
    parts = [p for p in path.split("?")[0].split("#")[0].split("/") if p]
    parts = parts[:2] if parts[:1] == ["app"] else parts[:1]
    return "/" + "/".join(parts) if all(re.fullmatch(r"[a-z-]{1,25}", p) for p in parts) else "other"


# ---------------------------------------------------------------- visits

def record_visit(db: Session, path: str, referrer: str, ip: str, agent: str) -> None:
    global _pruned
    if not agent or BOTS.search(agent):
        return
    day = today()
    if _pruned != day:
        db.execute(delete(PageView).where(PageView.day < day - timedelta(days=KEEP_DAYS)))
        db.execute(delete(ErrorEvent).where(ErrorEvent.last_seen < utcnow() - timedelta(days=KEEP_DAYS)))
        _pruned = day
    visitor = hmac.new(get_settings().jwt_secret.encode(), f"{day}|{ip}|{agent}".encode(), hashlib.sha256).hexdigest()[:16]
    ref = referrer.lower() if re.fullmatch(r"[A-Za-z0-9.-]{1,100}", referrer) else ""
    db.add(PageView(day=day, path=page_kind(path), visitor=visitor, referrer=ref))
    db.commit()


def stats(db: Session) -> dict:
    day = today()
    since = day - timedelta(days=29)
    per_day = {d: (people, views) for d, people, views in db.execute(
        select(PageView.day, func.count(distinct(PageView.visitor)), func.count())
        .where(PageView.day >= since).group_by(PageView.day))}

    def total(days: int) -> dict:
        rows = [per_day.get(day - timedelta(days=i), (0, 0)) for i in range(days)]
        start = datetime.combine(day - timedelta(days=days - 1), datetime.min.time(), tzinfo=TEHRAN)
        return {"visitors": sum(r[0] for r in rows), "views": sum(r[1] for r in rows),
                "signups": db.scalar(select(func.count()).select_from(User)
                                     .where(User.created_at >= start.astimezone(timezone.utc))) or 0}

    def top(col, *where) -> list[dict]:
        n = func.count()
        return [{"name": k, "count": c} for k, c in db.execute(
            select(col, n).where(PageView.day >= since, *where).group_by(col).order_by(n.desc(), col).limit(10))]

    return {
        "today": total(1), "week": total(7), "month": total(30),
        "days": [{"day": d.isoformat(), "visitors": per_day.get(d, (0, 0))[0], "views": per_day.get(d, (0, 0))[1]}
                 for d in (day - timedelta(days=i) for i in range(14))],
        "pages": top(PageView.path), "referrers": top(PageView.referrer, PageView.referrer != ""),
        "errors": [{"id": e.id, "source": e.source, "title": e.title, "path": e.path, "detail": e.detail,
                    "count": e.count, "first_seen": e.first_seen, "last_seen": e.last_seen}
                   for e in db.scalars(select(ErrorEvent).where(ErrorEvent.fixed.is_(False))
                                       .order_by(ErrorEvent.last_seen.desc()).limit(50))],
        "alerts_on": mailer.configured() and bool(_admins()),
    }


# ---------------------------------------------------------------- errors

def _admins() -> list[str]:
    return [e.strip().lower() for e in get_settings().admin_emails.split(",") if e.strip()]


def _allowed(key: str, limit: int) -> bool:
    try:
        limiter.check(key, limit, DAY)
        return True
    except HTTPException:
        return False


def _save(fingerprint: str, source: str, title: str, path: str, detail: str) -> None:
    again = update(ErrorEvent).where(ErrorEvent.fingerprint == fingerprint).values(
        count=ErrorEvent.count + 1, last_seen=utcnow(), path=path, detail=detail, fixed=False)
    with SessionLocal() as db:
        if not db.execute(again).rowcount:
            db.add(ErrorEvent(fingerprint=fingerprint, source=source, title=title, path=path, detail=detail))
            try:
                db.flush()
            except IntegrityError:  # the same new problem in two requests at once
                db.rollback()
                db.execute(again)
        db.commit()


def report(source: str, title: str, path: str = "", detail: str = "", key: str = "") -> None:
    """Never raises: a failure here must not hide the problem being reported."""
    try:
        title, path, detail = title[:300], path[:120], detail[:6000]
        fingerprint = hashlib.sha256(f"{source}|{key or title}".encode()).hexdigest()[:32]
        try:
            _save(fingerprint, source, title, path, detail)
        except Exception:  # the database itself may be what broke: still send the email
            log.exception("Could not save an error report")
        # anyone can post a browser error, so those get a small daily allowance of their own and their text stays out
        if _allowed(f"alert:{fingerprint}", 1) and _allowed(f"alerts:{source}", 3 if source == "browser" else 15):
            _email(source, title, path)
    except Exception:
        log.exception("Could not report an error")


def _email(source: str, title: str, path: str) -> None:
    link = get_settings().public_base_url.rstrip("/") + "/app/studio?tab=stats"
    what = f"{title}\n{path}" if source == "server" else f"A page broke in someone's browser: {page_kind(path)}"
    text = (f"یک خطای تازه در اسموتی ثبت شد.\nSmoothie has a new error.\n\n{what}\n\nجزئیات در استودیو / Details in the Studio:\n{link}\n\n"
            "برای هر خطا حداکثر روزی یک ایمیل می‌آید. / At most one email a day for each error.")
    page = "<div dir='auto'>" + "<br>".join(html.escape(line) for line in text.split("\n")) + "</div>"
    for to in _admins():
        mailer.send(to, "Smoothie: new error / خطای تازه در سایت", text, page)


def report_exception(exc: BaseException, where: str) -> None:
    frames = traceback.extract_tb(exc.__traceback__)
    ours = [f for f in frames if "site-packages" not in f.filename and "/app/" in f.filename.replace("\\", "/")]
    last = (ours or frames)[-1] if frames else None
    at = f"{last.filename.replace(chr(92), '/').split('/app/')[-1]}:{last.lineno} {last.name}" if last else "?"
    report("server", f"{type(exc).__name__} in {at}", where, "".join(traceback.format_list(frames[-25:])))
