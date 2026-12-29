"""Database models. Questions are shared content; everything else is owned by a user."""
from datetime import date, datetime, timezone

from sqlalchemy import (
    Boolean, JSON,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


# --- association tables (questions are referenced, never duplicated) -------

question_topics = Table(
    "question_topics",
    Base.metadata,
    Column("question_id", ForeignKey("questions.id", ondelete="CASCADE"), primary_key=True),
    Column("topic_id", ForeignKey("topics.id", ondelete="CASCADE"), primary_key=True),
)

group_topics = Table(
    "group_topics",
    Base.metadata,
    Column("group_id", ForeignKey("topic_groups.id", ondelete="CASCADE"), primary_key=True),
    Column("topic_id", ForeignKey("topics.id", ondelete="CASCADE"), primary_key=True),
)

group_questions = Table(
    "group_questions",
    Base.metadata,
    Column("group_id", ForeignKey("topic_groups.id", ondelete="CASCADE"), primary_key=True),
    Column("question_id", ForeignKey("questions.id", ondelete="CASCADE"), primary_key=True),
)

story_topics = Table(
    "story_topics",
    Base.metadata,
    Column("story_id", ForeignKey("stories.id", ondelete="CASCADE"), primary_key=True),
    Column("topic_id", ForeignKey("topics.id", ondelete="CASCADE"), primary_key=True),
)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    session_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")  # bump to revoke all sessions
    # Google sign-in: the account's stable Google id ("sub"); email_verified once Google or a reset link proved the inbox
    google_sub: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    email_verified: Mapped[bool] = mapped_column(default=False, server_default="0")
    has_password: Mapped[bool] = mapped_column(default=True, server_default="1")  # False for Google-only accounts
    target_band: Mapped[float] = mapped_column(Float, default=7.0)
    exam_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    # plan
    plan: Mapped[str] = mapped_column(String(20), default="free", server_default="free")
    ai_credits: Mapped[int] = mapped_column(Integer, default=0, server_default="0")  # bought with points; one per AI use past the daily free limit
    premium_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # referrals
    referral_code: Mapped[str | None] = mapped_column(String(16), unique=True, nullable=True)
    referred_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    # community profile (partner discovery is opt-in)
    bio: Mapped[str] = mapped_column(String(300), default="", server_default="")
    avatar: Mapped[str] = mapped_column(String(8), default="", server_default="")  # built-in avatar key ("a0".."a11"), "" = initials
    discoverable: Mapped[bool] = mapped_column(default=False, server_default="0")
    show_band: Mapped[bool] = mapped_column(default=False, server_default="0")
    is_admin: Mapped[bool] = mapped_column(default=False, server_default="0")

    # first-visit questionnaire and placement test
    exam_type: Mapped[str | None] = mapped_column(String(10), nullable=True)  # academic | general
    weak_skill: Mapped[str | None] = mapped_column(String(12), nullable=True)
    heard_from: Mapped[str | None] = mapped_column(String(20), nullable=True)
    heard_other: Mapped[str] = mapped_column(String(80), default="", server_default="")
    onboarded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    level_cefr: Mapped[str | None] = mapped_column(String(2), nullable=True)
    level_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Topic(Base):
    __tablename__ = "topics"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(60), unique=True)
    name_en: Mapped[str] = mapped_column(String(120))
    name_fa: Mapped[str] = mapped_column(String(120))
    cluster: Mapped[str] = mapped_column(String(40), index=True)

    questions: Mapped[list["Question"]] = relationship(
        secondary=question_topics, back_populates="topics"
    )


class Question(Base):
    __tablename__ = "questions"

    id: Mapped[int] = mapped_column(primary_key=True)
    part: Mapped[int] = mapped_column(Integer, index=True)
    text: Mapped[str] = mapped_column(Text)
    cue_points: Mapped[list[str]] = mapped_column(JSON, default=list)  # Part 2 only
    source: Mapped[str] = mapped_column(String(120), default="Smoothie", server_default="Smoothie")
    is_active: Mapped[bool] = mapped_column(default=True, server_default="1", index=True)

    topics: Mapped[list[Topic]] = relationship(
        secondary=question_topics, back_populates="questions", lazy="selectin"
    )


