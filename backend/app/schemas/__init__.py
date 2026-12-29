from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, computed_field, field_validator

Lang = Literal["en", "fa"]
VocabTypeIn = Literal["word", "collocation", "idiom", "phrasal_verb", "expression"]
VocabSource = Literal["answer", "suggestion", "topic", "manual"]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


def _half_band(v: float | None) -> float | None:
    if v is None:
        return v
    if v * 2 != int(v * 2):
        raise ValueError("Band must be in steps of 0.5")
    return v


# ---- auth / account ---------------------------------------------------------

class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    ref: str | None = Field(default=None, max_length=16)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Enter your name")
        return v


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(ORM):
    id: int
    name: str
    email: str
    target_band: float
    exam_date: date | None
    created_at: datetime
    plan: str = "free"
    bio: str = ""
    avatar: str = ""
    discoverable: bool = False
    show_band: bool = False
    is_admin: bool = False
    has_password: bool = True
    exam_type: str | None = None
    weak_skill: str | None = None
    level_cefr: str | None = None
    onboarded_at: datetime | None = None

    @computed_field
    @property
    def open_beta(self) -> bool:
        from app.core.config import get_settings
        return get_settings().open_beta


class AccountUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    target_band: float | None = Field(default=None, ge=4.0, le=9.0)
    exam_date: date | None = None
    clear_exam_date: bool = False
    bio: str | None = Field(default=None, max_length=300)
    avatar: str | None = Field(default=None, pattern=r"^(a([0-9]|1[01]))?$")
    discoverable: bool | None = None
    show_band: bool | None = None

    @field_validator("target_band")
    @classmethod
    def half_band(cls, v: float | None) -> float | None:
        return _half_band(v)


class PasswordChange(BaseModel):
    current_password: str = Field(default="", max_length=128)  # not needed when the account has no password yet
    new_password: str = Field(min_length=8, max_length=128)


class DeleteAccountIn(BaseModel):
    password: str = Field(default="", max_length=128)  # Google-only accounts have none to give


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str = Field(min_length=10, max_length=2000)
    new_password: str = Field(min_length=8, max_length=128)


class GoogleIn(BaseModel):
    credential: str = Field(min_length=10, max_length=4000)
    ref: str | None = Field(default=None, max_length=16)


# ---- topics / questions -----------------------------------------------------

class TopicOut(ORM):
    id: int
    slug: str
    name_en: str
    name_fa: str
    cluster: str


class PartCounts(BaseModel):
    p1: int = 0
    p2: int = 0
    p3: int = 0


class TopicDetail(TopicOut):
    counts: PartCounts
    related: list[str]


class ClusterOut(BaseModel):
    key: str
    name_en: str
    name_fa: str
    topics: list[TopicDetail]


class QuestionOut(ORM):
    id: int
    part: int
    text: str
    cue_points: list[str]
    topics: list[TopicOut]


class QuestionDetail(QuestionOut):
    related: list[QuestionOut]


class QuestionPage(BaseModel):
    items: list[QuestionOut]
    total: int


# ---- practice ---------------------------------------------------------------

class AnswerIn(BaseModel):
    question_id: int
    text: str = Field(min_length=1, max_length=8000)
    session_id: int | None = None
    group_id: int | None = None
    story_id: int | None = None
    feedback_language: Lang = "en"
    retry_of: int | None = None  # answering the same question again, improving on this answer

    @field_validator("text")
    @classmethod
    def enough_words(cls, v: str) -> str:
        v = v.strip()
        if len(v.split()) < 5:
            raise ValueError("Write at least a few sentences (5+ words) so there is something to assess")
        return v


class AnswerOut(ORM):
    id: int
    session_id: int
    question: QuestionOut
    text: str
    input_mode: str
    overall_band: float
    fluency_coherence: float
    lexical_resource: float
    grammar: float
    pronunciation: float | None = None
    feedback: dict
    highlights: list = []
    retry_of_id: int | None = None
    metrics: dict | None = None
    helpful: bool | None = None
    provider: str
    model: str
    prompt_version: str
    target_band: float
    created_at: datetime


HighlightKind = Literal["collocation", "grammar", "linking", "idiom"]


class HelpfulIn(BaseModel):
    helpful: bool | None  # null takes the vote back


class HighlightIn(BaseModel):
    start: int = Field(ge=0)
    end: int = Field(gt=0)
    kind: HighlightKind


class ModelAnswerIn(BaseModel):
    band: float = Field(ge=5.0, le=9.0, multiple_of=0.5)
    feedback_language: Lang = "en"


