"""Progress, weakness and recommendation calculations. Everything is derived from stored records."""
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session, contains_eager, lazyload

from app.models import Answer, GrammarIssue, MockTest, PracticeSession, Story, UsageEvent, User, VocabularyItem
from app.services.bands import mean_or_none, round_half

CRITERIA = ("fluency_coherence", "lexical_resource", "grammar")


def _user_answers(db: Session, user: User, limit: int | None = None) -> list[Answer]:
    q = (select(Answer).join(PracticeSession).where(PracticeSession.user_id == user.id)
         .options(contains_eager(Answer.session), lazyload(Answer.question))
         .order_by(Answer.created_at.asc()))
    answers = list(db.scalars(q))
    return answers[-limit:] if limit else answers


def _as_date(dt: datetime) -> date:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).date()


def streak_days(answer_dates: set[date], today: date) -> int:
    """Consecutive days with at least one answer, ending today or yesterday."""
    day = today if today in answer_dates else today - timedelta(days=1)
    n = 0
    while day in answer_dates:
        n += 1
        day -= timedelta(days=1)
    return n


def session_summary(s: PracticeSession) -> dict:
    bands = [a.overall_band for a in s.answers]
    avg = mean_or_none(bands)
    return {"id": s.id, "part": s.part, "title": s.title, "created_at": s.created_at,
            "answer_count": len(bands), "average_band": round_half(avg) if avg is not None else None}


def grammar_patterns(db: Session, user: User, recent: int = 60) -> list[dict]:
    issues = list(db.scalars(
        select(GrammarIssue).where(GrammarIssue.user_id == user.id)
        .order_by(GrammarIssue.created_at.desc()).limit(recent)
    ))
    by_cat: dict[str, list[GrammarIssue]] = defaultdict(list)
    for i in issues:
        by_cat[i.category].append(i)
    out = []
    for cat, items in sorted(by_cat.items(), key=lambda kv: -len(kv[1])):
        out.append({
            "category": cat,
            "count": len(items),
            "examples": [{"original": i.original, "correction": i.correction,
                          "explanation": i.explanation, "answer_id": i.answer_id,
                          "created_at": i.created_at} for i in items[:2]],
        })
    return out


def drill_items(db: Session, user: User, category: str | None, limit: int = 8) -> list[dict]:
    """A short "fix this" drill made from the learner's own past mistakes: each item is a sentence they said,
    the corrected version and why. One category when given (their recurring pattern), otherwise the most recent.
    Duplicates of the same sentence are dropped. No AI call: the corrections already exist."""
    stmt = select(GrammarIssue).where(GrammarIssue.user_id == user.id)
    if category:
        stmt = stmt.where(GrammarIssue.category == category)
    rows = db.scalars(stmt.order_by(GrammarIssue.created_at.desc()).limit(80))
    norm = lambda t: " ".join((t or "").lower().split())  # noqa: E731
    seen, out = set(), []
    for i in rows:
        original, correction = i.original, i.correction
        # grammar issues are often a single word ("go" -> "went"); drill the whole sentence it came from when the
        # answer's corrections have it, and skip fragments too short to practise
        for c in ((db.get(Answer, i.answer_id).feedback or {}).get("corrections") or []):
            if norm(i.original) and norm(i.original) in norm(c.get("original")):
                original, correction = c.get("original", ""), c.get("corrected", "")
                break
        key = norm(original)
        if len(key.split()) < 3 or not correction.strip() or key in seen or key == norm(correction):
            continue
        seen.add(key)
        out.append({"id": i.id, "category": i.category, "original": original, "correction": correction,
                    "explanation": i.explanation})
        if len(out) >= limit:
            break
    return out


