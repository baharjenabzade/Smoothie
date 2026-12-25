"""Progress, weakness and recommendation calculations. Everything is derived from stored records."""
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session, contains_eager, lazyload

from app.models import (Answer, GrammarIssue, MockTest, PracticeSession, SimAttempt, Story, UsageEvent, User, VocabularyItem,
                        WritingAnswer)
from app.services.bands import floor_half, mean_or_none, round_half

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
            "sources": dict(Counter(i.source for i in items)),
            "examples": [{"original": i.original, "correction": i.correction,
                          "explanation": i.explanation, "answer_id": i.answer_id, "source": i.source,
                          "writing_answer_id": i.writing_answer_id, "created_at": i.created_at}
                         for i in list({" ".join(x.original.lower().split()): x for x in reversed(items)}.values())[::-1][:2]],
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
        parent = db.get(Answer, i.answer_id) if i.answer_id else db.get(WritingAnswer, i.writing_answer_id)
        for c in (((parent.feedback if parent else None) or {}).get("corrections") or []):
            if norm(i.original) and norm(i.original) in norm(c.get("original")):
                original, correction = c.get("original", ""), c.get("corrected", "")
                break
        key = norm(original)
        if len(key.split()) < 3 or not correction.strip() or key in seen or key == norm(correction):
            continue
        seen.add(key)
        out.append({"id": i.id, "category": i.category, "original": original, "correction": correction,
                    "explanation": i.explanation, "source": i.source})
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


def _writing_band(items: list[WritingAnswer]) -> float | None:
    """Writing as IELTS weighs it: Task 2 counts twice as much as Task 1. Uses the last three answers of each task."""
    t1 = [w.overall_band for w in items if w.task == 1][-3:]
    t2 = [w.overall_band for w in items if w.task == 2][-3:]
    if t1 and t2:
        return floor_half((sum(t1) / len(t1) + 2 * sum(t2) / len(t2)) / 3)
    rest = t1 or t2
    return floor_half(sum(rest) / len(rest)) if rest else None


def skill_overview(db: Session, user: User, answers: list[Answer], speaking_now: float | None) -> dict:
    """A band per skill (rounded down, so it is a safe estimate) plus the overall band: the mean of the four skills
    rounded to the nearest half, quarters going up, as IELTS does (7.25 -> 7.5, 7.75 -> 8).
    With fewer than four skills the overall is an estimate from the skills there are, and says how many."""
    writing = list(db.scalars(select(WritingAnswer).where(WritingAnswer.user_id == user.id)
                              .order_by(WritingAnswer.created_at.asc())))
    sims = list(db.scalars(select(SimAttempt).where(SimAttempt.user_id == user.id).order_by(SimAttempt.created_at.asc())))
    skills: dict[str, dict] = {
        "speaking": {"band": speaking_now, "count": len(answers),
                     "history": [a.overall_band for a in answers[-8:]],
                     "last": answers[-1].created_at if answers else None},
        "writing": {"band": _writing_band(writing), "count": len(writing),
                    "history": [w.overall_band for w in writing[-8:]],
                    "last": writing[-1].created_at if writing else None},
    }
    for skill in ("reading", "listening"):
        mine = [s for s in sims if s.skill == skill]
        last3 = [s.band for s in mine[-3:]]
        skills[skill] = {"band": floor_half(sum(last3) / len(last3)) if last3 else None, "count": len(mine),
                         "history": [s.band for s in mine[-8:]], "last": mine[-1].created_at if mine else None}
    have = [v["band"] for v in skills.values() if v["band"] is not None]
    return {"overall": {"band": round_half(sum(have) / len(have)) if have else None, "from": len(have)}, "skills": skills}


def recent_work(db: Session, user: User, limit: int = 6) -> list[dict]:
    """The latest Speaking sessions, Writing answers and simulator tests, newest first."""
    from app.seed.simulator import BY_SLUG
    from app.seed.writing import BY_ID
    out = [{"kind": "speaking", "id": s["id"], "title": s["title"], "band": s["average_band"], "part": s["part"],
            "count": s["answer_count"], "created_at": s["created_at"]}
           for s in (session_summary(x) for x in db.scalars(
               select(PracticeSession).where(PracticeSession.user_id == user.id)
               .order_by(PracticeSession.created_at.desc()).limit(limit)))]
    out += [{"kind": "writing", "id": w.id, "title": BY_ID.get(w.prompt_id, {}).get("prompt", w.prompt_id), "task": w.task,
             "band": w.overall_band, "mode": w.mode, "created_at": w.created_at}
            for w in db.scalars(select(WritingAnswer).where(WritingAnswer.user_id == user.id)
                                .order_by(WritingAnswer.created_at.desc()).limit(limit))]
    out += [{"kind": s.skill, "id": s.id, "title": BY_SLUG.get(s.test_slug, {}).get("title", s.test_slug), "band": s.band,
             "score": s.score, "total": s.total, "mode": s.mode, "slug": s.test_slug, "created_at": s.created_at}
            for s in db.scalars(select(SimAttempt).where(SimAttempt.user_id == user.id)
                                .order_by(SimAttempt.created_at.desc()).limit(limit))]
    out.sort(key=lambda r: r["created_at"], reverse=True)
    return out[:limit]



