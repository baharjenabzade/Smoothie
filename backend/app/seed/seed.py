"""Idempotent seeding of topics and the shared question bank.

Run: python -m app.seed.seed
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

import json
from pathlib import Path

from app.models import Club, ContentItem, KnowledgeDoc, Question, Topic
from app.seed.content import PART1, PART2, PART3, TOPICS
from app.seed.library import CLUBS, CONTENT


EXAM_SOURCE = "IELTS exam 2026"


def seed(db: Session) -> dict[str, int]:
    topics = {t.slug: t for t in db.scalars(select(Topic))}
    for slug, (en, fa, cluster) in TOPICS.items():
        if slug in topics:
            t = topics[slug]
            t.name_en, t.name_fa, t.cluster = en, fa, cluster
        else:
            t = Topic(slug=slug, name_en=en, name_fa=fa, cluster=cluster)
            db.add(t)
            topics[slug] = t
    db.flush()

    existing = {(q.part, q.text) for q in db.scalars(select(Question))}
    added = 0

    def add(part: int, text: str, slugs: list[str], cue: list[str] | None = None, source: str = "Smoothie"):
        nonlocal added
        if (part, text) in existing:
            return
        existing.add((part, text))
        db.add(Question(part=part, text=text, cue_points=cue or [], source=source, topics=[topics[s] for s in slugs]))
        added += 1

    for text, slugs in PART1:
        add(1, text, slugs)
    for text, cue, slugs in PART2:
        add(2, text, slugs, cue)
    for text, slugs in PART3:
        add(3, text, slugs)
    # questions reported from recent exams (2026), transcribed from the owner's screenshots
    for q in json.loads((Path(__file__).parent / "exam_bank.json").read_text(encoding="utf8")):
        add(q["part"], q["text"], q["topics"], q["cue_points"] or None, source=EXAM_SOURCE)
    db.flush()

    # graded content (upsert by slug)
    cue_by_text = {q.text: q.id for q in db.scalars(select(Question).where(Question.part == 2))}
    existing_content = {c.slug: c for c in db.scalars(select(ContentItem))}
    for item in CONTENT:
        c = existing_content.get(item["slug"]) or ContentItem(slug=item["slug"])
        c.kind, c.level, c.title, c.summary = item["kind"], item["level"], item["title"], item["summary"]
        c.body, c.expressions, c.minutes = item["body"], item["expressions"], item["minutes"]
        c.source = item.get("source", "original")
        c.external_url, c.attribution = item.get("external_url", ""), item.get("attribution", "")
        c.cue_question_id = cue_by_text.get(item["cue"]) if item.get("cue") else None
        c.topics = [topics[s] for s in item["topics"]]
        db.add(c)

    existing_clubs = {c.slug for c in db.scalars(select(Club))}
    for club in CLUBS:
        if club["slug"] not in existing_clubs:
            db.add(Club(is_official=True, **club))
    samples = seed_samples(db)
    db.commit()
    return {"topics": len(topics), "questions_added": added, "content": len(CONTENT), "clubs": len(CLUBS),
            "samples": samples}


SAMPLES_SOURCE = "Smoothie sample answers"


def seed_samples(db: Session) -> int:
    """Part 2 sample answers for the reference library (RAG). Upserted by title; several cue cards can share one story."""
    from app.services import knowledge

    items = json.loads((Path(__file__).parent / "speaking_samples.json").read_text(encoding="utf8"))
    existing = {d.title: d for d in db.scalars(select(KnowledgeDoc).where(KnowledgeDoc.source == SAMPLES_SOURCE))}
    for it in items:
        title = it["cues"][0][:200]
        parts = []
        if len(it["cues"]) > 1:
            parts.append("The same story answers these cue cards:\n" + "\n".join(f"- {c}" for c in it["cues"]))
        if it["answer"]:
            parts.append(it["answer"])
        if it["vocabulary"]:
            parts.append("Useful vocabulary:\n" + "\n".join(f"- {v}" for v in it["vocabulary"]))
        text = "\n\n".join(parts)
        d = existing.get(title)
        if d and d.text == text:
            continue
        d = d or KnowledgeDoc(title=title, source=SAMPLES_SOURCE, kind="sample_answer", part=2)
        d.text = text
        db.add(d)
        db.flush()
        knowledge.rechunk(db, d)
    return len(items)


if __name__ == "__main__":
    from app.db import SessionLocal

    with SessionLocal() as db:
        print(seed(db))
