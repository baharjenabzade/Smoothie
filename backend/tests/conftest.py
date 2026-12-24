import os

# Tests cover the real plans: a local .env with OPEN_BETA=true must not unlock Premium here.
os.environ["OPEN_BETA"] = "false"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.ai.provider import AIError, get_provider
from app.ai.schemas import (
    KeyPhrase, MemorableSampleOutput, BandCheckOutput, CriterionHow, ModelAnswerOutput,
    CriterionFeedback, Correction, DictionaryEnrichment, EvaluationOutput, GeneratedVocabItem, GrammarIssueOut, TermLevel, TermLevelsOutput,
    MockTestOutput, PartComment, PronunciationIssue, StoryAdaptationOutput, VocabularyGenerationOutput, VocabularyUpgrade, VoiceEvaluationOutput,
    ParagraphNote, WritingEvaluationOutput, CoachOutput, CoachFocus, CoachDay, StoryPolishOutput, StoryLanguage, StorySuggestion, LexicalProfile, WordLevel, WordFamilyMember,
)
from app.services.dictionary import get_fetcher
from app.core.ratelimit import limiter
from app.db import Base, SessionLocal, get_db
from app.main import app
from app.seed.seed import seed
from app.services import monitor


class FakeProvider:
    name = "fake"
    model = "fake-1"

    def __init__(self):
        self.fail: AIError | None = None
        self.bands = (6.5, 6.0, 5.5)
        self.calls: list[dict] = []
        self.checked = [7.0]  # bands the examiner pass returns, in order (last one repeats)

    async def generate(self, *, system, prompt, schema, temperature=0.3, audio=None, audio_parts=None,
                       timeout_seconds=None, model=None, seed=None):
        self.calls.append({"schema": schema.__name__, "system": system, "prompt": prompt, "audio": audio, "audio_parts": audio_parts,
                           "model": model})
        if self.fail:
            raise self.fail
        if schema is MockTestOutput:
            n = len(audio_parts or [])
            return MockTestOutput(
                is_relevant=True, transcripts=["Um I live in Shiraz, you know, near the old bazaar"] * n,
                fluency_coherence=CriterionFeedback(band=6.5, comment="f"), lexical_resource=CriterionFeedback(band=6.0, comment="l"),
                grammar=CriterionFeedback(band=6.0, comment="g"), pronunciation=CriterionFeedback(band=7.0, comment="p"),
                part_comments=[PartComment(part=1, comment="p1"), PartComment(part=2, comment="p2"), PartComment(part=3, comment="p3")],
                examiner_summary="Summary.", strengths=["s"], priorities=["p"],
                corrections=[Correction(original="I go", corrected="I went", explanation="tense", natural_alternative="")],
                vocabulary_upgrades=[], pronunciation_issues=[], limitations="")
        if schema is WritingEvaluationOutput:
            return WritingEvaluationOutput(
                is_relevant=True, task_response=CriterionFeedback(band=6.5, comment="tr"),
                coherence_cohesion=CriterionFeedback(band=6.0, comment="cc"), lexical_resource=CriterionFeedback(band=6.0, comment="lr"),
                grammar=CriterionFeedback(band=5.5, comment="gr"), examiner_summary="Summary.", strengths=["s"], priorities=["p"],
                corrections=[Correction(original="peoples", corrected="people", explanation="plural", natural_alternative="")],
                grammar_issues=[GrammarIssueOut(category="subject_verb_agreement", original="employees feels", correction="employees feel", explanation="plural subject")],
                paragraph_notes=[ParagraphNote(paragraph=1, comment="Clear position.")], vocabulary_upgrades=[],
                lexical_profile=LexicalProfile(level="B1", next_level="C1", summary="Mostly B1 words like 'good'.",
                                               words=[WordLevel(word="people", level="A1")]),
                model_answer="Model.", limitations="")
        if schema is StoryPolishOutput:
            return StoryPolishOutput(
                used_language=[StoryLanguage(phrase="Grew up", kind="collocation", note="natural"),
                               StoryLanguage(phrase="not in the story", kind="idiom", note="x")],
                suggestions=[StorySuggestion(original="was very happy", suggestion="was over the moon", why="idiom", kind="vocabulary"),
                             StorySuggestion(original="made up text", suggestion="y", why="z", kind="grammar")],
                improved="A better story.", tips=["Slow down."])
        if schema is CoachOutput:
            return CoachOutput(summary="You mostly lose marks on agreement.", focus=[
                CoachFocus(skill="writing", title="Plural subjects", why="Seen 3 times.", practice="Do the agreement drill.")] * 3,
                plan=[CoachDay(day=d, skill="grammar", task="Agreement drill", minutes=20, focus=1) for d in range(7, 0, -1)])
        if schema is DictionaryEnrichment:
            return DictionaryEnrichment(level="B2", entry_type="word", is_collocation=False, meaning="m",
                                        collocations=["make a decision"], speaking_example="e", usage_register="neutral",
                                        word_family=[WordFamilyMember(word="decide", pos="verb", level="B1"),
                                                     WordFamilyMember(word="decision", pos="noun", level="B1")])
        if schema in (EvaluationOutput, VoiceEvaluationOutput):
            fc, lr, gr = self.bands
            extra = dict(transcript="Um I grew up near the sea", pronunciation=CriterionFeedback(band=7.0, comment="clear"),
                         pronunciation_issues=[PronunciationIssue(word="sea", issue="vowel", tip="longer ee")])                 if schema is VoiceEvaluationOutput else {}
            return schema(**extra,
                is_relevant=True,
                fluency_coherence=CriterionFeedback(band=fc, comment="Clear ideas."),
                lexical_resource=CriterionFeedback(band=lr, comment="Some repetition."),
                grammar=CriterionFeedback(band=gr, comment="Tense slips."),
                strengths=["Answers the question directly"], priorities=["Keep past tense consistent"],
                corrections=[Correction(original="I go there yesterday", corrected="I went there yesterday",
                                        explanation="Past time needs past tense.", natural_alternative="")],
                grammar_issues=[GrammarIssueOut(category="verb_tense", original="I go there yesterday",
                                                correction="I went there yesterday", explanation="Past tense.")],
                vocabulary_upgrades=[VocabularyUpgrade(original="very nice", original_level="A1", upgrade="really welcoming", level="B1",
                                                       type="collocation", meaning="friendly", example="It's a really welcoming place.")],
                model_answer="Model answer.", follow_up_questions=["Why?"], limitations="",
                lexical_profile=LexicalProfile(level="B1", next_level="C1", summary="Mostly B1 words like 'grew up'.",
                                               words=[WordLevel(word="grew up", level="A2")]),
            )
        if schema is StoryAdaptationOutput:
            return StoryAdaptationOutput(adapted_answer="Adapted.", details_used=["café"], details_not_fitting=[],
                                         missing_information_questions=["When was it?"], tips=[])
        if schema is BandCheckOutput:
            b = self.checked.pop(0) if len(self.checked) > 1 else self.checked[0]
            return BandCheckOutput(fluency_coherence=b, lexical_resource=b, grammar=b, note="n")
        if schema is ModelAnswerOutput:
            return ModelAnswerOutput(model_answer=f"Sample {len(self.calls)}.",
                                     criteria=[CriterionHow(criterion="grammar", how="h")])
        if schema is MemorableSampleOutput:
            import re as _re
            cues = _re.findall(r"^- (Describe .+)$", prompt.split("choose also_fits from:")[-1], _re.M)
            return MemorableSampleOutput(answer="I **kept my composure** [[like a statue]].", memory_hook="The printer jam.",
                                         key_phrases=[KeyPhrase(phrase="kept my composure", meaning="stayed calm")],
                                         also_fits=cues[:2] + ["Describe an invented cue card"], gaps=[])
        if schema is VocabularyGenerationOutput:
            return VocabularyGenerationOutput(items=[
                GeneratedVocabItem(term=f"term {i}", type="collocation", level="B1", meaning="m", example="e",
                                   usage_note="", synonyms=[], common_mistakes="") for i in range(6)
            ] + [GeneratedVocabItem(term="Term 0", type="word", level="B1", meaning="dup", example="e", usage_note="",
                                    synonyms=[], common_mistakes="")])
        if schema is TermLevelsOutput:
            import re as _re
            terms = _re.findall(r"^- (.+)$", prompt, _re.M)
            return TermLevelsOutput(items=[TermLevel(term=t, level="C1") for t in terms])
        raise AssertionError(schema)


