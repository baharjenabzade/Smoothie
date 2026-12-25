"""What to review before the exam: the learner's own misspellings, weak question types and grammar mistakes, one list for
the dashboard and for the reminders sent as the exam date gets close. No AI call: every mistake is already stored."""
from datetime import datetime, timezone
from difflib import SequenceMatcher

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import GrammarIssue, Notification, SimAttempt, User
from app.services import insights
from app.services.notifications import notify

STEPS = (1, 3, 7, 14)  # days before the exam a reminder is sent
KIND = "exam_reminder"


def days_left(user: User) -> int | None:
    return (user.exam_date - datetime.now(timezone.utc).date()).days if user.exam_date else None


def is_misspelling(given: str, accepted: list[str]) -> bool:
    """A near miss of a right answer (acommodation, librarys), not a different word (possible / impossible) or number."""
    if len(given) < 4 or any(c.isdigit() for c in given):
        return False
    return any(a[:1] == given[:1] and not any(c.isdigit() for c in a) and SequenceMatcher(None, given, a).ratio() >= 0.8
               for a in accepted)


def _misspellings(db: Session, user: User) -> dict[str, list[dict]]:
    """Per skill, the words typed almost right in Reading and Listening gaps, newest first."""
    from app.api.routes.simulator import _norm, grade, key
    from app.seed.simulator import BY_SLUG
    out: dict[str, dict[str, dict]] = {"listening": {}, "reading": {}}
    for at in db.scalars(select(SimAttempt).where(SimAttempt.user_id == user.id).order_by(SimAttempt.created_at.desc()).limit(30)):
        test = BY_SLUG.get(at.test_slug)
        if not test or test["skill"] not in out:
            continue
        keys, texts = key(test), insights._question_texts(test)
        for it in grade(test, at.answers or {})[1]:
            n = str(it["n"])
            if not it["correct"] and texts.get(n, ("",))[0] == "gap" and is_misspelling(_norm(it["given"]), keys[n]["accepted"]):
                out[test["skill"]].setdefault(it["answer"].lower(), {"given": it["given"], "answer": it["answer"]})
    return {skill: list(words.values()) for skill, words in out.items()}


def review_items(db: Session, user: User) -> list[dict]:
    items: list[dict] = []
    spelling, types = _misspellings(db, user), insights.sim_patterns(db, user)
    for skill in ("listening", "reading"):
        if spelling[skill]:
            items.append({"kind": "spelling", "skill": skill, "words": spelling[skill][:6]})
        weak = next((x for x in types if x["skill"] == skill and x["accuracy"] < 0.7), None)  # weakest first
        if weak:
            items.append({"kind": "question_type", "skill": skill, "type": weak["type"], "correct": weak["correct"], "total": weak["total"]})
    for skill in ("writing", "speaking"):
        issues = list(db.scalars(select(GrammarIssue).where(GrammarIssue.user_id == user.id, GrammarIssue.source == skill)
                                 .order_by(GrammarIssue.created_at.desc()).limit(60)))
        if issues:
            cats = [i.category for i in issues]
            top = max(dict.fromkeys(cats), key=cats.count)
            ex = next(i for i in issues if i.category == top)
            items.append({"kind": "grammar", "skill": skill, "category": top, "count": cats.count(top),
                          "example": {"original": ex.original[:200], "correction": ex.correction[:200]}})
    return items


def for_dashboard(db: Session, user: User) -> dict | None:
    days = days_left(user)
    return {"days_left": days, "items": review_items(db, user)} if days is not None and 0 <= days <= STEPS[-1] else None


def remind(db: Session, user: User) -> None:
    """Called while the app is open: one reminder for each step. A learner who sets a near date gets only the current
    step. Changing the exam date clears the old reminders (see account.py), so a new date starts again."""
    days = days_left(user)
    if days is None or not 0 <= days <= STEPS[-1]:
        return
    step = next(s for s in STEPS if days <= s)
    sent = lambda: any((d or {}).get("step") == step for d in db.scalars(  # noqa: E731
        select(Notification.data).where(Notification.user_id == user.id, Notification.kind == KIND)))
    if sent():
        return
    db.execute(select(User.id).where(User.id == user.id).with_for_update())  # two open tabs: only one sends it
    if not sent():
        notify(db, user.id, KIND, link="/app", data={"exam_date": user.exam_date.isoformat(), "step": step, "items": review_items(db, user)})
    db.commit()
