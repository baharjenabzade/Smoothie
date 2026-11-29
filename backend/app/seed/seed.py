"""Idempotent seeding of topics and the shared question bank.

Run: python -m app.seed.seed
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Club, ContentItem, Question, Topic
from app.seed.content import PART1, PART2, PART3, TOPICS
from app.seed.library import CLUBS, CONTENT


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

    def add(part: int, text: str, slugs: list[str], cue: list[str] | None = None):
        nonlocal added
        if (part, text) in existing:
            return
        db.add(Question(part=part, text=text, cue_points=cue or [], topics=[topics[s] for s in slugs]))
        added += 1

    for text, slugs in PART1:
        add(1, text, slugs)
    for text, cue, slugs in PART2:
        add(2, text, slugs, cue)
    for text, slugs in PART3:
        add(3, text, slugs)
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
    db.commit()
    return {"topics": len(topics), "questions_added": added, "content": len(CONTENT), "clubs": len(CLUBS)}


if __name__ == "__main__":
    from app.db import SessionLocal

    with SessionLocal() as db:
        print(seed(db))