FETCH_CALLS: list[str] = []


async def fake_fetch(word):
    FETCH_CALLS.append(word)
    if word == "zzzz":
        return None
    return {"phonetics": [{"text": "/dɪˈsɪʒ.ən/", "audio": "https://x/decision-uk.mp3", "accent": "uk"}],
            "meanings": [{"part_of_speech": "noun", "definitions": [{"definition": "a choice", "example": ""}],
                          "synonyms": ["choice"], "antonyms": ["indecision"]}],
            "source_url": "", "license": "CC BY-SA"}


@pytest.fixture()
def provider():
    return FakeProvider()


@pytest.fixture()
def client(provider):
    pg_url = os.environ.get("TEST_DATABASE_URL")  # e.g. a throwaway Postgres, to run the suite against it
    if pg_url:
        engine = create_engine(pg_url.replace("postgresql://", "postgresql+psycopg://", 1))
        Base.metadata.drop_all(engine)
    else:
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)

        @event.listens_for(engine, "connect")
        def _fk(dbapi_conn, _):
            dbapi_conn.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    TestSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    with TestSession() as db:
        seed(db)

    def _db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _db
    app.dependency_overrides[get_provider] = lambda: provider
    app.dependency_overrides[get_fetcher] = lambda: fake_fetch
    monitor.SessionLocal = TestSession  # error reports open their own session: never the real database
    limiter.reset()
    with TestClient(app) as c:
        yield c
    monitor.SessionLocal = SessionLocal
    app.dependency_overrides.clear()
    engine.dispose()


def register(client, email="learner@example.com", name="Test Learner", password="password123"):
    r = client.post("/api/auth/register", json={"name": name, "email": email, "password": password})
    assert r.status_code == 201, r.text
    return r.json()


@pytest.fixture()
def authed(client):
    register(client)
    return client