def recommendations(db: Session, user: User, answers: list[Answer], patterns: list[dict]) -> list[dict]:
    """Ordered, structured recommendations. The frontend turns `kind` into localised text."""
    if not answers:
        return [{"kind": "first_answer"}]

    recs: list[dict] = []
    if patterns and patterns[0]["count"] >= 2:
        recs.append({"kind": "grammar", "category": patterns[0]["category"], "count": patterns[0]["count"]})

    part_bands: dict[int, list[float]] = defaultdict(list)
    for a in answers[-30:]:
        part_bands[a.session.part].append(a.overall_band)
    missing = [p for p in (1, 2, 3) if p not in part_bands]
    if missing:
        recs.append({"kind": "part_untried", "part": missing[0]})
    elif len(part_bands) == 3:
        avgs = {p: sum(v) / len(v) for p, v in part_bands.items()}
        weakest = min(avgs, key=avgs.get)
        if max(avgs.values()) - avgs[weakest] >= 0.5:
            recs.append({"kind": "part_weak", "part": weakest, "band": round_half(avgs[weakest])})

    recent = answers[-10:]
    crit = {c: sum(getattr(a, c) for a in recent) / len(recent) for c in CRITERIA}
    weakest_c = min(crit, key=crit.get)
    recs.append({"kind": "criterion", "criterion": weakest_c, "band": round_half(crit[weakest_c])})

    vocab_count = db.scalar(select(func.count()).select_from(VocabularyItem)
                            .where(VocabularyItem.user_id == user.id)) or 0
    if vocab_count >= 5:
        recs.append({"kind": "vocab_review", "count": vocab_count})

    story_count = db.scalar(select(func.count()).select_from(Story).where(Story.user_id == user.id)) or 0
    if story_count:
        recs.append({"kind": "story_reuse", "count": story_count})
    elif any(a.session.part == 2 for a in answers):
        recs.append({"kind": "story_create"})
    return recs[:5]


def dashboard(db: Session, user: User) -> dict:
    answers = _user_answers(db, user)
    today = datetime.now(timezone.utc).date()
    dates = {_as_date(a.created_at) for a in answers}
    week_ago = today - timedelta(days=6)

    last5 = [a.overall_band for a in answers[-5:]]
    prev5 = [a.overall_band for a in answers[-10:-5]]
    current = round_half(sum(last5) / len(last5)) if last5 else None
    previous = round_half(sum(prev5) / len(prev5)) if len(prev5) >= 3 else None

    parts: dict[int, list[float]] = defaultdict(list)
    for a in answers[-30:]:
        parts[a.session.part].append(a.overall_band)

    recent10 = answers[-10:]
    criteria = ({c: round_half(sum(getattr(a, c) for a in recent10) / len(recent10)) for c in CRITERIA}
                if recent10 else None)

    sessions = list(db.scalars(
        select(PracticeSession).where(PracticeSession.user_id == user.id)
        .order_by(PracticeSession.created_at.desc()).limit(5)
    ))
    session_count = db.scalar(select(func.count()).select_from(PracticeSession)
                              .where(PracticeSession.user_id == user.id)) or 0
    vocab_count = db.scalar(select(func.count()).select_from(VocabularyItem)
                            .where(VocabularyItem.user_id == user.id)) or 0
    all_avg = mean_or_none([a.overall_band for a in answers])
    patterns = grammar_patterns(db, user)

    return {
        "estimate": {"current": current, "previous": previous, "target": user.target_band,
                     "based_on": len(last5)},
        "parts": {str(p): {"band": round_half(sum(v) / len(v)), "count": len(v)} for p, v in parts.items()},
        "criteria": criteria,
        "stats": {
            "answers": len(answers),
            "sessions": session_count,
            "average_band": round_half(all_avg) if all_avg is not None else None,
            "vocabulary": vocab_count,
            "this_week": sum(1 for a in answers if _as_date(a.created_at) >= week_ago),
            "streak_days": streak_days(dates, today),
        },
        "series": [{"answer_id": a.id, "session_id": a.session_id, "date": a.created_at,
                    "band": a.overall_band, "part": a.session.part} for a in answers[-200:]],
        "recent_sessions": [session_summary(s) for s in sessions],
        "recommendations": recommendations(db, user, answers, patterns),
        "exam_date": user.exam_date,
        "today": today_plan(db, user, answers, patterns, vocab_count),
    }