def dashboard(db: Session, user: User) -> dict:
    from app.services.exam_review import for_dashboard
    answers = _user_answers(db, user)
    today = datetime.now(timezone.utc).date()
    dates = {_as_date(a.created_at) for a in answers}
    week_ago = today - timedelta(days=6)

    last5 = [a.overall_band for a in answers[-5:]]
    prev5 = [a.overall_band for a in answers[-10:-5]]
    current = floor_half(sum(last5) / len(last5)) if last5 else None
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
        "exam_review": for_dashboard(db, user),
        "today": today_plan(db, user, answers, patterns, vocab_count),
        **skill_overview(db, user, answers, current),
        "recent_work": recent_work(db, user),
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


QUESTION_TYPES = ("tfng", "ynng", "choice", "gap", "match")


def _question_texts(test: dict) -> dict[str, tuple[str, str]]:
    """Question number -> (question type, the question as printed). Gap questions show their line with a blank."""
    import re
    out: dict[str, tuple[str, str]] = {}
    for part in test.get("parts", []):
        for g in part["groups"]:
            if g["type"] == "gap":
                for n in g["answers"]:
                    line = next((ln for ln in g.get("lines", []) if f"[[{n}]]" in ln), "")
                    out[n] = ("gap", re.sub(r"\[\[\d+\]\]", "____", line).strip())
            else:
                for q in g["questions"]:
                    out[str(q["n"])] = (g["type"], q.get("text", ""))
    return out


def sim_patterns(db: Session, user: User) -> list[dict]:
    """Reading and Listening accuracy by question type across every simulator attempt, weakest first, with the
    most recent wrong answers as examples. Graded again from the stored answers, so no extra storage is needed."""
    from app.api.routes.simulator import grade
    from app.seed.simulator import BY_SLUG
    stats: dict[tuple[str, str], dict] = {}
    attempts = db.scalars(select(SimAttempt).where(SimAttempt.user_id == user.id).order_by(SimAttempt.created_at.desc()).limit(30))
    for at in attempts:
        test = BY_SLUG.get(at.test_slug)
        if not test or test["skill"] not in ("reading", "listening"):
            continue
        texts = _question_texts(test)
        _, items = grade(test, at.answers or {})
        for it in items:
            qtype, text = texts.get(str(it["n"]), ("other", ""))
            s = stats.setdefault((test["skill"], qtype), {"skill": test["skill"], "type": qtype, "correct": 0, "total": 0, "examples": []})
            s["total"] += 1
            s["correct"] += it["correct"]
            if not it["correct"] and len(s["examples"]) < 3:
                s["examples"].append({"n": it["n"], "question": text, "given": it["given"], "answer": it["answer"],
                                      "explain": it["explain"], "test": test["title"], "created_at": at.created_at})
    out = [{**s, "accuracy": round(s["correct"] / s["total"], 2)} for s in stats.values() if s["total"] >= 3]
    return sorted(out, key=lambda s: (s["accuracy"], -s["total"]))


def writing_criteria(db: Session, user: User) -> dict | None:
    """Average Writing band per criterion over the last ten marked tasks."""
    rows = list(db.scalars(select(WritingAnswer).where(WritingAnswer.user_id == user.id)
                           .order_by(WritingAnswer.created_at.desc()).limit(10)))
    if not rows:
        return None
    keys = ("task_response", "coherence_cohesion", "lexical_resource", "grammar")
    return {k: round_half(sum((r.bands or {}).get(k, r.overall_band) for r in rows) / len(rows)) for k in keys} | {"count": len(rows)}


def coach_data(db: Session, user: User) -> dict:
    """Everything the AI coach is allowed to see: the learner's own aggregated mistakes and results, nothing else."""
    answers = _user_answers(db, user, limit=None)[-30:]
    patterns = grammar_patterns(db, user, recent=120)
    return {
        "target_band": user.target_band,
        "exam_days_left": (user.exam_date - date.today()).days if user.exam_date else None,
        "recurring_mistakes": [{"category": p["category"], "count": p["count"], "from": p["sources"],
                                "examples": [{"original": e["original"], "correction": e["correction"], "source": e["source"]}
                                             for e in p["examples"]]} for p in patterns[:6]],
        "speaking_criteria_recent": ({c: round_half(sum(getattr(a, c) for a in answers[-10:]) / len(answers[-10:])) for c in CRITERIA}
                                     if answers else None),
        "speaking_answers": len(answers),
        "writing_criteria_recent": writing_criteria(db, user),
        "reading_listening_by_question_type": [{"skill": s["skill"], "type": s["type"], "correct": s["correct"], "total": s["total"]}
                                              for s in sim_patterns(db, user)],
    }


def coach_ready(data: dict) -> bool:
    """Enough history for advice that isn't guesswork: some recurring mistakes, or a test and a marked task."""
    mistakes = sum(m["count"] for m in data["recurring_mistakes"])
    return mistakes >= 5 or (bool(data["reading_listening_by_question_type"]) and data["writing_criteria_recent"] is not None)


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
        "writing_criteria": writing_criteria(db, user),
        "question_types": sim_patterns(db, user),
    }
