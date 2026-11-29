from sqlalchemy.orm import Session

from app.ai import prompts
from app.ai.provider import AIError, LLMProvider
from app.ai.schemas import EvaluationOutput, VoiceEvaluationOutput
from app.models import Answer, GrammarIssue, PracticeSession, Question, User
from app.services.bands import clean_band, round_half

TEXT_CRITERIA = ("fluency_coherence", "lexical_resource", "grammar")


async def run_evaluation(provider: LLMProvider, *, question: Question, text: str, target_band: float,
                         feedback_language: str, references: list[dict] | None = None) -> EvaluationOutput:
    """Call the model. No DB session is held during this await."""
    return await provider.generate(
        system=prompts.EVALUATION_SYSTEM,
        prompt=prompts.evaluation_prompt(
            part=question.part, question=question.text, cue_points=question.cue_points or [],
            answer=text, target_band=target_band, feedback_language=feedback_language, references=references,
        ),
        schema=EvaluationOutput,
        temperature=0.2,
    )


async def run_voice_evaluation(provider: LLMProvider, *, question: Question, audio: bytes, mime: str,
                               target_band: float, feedback_language: str,
                               references: list[dict] | None = None) -> VoiceEvaluationOutput:
    return await provider.generate(
        system=prompts.VOICE_EVALUATION_SYSTEM,
        prompt=prompts.voice_evaluation_prompt(
            part=question.part, question=question.text, cue_points=question.cue_points or [],
            target_band=target_band, feedback_language=feedback_language, references=references,
        ),
        schema=VoiceEvaluationOutput,
        temperature=0.2,
        audio=(audio, mime),
    )


def build_feedback(out: EvaluationOutput, feedback_language: str) -> tuple[dict, dict[str, float]]:
    voice = isinstance(out, VoiceEvaluationOutput)
    keys = TEXT_CRITERIA + (("pronunciation",) if voice else ())
    bands: dict[str, float] = {}
    for key in keys:
        b = clean_band(getattr(out, key).band)
        if b is None:
            raise AIError("ai_malformed", "The AI returned an invalid band score. Try again.")
        bands[key] = b
    # Overall is computed here, not taken from the model, so it always agrees with the criteria.
    # Text answers can't show pronunciation, so their estimate uses three criteria; voice answers use all four.
    bands["overall"] = round_half(sum(bands[k] for k in keys) / len(keys))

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
        "corrections": [c.model_dump() for c in out.corrections[:12]],
        "vocabulary_upgrades": [v.model_dump() for v in out.vocabulary_upgrades[:6]],
        "model_answer": out.model_answer,
        "follow_up_questions": out.follow_up_questions[:3],
        "limitations": out.limitations,
    }
    if voice:
        feedback["pronunciation_issues"] = [p.model_dump() for p in out.pronunciation_issues[:6]]
    return feedback, bands


def save_answer(db: Session, *, user: User, question: Question, session: PracticeSession | None,
                group_id: int | None, story_id: int | None, text: str, out: EvaluationOutput,
                feedback_language: str, provider: LLMProvider, prompt_version: str,
                references: list[dict] | None = None) -> Answer:
    feedback, bands = build_feedback(out, feedback_language)
    if references:  # transparency: which library documents informed this feedback
        feedback["references"] = [{"title": r["title"], "source": r.get("source", "")} for r in references]
    voice = isinstance(out, VoiceEvaluationOutput)

    if session is None:
        topic = question.topics[0].name_en if question.topics else "Mixed topics"
        session = PracticeSession(user_id=user.id, part=question.part, title=topic,
                                  group_id=group_id, story_id=story_id)
        db.add(session)
        db.flush()

    answer = Answer(
        session_id=session.id, question_id=question.id, text=out.transcript if voice else text,
        input_mode="voice" if voice else "text",
        overall_band=bands["overall"], fluency_coherence=bands["fluency_coherence"],
        lexical_resource=bands["lexical_resource"], grammar=bands["grammar"],
        pronunciation=bands.get("pronunciation"), feedback=feedback,
        provider=provider.name, model=provider.model, prompt_version=prompt_version,
        target_band=user.target_band,
    )
    db.add(answer)
    db.flush()
    for gi in out.grammar_issues[:15]:
        db.add(GrammarIssue(user_id=user.id, answer_id=answer.id, category=gi.category,
                            original=gi.original, correction=gi.correction, explanation=gi.explanation))
    db.commit()
    db.refresh(answer)
    return answer


def find_references(db: Session, question: Question) -> list[dict]:
    from app.services import knowledge
    query = " ".join([question.text, *question.cue_points, *(t.name_en for t in question.topics)])
    return knowledge.search(db, query, k=3, part=question.part)