def today_plan(db: Session, user: User, answers: list[Answer], patterns: list[dict], vocab_count: int) -> dict:
    """About 15 minutes of work for today, shaped by the exam date: one question in the weakest part, one drill on the
    most frequent mistake, a few flashcards, and mock tests more often as the exam gets close. Each step knows
    whether it was already done today, so the card fills in as the learner works."""
    from app.services.mock import allowance

    now = datetime.now(timezone.utc)
    today = now.date()
    start = datetime.combine(today, datetime.min.time(), tzinfo=timezone.utc)
    days_left = (user.exam_date - today).days if user.exam_date else None
    items: list[dict] = []

    mocks = list(db.scalars(select(MockTest.finished_at).where(
        MockTest.user_id == user.id, MockTest.status == "done").order_by(MockTest.finished_at.desc()).limit(1)))
    last_mock = mocks[0].replace(tzinfo=timezone.utc) if mocks and mocks[0].tzinfo is None else (mocks[0] if mocks else None)
    mock_today = bool(last_mock and last_mock >= start)
    gap = (now - last_mock).days if last_mock else None
    close = days_left is not None and 0 <= days_left <= 14
    want_mock = (close and (gap is None or gap >= 3)) or (len(answers) >= 5 and (gap is None or gap >= 7))
    if mock_today or (want_mock and (allowance(db, user)["remaining"] != 0)):
        items.append({"kind": "mock", "minutes": 14, "done": mock_today})

    parts: dict[int, list[float]] = defaultdict(list)
    for a in answers[-30:]:
        parts[a.session.part].append(a.overall_band)
    if len(parts) == 3:
        weakest = min(parts, key=lambda p: sum(parts[p]) / len(parts[p]))
    else:  # practise the parts that have no answers yet first
        weakest = next(p for p in (1, 2, 3) if p not in parts)
    answered_today = any(_as_date(a.created_at) == today for a in answers)
    items.append({"kind": "practice", "part": weakest, "minutes": 5 if weakest == 2 else 4, "done": answered_today})

    if patterns:
        drilled = (db.scalar(select(func.count()).select_from(UsageEvent).where(
            UsageEvent.user_id == user.id, UsageEvent.kind == "drill_done", UsageEvent.created_at >= start)) or 0) > 0
        items.append({"kind": "drill", "category": patterns[0]["category"], "minutes": 3, "done": drilled})

    # shadowing: repeat the model answer of the latest answer, sentence by sentence
    latest = next((a for a in reversed(answers) if (a.feedback or {}).get("model_answer")), None)
    if latest is not None:
        shadowed = (db.scalar(select(func.count()).select_from(UsageEvent).where(
            UsageEvent.user_id == user.id, UsageEvent.kind == "shadow_done", UsageEvent.created_at >= start)) or 0) > 0
        items.append({"kind": "shadow", "answer_id": latest.id, "minutes": 3, "done": shadowed})

    if vocab_count >= 4:
        reviewed = (db.scalar(select(func.count()).select_from(VocabularyItem).where(
            VocabularyItem.user_id == user.id, VocabularyItem.last_reviewed >= start)) or 0) > 0
        items.append({"kind": "vocab", "minutes": 3, "done": reviewed})

    phase = ("exam_day" if days_left == 0 else "final" if close else "build" if days_left is not None and days_left <= 60
             else "steady")
    return {"days_left": days_left, "phase": phase, "items": items,
            "minutes": sum(i["minutes"] for i in items), "done": sum(1 for i in items if i["done"])}


def insights(db: Session, user: User) -> dict:
    answers = _user_answers(db, user)
    patterns = grammar_patterns(db, user)
    by_part: dict[int, list[Answer]] = defaultdict(list)
    for a in answers:
        by_part[a.session.part].append(a)
    crit_all = {c: round_half(sum(getattr(a, c) for a in answers) / len(answers)) for c in CRITERIA} if answers else None
    recent10 = answers[-10:]
    crit_recent = {c: round_half(sum(getattr(a, c) for a in recent10) / len(recent10)) for c in CRITERIA} if recent10 else None
    topics = Counter(a.session.title for a in answers)
    # measured speaking numbers from recorded answers, oldest first, so pace and fillers can be watched over time
    speaking = []
    for a in answers:
        m = a.metrics or {}
        if a.input_mode != "voice" or not m.get("duration_seconds"):
            continue
        mins = m["duration_seconds"] / 60
        speaking.append({"answer_id": a.id, "created_at": a.created_at, "wpm": m.get("wpm"),
                         "fillers_per_min": round(m.get("fillers", 0) / mins, 1) if mins >= 0.25 else None,
                         "long_pauses": m.get("long_pauses")})
    return {
        "speaking": speaking[-12:],
        "answers": len(answers),
        "patterns": patterns,
        "criteria_all": crit_all,
        "criteria_recent": crit_recent,
        "parts": {str(p): {"band": round_half(sum(x.overall_band for x in v) / len(v)), "count": len(v)}
                  for p, v in by_part.items()},
        "top_topics": [{"title": t, "count": n} for t, n in topics.most_common(5)],
        "recommendations": recommendations(db, user, answers, patterns),
    }