class TopicGroup(Base):
    __tablename__ = "topic_groups"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    topics: Mapped[list[Topic]] = relationship(secondary=group_topics, lazy="selectin")
    questions: Mapped[list[Question]] = relationship(secondary=group_questions, lazy="selectin")


class PracticeSession(Base):
    __tablename__ = "practice_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    part: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(200))
    group_id: Mapped[int | None] = mapped_column(
        ForeignKey("topic_groups.id", ondelete="SET NULL"), nullable=True
    )
    story_id: Mapped[int | None] = mapped_column(
        ForeignKey("stories.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    answers: Mapped[list["Answer"]] = relationship(
        back_populates="session", cascade="all, delete-orphan", lazy="selectin",
        order_by="Answer.created_at",
    )


class Answer(Base):
    __tablename__ = "answers"

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(
        ForeignKey("practice_sessions.id", ondelete="CASCADE"), index=True
    )
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id"), index=True)
    text: Mapped[str] = mapped_column(Text)
    input_mode: Mapped[str] = mapped_column(String(20), default="text")

    overall_band: Mapped[float] = mapped_column(Float)
    fluency_coherence: Mapped[float] = mapped_column(Float)
    lexical_resource: Mapped[float] = mapped_column(Float)
    grammar: Mapped[float] = mapped_column(Float)
    pronunciation: Mapped[float | None] = mapped_column(Float, nullable=True)  # voice answers only
    feedback: Mapped[dict] = mapped_column(JSON)
    # learner's own highlights on the model answer: [{start, end, kind}] as character offsets
    highlights: Mapped[list] = mapped_column(JSON, default=list, server_default="[]")
    # "answer again": the earlier answer to the same question this one improves on
    retry_of_id: Mapped[int | None] = mapped_column(
        ForeignKey("answers.id", ondelete="SET NULL"), nullable=True, index=True)
    helpful: Mapped[bool | None] = mapped_column(Boolean, nullable=True)  # the learner's answer to "Was this feedback helpful?"
    # measured speaking numbers for voice answers: duration, words per minute, pauses, fillers
    metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    # evaluation metadata
    provider: Mapped[str] = mapped_column(String(40))
    model: Mapped[str] = mapped_column(String(80))
    prompt_version: Mapped[str] = mapped_column(String(20))
    target_band: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    session: Mapped[PracticeSession] = relationship(back_populates="answers")
    question: Mapped[Question] = relationship(lazy="selectin")


class GrammarIssue(Base):
    __tablename__ = "grammar_issues"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # a mistake comes from a Speaking answer or a Writing answer; exactly one of the two ids is set
    answer_id: Mapped[int | None] = mapped_column(ForeignKey("answers.id", ondelete="CASCADE"), index=True, nullable=True)
    writing_answer_id: Mapped[int | None] = mapped_column(ForeignKey("writing_answers.id", ondelete="CASCADE"), index=True, nullable=True)
    source: Mapped[str] = mapped_column(String(10), default="speaking", server_default="speaking")
    category: Mapped[str] = mapped_column(String(40), index=True)
    original: Mapped[str] = mapped_column(Text)
    correction: Mapped[str] = mapped_column(Text)
    explanation: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class VocabularyItem(Base):
    __tablename__ = "vocabulary_items"
    __table_args__ = (UniqueConstraint("user_id", "term_key", name="uq_vocab_user_term"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    term: Mapped[str] = mapped_column(String(200))
    term_key: Mapped[str] = mapped_column(String(200))  # lowercased, for duplicate checks
    type: Mapped[str] = mapped_column(String(30))
    topic: Mapped[str] = mapped_column(String(120), default="")
    meaning: Mapped[str] = mapped_column(Text, default="")
    example: Mapped[str] = mapped_column(Text, default="")
    usage_note: Mapped[str] = mapped_column(Text, default="")
    synonyms: Mapped[list[str]] = mapped_column(JSON, default=list)
    common_mistakes: Mapped[str] = mapped_column(Text, default="")
    source: Mapped[str] = mapped_column(String(30))  # answer | suggestion | topic | manual
    level: Mapped[str] = mapped_column(String(2), default="", server_default="")  # CEFR estimate, "" until known
    mastery: Mapped[int] = mapped_column(Integer, default=0, server_default="0")  # 0-5, from flashcards/quizzes
    last_reviewed: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class Review(Base):
    """A learner's own rating of Smoothie (one per user). Shown publicly unless an admin hides it."""
    __tablename__ = "reviews"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True)
    rating: Mapped[int] = mapped_column(Integer)
    text: Mapped[str] = mapped_column(Text)
    context: Mapped[str] = mapped_column(String(60), default="", server_default="")  # e.g. "Preparing for Academic, May"
    hidden: Mapped[bool] = mapped_column(default=False, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped[User] = relationship(lazy="selectin")


class Payment(Base):
    """One purchase attempt (Premium, or a mock test with a teacher) through a payment gateway. Only marked paid after the gateway's server-side
    verification succeeds for the exact amount; the browser's return to the site proves nothing on its own."""
    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    provider: Mapped[str] = mapped_column(String(20))                 # zarinpal (stripe later) | manual (paid to the teacher directly)
    interval: Mapped[str] = mapped_column(String(10))                 # months bought: 1 | 3 | 6 | 9 | 12 (older rows: monthly | yearly), or mock
    amount: Mapped[int] = mapped_column(Integer)                      # what is charged, in the currency below
    currency: Mapped[str] = mapped_column(String(8))                  # IRT (Toman)
    discount_code_id: Mapped[int | None] = mapped_column(ForeignKey("discount_codes.id", ondelete="SET NULL"), nullable=True)
    # the mock test time it pays for; paid without one = a mock test the learner can still book
    slot_id: Mapped[int | None] = mapped_column(ForeignKey("mock_slots.id", ondelete="SET NULL"), index=True, nullable=True)
    authority: Mapped[str] = mapped_column(String(64), unique=True, index=True)  # the gateway's id for this payment
    status: Mapped[str] = mapped_column(String(12), default="pending")  # pending | paid | failed | cancelled
    ref_id: Mapped[str] = mapped_column(String(64), default="", server_default="")  # bank reference after success
    card_pan: Mapped[str] = mapped_column(String(32), default="", server_default="")  # masked, e.g. 6037-99**-****-1234
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class MockSlot(Base):
    """A time a teacher opened for a live speaking mock test, and its booking. See app/services/mock.py."""
    __tablename__ = "mock_slots"

    id: Mapped[int] = mapped_column(primary_key=True)
    teacher_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=True)  # the learner
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    minutes: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(10), default="open")  # open | held (waiting for payment) | booked | done
    held_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    link: Mapped[str] = mapped_column(String(500), default="", server_default="")
    # the teacher's evaluation
    bands: Mapped[dict | None] = mapped_column(JSON, nullable=True)  # overall and the four criteria
    file_name: Mapped[str] = mapped_column(String(160), default="", server_default="")
    file_mime: Mapped[str] = mapped_column(String(100), default="", server_default="")
    file_data: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True, deferred=True)
    evaluated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    doc_id: Mapped[int | None] = mapped_column(ForeignKey("knowledge_docs.id", ondelete="SET NULL"), nullable=True)  # notes for the AI
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MockTest(Base):
    """A report of an AI-marked mock test, from before mock tests moved to a teacher (MockSlot). Read only."""
    __tablename__ = "mock_tests"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String(20), default="in_progress")  # in_progress | done
    # [{question_id, part, text, cue_points}] in the order they are asked
    questions: Mapped[list] = mapped_column(JSON, default=list)
    overall_band: Mapped[float | None] = mapped_column(Float, nullable=True)
    bands: Mapped[dict | None] = mapped_column(JSON, nullable=True)      # per criterion
    feedback: Mapped[dict | None] = mapped_column(JSON, nullable=True)   # report, transcripts, part comments
    metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)    # measured numbers per answer and in total
    provider: Mapped[str] = mapped_column(String(40), default="", server_default="")
    model: Mapped[str] = mapped_column(String(80), default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)


