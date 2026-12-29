import re

from sqlalchemy.orm import Session

from app.ai import prompts
from app.ai.provider import AIError, LLMProvider
from app.ai.schemas import EvaluationOutput, VoiceEvaluationOutput
from app.models import Answer, GrammarIssue, PracticeSession, Question, User
from app.services.bands import clean_criterion, floor_half

# Scoring runs at temperature 0 with a fixed seed: at 0.2 the same answer could move a whole band between tries.
SCORING_SEED = 7

TEXT_CRITERIA = ("fluency_coherence", "lexical_resource", "grammar")


# Highest Lexical Resource band the learner's dominant CEFR level supports (mostly B2 words: Band 7 at most).
LEX_CAP = {"A1": 4.0, "A2": 5.0, "B1": 6.0, "B2": 7.0, "C1": 8.0, "C2": 9.0}


def lexical_cap(profile) -> float:
    """The LR ceiling from the examiner's own CEFR profile: the level most of the learner's words sit at."""
    return LEX_CAP.get(profile.level, 9.0)


def _real(original: str, fixed: str, text: str) -> bool:
    """The learner really said or wrote this, and the fix changes it: the model sometimes misquotes the answer, or
    copies a correct sentence back as its own "fix"."""
    said = _said(original)
    return bool(said) and f" {said} " in f" {_said(text)} " and _norm(original) != _norm(fixed)


def real_corrections(items, limit: int, text: str) -> list[dict]:
    return [c.model_dump() for c in items if _real(c.original, c.corrected, text)][:limit]


def real_issues(items, text: str) -> list:
    return [g for g in items if _real(g.original, g.correction, text)][:15]


def speaking_upgrades(ups) -> list[dict]:
    """Suggestions in IELTS Speaking priority: the model orders them; an idiom (optional in IELTS) always goes last."""
    return [u.model_dump() for u in sorted(ups, key=lambda u: u.type == "idiom")[:6]]


async def run_evaluation(provider: LLMProvider, *, question: Question, text: str, target_band: float,
                         feedback_language: str, references: list[dict] | None = None, level: str | None = None) -> EvaluationOutput:
    """Call the model. No DB session is held during this await."""
    return await provider.generate(
        system=prompts.EVALUATION_SYSTEM,
        prompt=prompts.evaluation_prompt(
            part=question.part, question=question.text, cue_points=question.cue_points or [],
            answer=text, target_band=target_band, feedback_language=feedback_language, references=references,
        ) + prompts.level_note(level),
        schema=EvaluationOutput,
        temperature=0, seed=SCORING_SEED,  # same answer, same bands
    )


async def run_voice_evaluation(provider: LLMProvider, *, question: Question, audio: bytes, mime: str,
                               target_band: float, feedback_language: str,
                               references: list[dict] | None = None, level: str | None = None,
                               measured: str = "") -> VoiceEvaluationOutput:
    return await provider.generate(
        system=prompts.VOICE_EVALUATION_SYSTEM,
        prompt=prompts.voice_evaluation_prompt(
            part=question.part, question=question.text, cue_points=question.cue_points or [],
            target_band=target_band, feedback_language=feedback_language, references=references,
        ) + measured + prompts.level_note(level),
        schema=VoiceEvaluationOutput,
        temperature=0, seed=SCORING_SEED,  # same answer, same bands
        audio=(audio, mime),
    )


def build_feedback(out: EvaluationOutput, feedback_language: str, text: str) -> tuple[dict, dict[str, float]]:
    voice = isinstance(out, VoiceEvaluationOutput)
    keys = TEXT_CRITERIA + (("pronunciation",) if voice else ())
    bands: dict[str, float] = {}
    for key in keys:
        b = clean_criterion(getattr(out, key).band)
        if b is None:
            raise AIError("ai_malformed", "The AI returned an invalid band score. Try again.")
        bands[key] = b
    # The model tends to over-credit fluent, plain answers; keep LR in line with the vocabulary it actually found.
    bands["lexical_resource"] = min(bands["lexical_resource"], lexical_cap(out.lexical_profile))
    # Overall is computed here, not taken from the model, so it always agrees with the criteria.
    # Text answers can't show pronunciation, so their estimate uses three criteria; voice answers use all four.
    bands["overall"] = floor_half(sum(bands[k] for k in keys) / len(keys))

    feedback = {
        "is_relevant": out.is_relevant,
        "feedback_language": feedback_language,
        "input_mode": "voice" if voice else "text",
        "criteria": {
            **{k: {"band": bands[k], "comment": getattr(out, k).comment} for k in TEXT_CRITERIA},
            "pronunciation": ({"assessed": True, "band": bands["pronunciation"], "comment": out.pronunciation.comment}
                              if voice else {"assessed": False}),
        },
        "strengths": out.strengths[:5],
        "priorities": out.priorities[:5],
        "corrections": real_corrections(out.corrections, 12, text),
        "vocabulary_upgrades": speaking_upgrades(out.vocabulary_upgrades),
        "lexical_profile": out.lexical_profile.model_dump(),
        "model_answer": out.model_answer,
        "follow_up_questions": out.follow_up_questions[:3],
        "limitations": out.limitations,
    }
    if voice:
        feedback["pronunciation_issues"] = [p.model_dump() for p in out.pronunciation_issues[:6]]
    return feedback, bands