class HighlightsIn(BaseModel):
    highlights: list[HighlightIn] = Field(max_length=120)


class HighlightedAnswer(BaseModel):
    answer_id: int
    session_id: int
    question_text: str
    part: int
    model_answer: str
    target_band: float
    highlights: list
    created_at: datetime


class SessionSummary(BaseModel):
    id: int
    part: int
    title: str
    created_at: datetime
    answer_count: int
    average_band: float | None


class SessionDetail(SessionSummary):
    answers: list[AnswerOut]


class SessionPage(BaseModel):
    items: list[SessionSummary]
    total: int


# ---- groups -----------------------------------------------------------------

class GroupIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    topic_ids: list[int] = Field(default_factory=list, max_length=40)
    question_ids: list[int] = Field(default_factory=list, max_length=200)


class GroupOut(BaseModel):
    id: int
    name: str
    topics: list[TopicOut]
    question_ids: list[int]
    counts: PartCounts
    updated_at: datetime


# ---- stories ----------------------------------------------------------------

class StoryIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=20, max_length=8000)
    topic_ids: list[int] = Field(default_factory=list, max_length=20)


class StoryOut(BaseModel):
    id: int
    title: str
    body: str
    topics: list[TopicOut]
    matching_count: int
    created_at: datetime
    updated_at: datetime


class MatchingCueCard(BaseModel):
    question: QuestionOut
    practised: bool


class StoryDetail(StoryOut):
    matches: list[MatchingCueCard]


class AdaptIn(BaseModel):
    question_id: int
    feedback_language: Lang = "en"


class AdaptOut(BaseModel):
    adapted_answer: str
    details_used: list[str]
    details_not_fitting: list[str]
    missing_information_questions: list[str]
    tips: list[str]


class PolishIn(BaseModel):
    level: Literal["realistic", "vivid", "wild"] = "realistic"
    feedback_language: Lang = "en"


class MemorableIn(BaseModel):
    question_id: int
    story_id: int | None = None
    answer_id: int | None = None
    level: Literal["realistic", "vivid", "wild"] = "vivid"
    band: float | None = Field(default=None, ge=5.0, le=9.0, multiple_of=0.5)
    feedback_language: Lang = "en"


class KeyPhraseOut(BaseModel):
    phrase: str
    meaning: str


class MemorableOut(BaseModel):
    answer: str
    memory_hook: str
    key_phrases: list[KeyPhraseOut]
    also_fits: list[str]
    gaps: list[str]
    references: list[str] = []
    invented: bool = False
    band: float
    check: dict = {}


# ---- vocabulary -------------------------------------------------------------

class VocabIn(BaseModel):
    term: str = Field(min_length=1, max_length=200)
    type: VocabTypeIn = "word"
    topic: str = Field(default="", max_length=120)
    meaning: str = Field(default="", max_length=2000)
    example: str = Field(default="", max_length=2000)
    usage_note: str = Field(default="", max_length=2000)
    synonyms: list[str] = Field(default_factory=list, max_length=12)
    common_mistakes: str = Field(default="", max_length=2000)
    source: VocabSource = "manual"
    level: Literal["", "A1", "A2", "B1", "B2", "C1", "C2"] = ""


class VocabOut(ORM):
    id: int
    term: str
    type: str
    topic: str
    meaning: str
    example: str
    usage_note: str
    synonyms: list[str]
    common_mistakes: str
    source: str
    level: str
    mastery: int
    created_at: datetime


class VocabPage(BaseModel):
    items: list[VocabOut]
    total: int
    topics: list[str]


class DeckIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    item_ids: list[int] = Field(min_length=1, max_length=200)


class DeckOut(ORM):
    id: int
    name: str
    item_ids: list[int]
    created_at: datetime
    last_studied: datetime | None


class ReviewResult(BaseModel):
    id: int
    known: bool


class ReviewIn(BaseModel):
    deck_id: int | None = None
    results: list[ReviewResult] = Field(min_length=1, max_length=400)


class GenerateIn(BaseModel):
    topic: str = Field(min_length=2, max_length=120)
    count: int = Field(default=10, ge=5, le=20)
    level: Literal["A1", "A2", "B1", "B2", "C1", "C2"] | None = None  # None: pitched at the learner's target band
    save: bool = True
    feedback_language: Lang = "en"


class GeneratedItem(BaseModel):
    term: str
    type: str
    meaning: str
    example: str
    usage_note: str
    synonyms: list[str]
    common_mistakes: str
    saved_id: int | None
    duplicate: bool


class GenerateOut(BaseModel):
    items: list[GeneratedItem]