class FlashcardDeck(Base):
    """A learner-built set of their own vocabulary items, studied as flip cards or a quiz."""
    __tablename__ = "flashcard_decks"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    item_ids: Mapped[list[int]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_studied: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Story(Base):
    __tablename__ = "stories"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    topics: Mapped[list[Topic]] = relationship(secondary=story_topics, lazy="selectin")


# ============================================================================
# Usage, dictionary, graded content
# ============================================================================

class UsageEvent(Base):
    """Counts AI actions that aren't stored elsewhere (for free-plan daily quotas)."""
    __tablename__ = "usage_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(30), index=True)  # story_adapt | vocab_generate | dictionary_ai | dictionary_lookup
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class DictionaryEntry(Base):
    """Shared cache of dictionary lookups (not personal data)."""
    __tablename__ = "dictionary_entries"

    id: Mapped[int] = mapped_column(primary_key=True)
    word: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    found: Mapped[bool] = mapped_column(default=True)
    data: Mapped[dict] = mapped_column(JSON, default=dict)        # normalised free-dictionary result
    enrichment: Mapped[dict | None] = mapped_column(JSON, nullable=True)  # AI estimates (level, collocations)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


content_topics = Table(
    "content_topics",
    Base.metadata,
    Column("content_id", ForeignKey("content_items.id", ondelete="CASCADE"), primary_key=True),
    Column("topic_id", ForeignKey("topics.id", ondelete="CASCADE"), primary_key=True),
)


class ContentItem(Base):
    __tablename__ = "content_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True)
    kind: Mapped[str] = mapped_column(String(20), index=True)   # story | audiobook | podcast | reader
    level: Mapped[str] = mapped_column(String(2), index=True)   # A1..C2
    title: Mapped[str] = mapped_column(String(200))
    summary: Mapped[str] = mapped_column(Text)
    body: Mapped[list] = mapped_column(JSON, default=list)       # chapters/sections of paragraphs or speaker lines
    expressions: Mapped[list] = mapped_column(JSON, default=list)  # [{phrase, meaning}]
    minutes: Mapped[int] = mapped_column(Integer, default=3)
    source: Mapped[str] = mapped_column(String(20), default="original")  # original | external
    external_url: Mapped[str] = mapped_column(String(400), default="")
    attribution: Mapped[str] = mapped_column(String(200), default="")
    cue_question_id: Mapped[int | None] = mapped_column(ForeignKey("questions.id", ondelete="SET NULL"), nullable=True)

    topics: Mapped[list[Topic]] = relationship(secondary=content_topics, lazy="selectin")


class ContentProgress(Base):
    __tablename__ = "content_progress"
    __table_args__ = (UniqueConstraint("user_id", "content_id", name="uq_progress_user_content"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    content_id: Mapped[int] = mapped_column(ForeignKey("content_items.id", ondelete="CASCADE"))
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


# ============================================================================
# Missions, points, discount codes
# ============================================================================

class PointsEvent(Base):
    """Append-only ledger. `ref` is unique per user so the same reward can't be claimed twice."""
    __tablename__ = "points_events"
    __table_args__ = (UniqueConstraint("user_id", "ref", name="uq_points_user_ref"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20))  # mission | referral | redeem
    ref: Mapped[str] = mapped_column(String(120))  # e.g. mission:daily_answer:2026-11-29
    points: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class DiscountCode(Base):
    __tablename__ = "discount_codes"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    code: Mapped[str] = mapped_column(String(24), unique=True)
    percent: Mapped[int] = mapped_column(Integer)
    points_cost: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


# ============================================================================
# Community: clubs, speaking sessions, partners, safety
# ============================================================================

class Club(Base):
    __tablename__ = "clubs"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text)
    focus: Mapped[str] = mapped_column(String(40), default="general")  # topic cluster key or general
    band_min: Mapped[float] = mapped_column(Float, default=4.0)
    band_max: Mapped[float] = mapped_column(Float, default=9.0)
    is_official: Mapped[bool] = mapped_column(default=False)
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ClubMember(Base):
    __tablename__ = "club_members"
    __table_args__ = (UniqueConstraint("club_id", "user_id", name="uq_club_member"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    club_id: Mapped[int] = mapped_column(ForeignKey("clubs.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(20), default="member")  # owner | member
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ClubPost(Base):
    __tablename__ = "club_posts"

    id: Mapped[int] = mapped_column(primary_key=True)
    club_id: Mapped[int] = mapped_column(ForeignKey("clubs.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    body: Mapped[str] = mapped_column(Text)
    shared_answer_id: Mapped[int | None] = mapped_column(ForeignKey("answers.id", ondelete="SET NULL"), nullable=True)
    # a reply points at the top-level post it answers (one level of replies, no deeper threads)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("club_posts.id", ondelete="CASCADE"), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class PostReaction(Base):
    """One like (+1) or dislike (-1) per member per post."""
    __tablename__ = "post_reactions"
    __table_args__ = (UniqueConstraint("post_id", "user_id", name="uq_post_reaction"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    post_id: Mapped[int] = mapped_column(ForeignKey("club_posts.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    value: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SpeakingRoom(Base):
    """A practice session that partners or club members join together."""
    __tablename__ = "speaking_rooms"

    id: Mapped[int] = mapped_column(primary_key=True)
    host_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    club_id: Mapped[int | None] = mapped_column(ForeignKey("clubs.id", ondelete="CASCADE"), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(160))
    question_id: Mapped[int | None] = mapped_column(ForeignKey("questions.id", ondelete="SET NULL"), nullable=True)
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="open")  # open | closed
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    question: Mapped[Question | None] = relationship(lazy="selectin")


class RoomMember(Base):
    __tablename__ = "room_members"
    __table_args__ = (UniqueConstraint("room_id", "user_id", name="uq_room_member"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey("speaking_rooms.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class RoomMessage(Base):
    __tablename__ = "room_messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey("speaking_rooms.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    kind: Mapped[str] = mapped_column(String(10), default="text")  # text | voice | system
    body: Mapped[str] = mapped_column(Text, default="")
    audio_file: Mapped[str] = mapped_column(String(120), default="")
    audio_mime: Mapped[str] = mapped_column(String(60), default="")
    # The recording itself: a free host empties its disk on every restart. Loaded only when the file is missing.
    audio_data: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True, deferred=True)
    duration: Mapped[float] = mapped_column(Float, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class PartnerRequest(Base):
    __tablename__ = "partner_requests"

    id: Mapped[int] = mapped_column(primary_key=True)
    from_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    to_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    message: Mapped[str] = mapped_column(String(300), default="")
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending | accepted | declined | withdrawn
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Block(Base):
    __tablename__ = "blocks"
    __table_args__ = (UniqueConstraint("blocker_id", "blocked_id", name="uq_block"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    blocker_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    blocked_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Report(Base):
    __tablename__ = "reports"

    id: Mapped[int] = mapped_column(primary_key=True)
    reporter_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    target_type: Mapped[str] = mapped_column(String(20))  # user | post | message | club
    target_id: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(500))
    status: Mapped[str] = mapped_column(String(20), default="open")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)



# ============================================================================
# Content studio: hand-curated dictionary and reference library (RAG)
# ============================================================================

class CuratedWord(Base):
    """Dictionary entries added by hand by admins. Shown before external sources."""
    __tablename__ = "curated_words"

    id: Mapped[int] = mapped_column(primary_key=True)
    word: Mapped[str] = mapped_column(String(80), unique=True, index=True)  # normalised (lowercase)
    part_of_speech: Mapped[str] = mapped_column(String(30), default="")
    ipa: Mapped[str] = mapped_column(String(80), default="")
    level: Mapped[str] = mapped_column(String(2), default="")  # A1..C2 or ""
    entry_type: Mapped[str] = mapped_column(String(20), default="word")
    meaning: Mapped[str] = mapped_column(Text, default="")
    meaning_fa: Mapped[str] = mapped_column(Text, default="")
    examples: Mapped[list] = mapped_column(JSON, default=list)
    synonyms: Mapped[list] = mapped_column(JSON, default=list)
    antonyms: Mapped[list] = mapped_column(JSON, default=list)
    collocations: Mapped[list] = mapped_column(JSON, default=list)
    notes: Mapped[str] = mapped_column(Text, default="")
    source: Mapped[str] = mapped_column(String(120), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class KnowledgeDoc(Base):
    """Reference material (sample answers, tips, band notes) the AI can consult. Split into chunks for retrieval."""
    __tablename__ = "knowledge_docs"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(30), default="notes")  # sample_answer | band_notes | vocabulary | tips | notes | teacher_evaluation
    source: Mapped[str] = mapped_column(String(120), default="")
    part: Mapped[int | None] = mapped_column(Integer, nullable=True)  # optional Part 1/2/3 focus
    text: Mapped[str] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    chunks: Mapped[list["KnowledgeChunk"]] = relationship(back_populates="doc", cascade="all, delete-orphan",
                                                          order_by="KnowledgeChunk.position")


class KnowledgeChunk(Base):
    __tablename__ = "knowledge_chunks"

    id: Mapped[int] = mapped_column(primary_key=True)
    doc_id: Mapped[int] = mapped_column(ForeignKey("knowledge_docs.id", ondelete="CASCADE"), index=True)
    position: Mapped[int] = mapped_column(Integer)
    text: Mapped[str] = mapped_column(Text)

    doc: Mapped[KnowledgeDoc] = relationship(back_populates="chunks")


class Notification(Base):
    """One item in a learner's notification list. `kind` + `data` are rendered in the learner's language by the app;
    `title`/`body` hold admin-written text (news). `link` is an in-app path or an https URL."""
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # the learner who caused it: their notifications go when they delete their account or get blocked
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    kind: Mapped[str] = mapped_column(String(30))
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    title: Mapped[str] = mapped_column(String(200), default="")
    body: Mapped[str] = mapped_column(Text, default="")
    link: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class WritingAnswer(Base):
    """One marked IELTS Academic Writing task (Task 1 report or Task 2 essay). Prompts are static content in
    app.seed.writing, referred to by id. `mode` is practice (untimed, criteria panel) or exam (timed)."""
    __tablename__ = "writing_answers"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    prompt_id: Mapped[str] = mapped_column(String(60), index=True)
    task: Mapped[int] = mapped_column(Integer)  # 1 or 2
    mode: Mapped[str] = mapped_column(String(10), default="practice")
    text: Mapped[str] = mapped_column(Text)
    word_count: Mapped[int] = mapped_column(Integer, default=0)
    seconds: Mapped[int] = mapped_column(Integer, default=0)
    overall_band: Mapped[float] = mapped_column(Float)
    bands: Mapped[dict] = mapped_column(JSON, default=dict)      # per criterion
    feedback: Mapped[dict] = mapped_column(JSON, default=dict)
    # learner's own highlights on the model answer: [{start, end, kind}] as character offsets
    highlights: Mapped[list] = mapped_column(JSON, default=list, server_default="[]")
    helpful: Mapped[bool | None] = mapped_column(Boolean, nullable=True)  # the learner's answer to "Was this feedback helpful?"
    provider: Mapped[str] = mapped_column(String(40), default="")
    model: Mapped[str] = mapped_column(String(80), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class SimAttempt(Base):
    """A finished Reading or Listening test in the exam simulator. Tests are static content in app.seed.simulator;
    answers are graded on the server so the answer key never reaches the browser before the end."""
    __tablename__ = "sim_attempts"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    test_slug: Mapped[str] = mapped_column(String(60), index=True)
    skill: Mapped[str] = mapped_column(String(20))  # reading | listening
    mode: Mapped[str] = mapped_column(String(10), default="exam")
    answers: Mapped[dict] = mapped_column(JSON, default=dict)
    score: Mapped[int] = mapped_column(Integer, default=0)
    total: Mapped[int] = mapped_column(Integer, default=40)
    band: Mapped[float] = mapped_column(Float, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class CoachReport(Base):
    """The AI coach's reading of a learner's stored mistakes and results: a short summary and three things to work on.
    Generated on request at most once a week, so the cost stays bounded."""
    __tablename__ = "coach_reports"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    content: Mapped[dict] = mapped_column(JSON, default=dict)
    language: Mapped[str] = mapped_column(String(5), default="en")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class VocabQuizAttempt(Base):
    """One player's run at one week's vocabulary quiz. One per user per week, so the leaderboard is fair."""
    __tablename__ = "vocab_quiz_attempts"
    __table_args__ = (UniqueConstraint("user_id", "week", name="uq_vocab_quiz_user_week"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    week: Mapped[str] = mapped_column(String(10), index=True)  # ISO week, e.g. 2026-W50
    answers: Mapped[list] = mapped_column(JSON, default=list)  # [{choice, correct, ms, points}] in question order
    score: Mapped[int] = mapped_column(Integer, default=0)
    correct: Mapped[int] = mapped_column(Integer, default=0)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)  # when the current question was shown
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PageView(Base):
    """One page opened, for the visitor numbers in the Studio. No account, IP address or cookie: `visitor` is a hash
    that changes every day, so a person can't be followed from one day to the next. Kept 90 days."""
    __tablename__ = "page_views"

    id: Mapped[int] = mapped_column(primary_key=True)
    day: Mapped[date] = mapped_column(Date, index=True)  # Tehran calendar day
    path: Mapped[str] = mapped_column(String(60))  # the kind of page, never an id: /app/stories, /exam
    visitor: Mapped[str] = mapped_column(String(16))
    referrer: Mapped[str] = mapped_column(String(100), default="", server_default="")  # the other site's host name


class ErrorEvent(Base):
    """A problem on the site; the same problem again only raises `count`."""
    __tablename__ = "error_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    fingerprint: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    source: Mapped[str] = mapped_column(String(10))  # server | browser
    title: Mapped[str] = mapped_column(String(300))
    path: Mapped[str] = mapped_column(String(120), default="")
    detail: Mapped[str] = mapped_column(Text, default="")
    count: Mapped[int] = mapped_column(Integer, default=1)
    first_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    fixed: Mapped[bool] = mapped_column(default=False, server_default="0")


class TeacherNote(Base):
    """A teacher's (admin's) comment for one student: on one piece of work, or general when no work id is set.
    It goes when that work or the student's account is deleted."""
    __tablename__ = "teacher_notes"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)  # the student
    teacher_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    text: Mapped[str] = mapped_column(Text)
    band: Mapped[float | None] = mapped_column(Float, nullable=True)  # the teacher's own overall band, next to the AI's
    # at most one of these is set
    answer_id: Mapped[int | None] = mapped_column(ForeignKey("answers.id", ondelete="CASCADE"), index=True, nullable=True)
    writing_answer_id: Mapped[int | None] = mapped_column(ForeignKey("writing_answers.id", ondelete="CASCADE"), index=True, nullable=True)
    mock_test_id: Mapped[int | None] = mapped_column(ForeignKey("mock_tests.id", ondelete="CASCADE"), index=True, nullable=True)
    sim_attempt_id: Mapped[int | None] = mapped_column(ForeignKey("sim_attempts.id", ondelete="CASCADE"), index=True, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class StickyNote(Base):
    """A learner's own note on a page: a story, an answer or a report. Private to them."""
    __tablename__ = "sticky_notes"
    __table_args__ = (Index("ix_sticky_notes_user_page", "user_id", "page"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    page: Mapped[str] = mapped_column(String(140))  # the path it is on, e.g. /app/stories/3
    title: Mapped[str] = mapped_column(String(200))  # that page's title, for the list of all notes
    quote: Mapped[str] = mapped_column(String(300), default="")  # the passage it points to, "" for the whole page
    nth: Mapped[int] = mapped_column(Integer, default=0)  # which one, when the same words come up more than once
    text: Mapped[str] = mapped_column(Text)
    color: Mapped[str] = mapped_column(String(10))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