def _norm(s: str) -> str:
    return " ".join(re.sub(r"[^\w\s']", " ", (s or "").lower().replace("’", "'")).split())


def _said(s: str) -> str:
    """Normalised words without hesitations: a transcript keeps "um", a quoted sentence usually drops it."""
    return " ".join(w for w in _norm(s).split() if w not in {"um", "uh", "er", "erm", "hmm"})


def compare_answers(previous_id: int, before: dict, corrections: list[dict], new_text: str, after: dict[str, float]) -> dict:
    """How a second attempt went against the first: band changes per criterion, and for each correction
    the first attempt received, whether the learner applied it ("fixed"), said the same thing again
    ("repeated") or said it another way ("rephrased")."""
    text = f" {_norm(new_text)} "
    keys = [k for k in after if before.get(k) is not None]  # a typed answer has no pronunciation band
    items = []
    for c in corrections[:12]:
        orig, corr = _norm(c.get("original", "")), _norm(c.get("corrected", ""))
        if not orig or orig == corr:
            continue
        status = ("fixed" if corr and f" {corr} " in text else
                  "repeated" if f" {orig} " in text else "rephrased")
        items.append({"original": c.get("original", ""), "corrected": c.get("corrected", ""), "status": status})
    return {
        "previous_id": previous_id,
        "before": {k: before[k] for k in keys},
        "after": {k: after[k] for k in keys},
        "corrections": items,
        "fixed": sum(1 for i in items if i["status"] == "fixed"),
        "repeated": sum(1 for i in items if i["status"] == "repeated"),
    }


def save_answer(db: Session, *, user: User, question: Question, session: PracticeSession | None,
                group_id: int | None, story_id: int | None, text: str, out: EvaluationOutput,
                feedback_language: str, provider: LLMProvider, prompt_version: str,
                references: list[dict] | None = None, retry_of: Answer | None = None,
                metrics: dict | None = None) -> Answer:
    voice = isinstance(out, VoiceEvaluationOutput)
    text = out.transcript if voice else text
    feedback, bands = build_feedback(out, feedback_language, text)
    if retry_of is not None:
        before = {"overall": retry_of.overall_band, **{k: getattr(retry_of, k) for k in (*TEXT_CRITERIA, "pronunciation")}}
        feedback["compare"] = compare_answers(retry_of.id, before, (retry_of.feedback or {}).get("corrections", []), text, bands)
    references = [r for r in references or [] if r.get("kind") != "teacher_evaluation"]  # other learners' tests stay private
    if references:  # transparency: which library documents informed this feedback
        feedback["references"] = [{"title": r["title"], "source": r.get("source", "")} for r in references]

    if session is None:
        topic = question.topics[0].name_en if question.topics else "Mixed topics"
        session = PracticeSession(user_id=user.id, part=question.part, title=topic,
                                  group_id=group_id, story_id=story_id)
        db.add(session)
        db.flush()

    answer = Answer(
        session_id=session.id, question_id=question.id, text=text,
        input_mode="voice" if voice else "text",
        overall_band=bands["overall"], fluency_coherence=bands["fluency_coherence"],
        lexical_resource=bands["lexical_resource"], grammar=bands["grammar"],
        pronunciation=bands.get("pronunciation"), feedback=feedback,
        provider=provider.name, model=provider.model, prompt_version=prompt_version,
        target_band=user.target_band, retry_of_id=retry_of.id if retry_of is not None else None,
        metrics=metrics,
    )
    db.add(answer)
    db.flush()
    for gi in real_issues(out.grammar_issues, text):
        db.add(GrammarIssue(user_id=user.id, answer_id=answer.id, category=gi.category,
                            original=gi.original, correction=gi.correction, explanation=gi.explanation))
    if out.is_relevant:
        from app.services.autocards import add_from_feedback
        topic = question.topics[0].name_en if question.topics else ""
        # a new dict (not an in-place edit) so the JSON column registers the change
        answer.feedback = {**feedback, "auto_cards": add_from_feedback(db, user, feedback, topic)}
    db.commit()
    db.refresh(answer)
    return answer


def find_references(db: Session, question: Question) -> list[dict]:
    from app.services import knowledge
    query = " ".join([question.text, *question.cue_points, *(t.name_en for t in question.topics)])
    return knowledge.search(db, query, k=3, part=question.part)


def teacher_examples(db: Session, question: Question) -> list[dict]:
    """How the teacher marked live mock tests: the notes closest to this question, or simply the newest ones."""
    from app.services import knowledge
    return knowledge.search(db, question.text, k=2, min_score=0.0, kinds={knowledge.TEACHER_KIND})
