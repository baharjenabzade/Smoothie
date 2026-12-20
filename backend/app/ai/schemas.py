"""Structured output schemas the model must return.

Kept deliberately simple (no defaults, no numeric constraints) so they translate cleanly to the
Gemini response_schema format. Ranges are validated server-side in app.services.evaluation.
"""
from typing import Literal

from pydantic import BaseModel

GrammarCategory = Literal[
    "verb_tense",
    "articles",
    "subject_verb_agreement",
    "prepositions",
    "sentence_fragments",
    "word_choice",
    "repetition",
    "idea_development",
    "linking_coherence",
    "other",
]

VocabType = Literal["word", "collocation", "idiom", "phrasal_verb", "expression"]


class CriterionFeedback(BaseModel):
    band: float
    comment: str


class Correction(BaseModel):
    original: str
    corrected: str
    explanation: str
    natural_alternative: str


class GrammarIssueOut(BaseModel):
    category: GrammarCategory
    original: str
    correction: str
    explanation: str


class VocabularyUpgrade(BaseModel):
    original: str
    original_level: Literal["A1", "A2", "B1", "B2", "C1", "C2"]  # CEFR level of the learner's own word
    upgrade: str
    level: Literal["A1", "A2", "B1", "B2", "C1", "C2"]  # CEFR level of the suggested word or phrase
    type: VocabType
    meaning: str
    example: str


class WordLevel(BaseModel):
    word: str
    level: Literal["A1", "A2", "B1", "B2", "C1", "C2"]


class LexicalProfile(BaseModel):
    """The CEFR level of the vocabulary the learner actually used, and what the next level needs."""
    level: Literal["A1", "A2", "B1", "B2", "C1", "C2"]
    next_level: Literal["A1", "A2", "B1", "B2", "C1", "C2"]
    summary: str
    words: list[WordLevel]


class EvaluationOutput(BaseModel):
    # Field order is the order the model writes in: evidence (errors, vocabulary level) first, bands after it,
    # so the bands follow from the analysis instead of a first impression.
    is_relevant: bool
    corrections: list[Correction]
    grammar_issues: list[GrammarIssueOut]
    lexical_profile: LexicalProfile
    fluency_coherence: CriterionFeedback
    lexical_resource: CriterionFeedback
    grammar: CriterionFeedback
    strengths: list[str]
    priorities: list[str]
    vocabulary_upgrades: list[VocabularyUpgrade]
    model_answer: str
    follow_up_questions: list[str]
    limitations: str


class StoryAdaptationOutput(BaseModel):
    adapted_answer: str
    details_used: list[str]
    details_not_fitting: list[str]
    missing_information_questions: list[str]
    tips: list[str]


class StoryLanguage(BaseModel):
    phrase: str
    kind: Literal["collocation", "grammar", "linking", "idiom"]
    note: str


class StorySuggestion(BaseModel):
    original: str
    suggestion: str
    why: str
    kind: Literal["grammar", "vocabulary", "collocation", "detail"]


class StoryPolishOutput(BaseModel):
    """A check of the learner's own story: the good language they used, edits they can take or leave, and a rewrite."""
    used_language: list[StoryLanguage]
    suggestions: list[StorySuggestion]
    improved: str
    tips: list[str]


CEFR = Literal["A1", "A2", "B1", "B2", "C1", "C2"]


class GeneratedVocabItem(BaseModel):
    term: str
    type: VocabType
    level: CEFR
    meaning: str
    example: str
    usage_note: str
    synonyms: list[str]
    common_mistakes: str


class VocabularyGenerationOutput(BaseModel):
    items: list[GeneratedVocabItem]


class TermLevel(BaseModel):
    term: str
    level: CEFR


class TermLevelsOutput(BaseModel):
    items: list[TermLevel]


class WordFamilyMember(BaseModel):
    word: str
    pos: Literal["noun", "verb", "adjective", "adverb"]
    level: CEFR


class DictionaryEnrichment(BaseModel):
    level: CEFR
    entry_type: VocabType
    is_collocation: bool
    meaning: str
    collocations: list[str]
    speaking_example: str
    usage_register: str
    word_family: list[WordFamilyMember] = []


class PronunciationIssue(BaseModel):
    word: str
    issue: str
    tip: str


class VoiceEvaluationOutput(EvaluationOutput):
    transcript: str
    pronunciation: CriterionFeedback
    pronunciation_issues: list[PronunciationIssue]


class PartComment(BaseModel):
    part: int
    comment: str


class MockTestOutput(BaseModel):
    """One holistic grade for a whole speaking test (all recorded answers together)."""
    is_relevant: bool
    transcripts: list[str]
    fluency_coherence: CriterionFeedback
    lexical_resource: CriterionFeedback
    grammar: CriterionFeedback
    pronunciation: CriterionFeedback
    part_comments: list[PartComment]
    examiner_summary: str
    strengths: list[str]
    priorities: list[str]
    corrections: list[Correction]
    vocabulary_upgrades: list[VocabularyUpgrade]
    pronunciation_issues: list[PronunciationIssue]
    limitations: str


class KeyPhrase(BaseModel):
    phrase: str
    meaning: str


class MemorableSampleOutput(BaseModel):
    answer: str
    memory_hook: str
    key_phrases: list[KeyPhrase]
    also_fits: list[str]
    gaps: list[str]


class CriterionHow(BaseModel):
    criterion: Literal["fluency_coherence", "lexical_resource", "grammar"]
    how: str


class ModelAnswerOutput(BaseModel):
    model_answer: str
    criteria: list[CriterionHow]


class BandCheckOutput(BaseModel):
    fluency_coherence: float
    lexical_resource: float
    grammar: float
    note: str


class ParagraphNote(BaseModel):
    paragraph: int
    comment: str


class WritingEvaluationOutput(BaseModel):
    """IELTS Academic Writing marking. task_response is Task Achievement for Task 1 and Task Response for Task 2."""
    is_relevant: bool
    task_response: CriterionFeedback
    coherence_cohesion: CriterionFeedback
    lexical_resource: CriterionFeedback
    grammar: CriterionFeedback
    examiner_summary: str
    strengths: list[str]
    priorities: list[str]
    corrections: list[Correction]
    grammar_issues: list[GrammarIssueOut]
    paragraph_notes: list[ParagraphNote]
    vocabulary_upgrades: list[VocabularyUpgrade]
    lexical_profile: LexicalProfile
    model_answer: str
    limitations: str


class CoachFocus(BaseModel):
    skill: Literal["speaking", "writing", "reading", "listening"]
    title: str
    why: str
    practice: str


class CoachDay(BaseModel):
    day: int
    skill: Literal["speaking", "writing", "reading", "listening", "grammar", "vocabulary"]
    task: str
    minutes: int
    focus: int  # which focus item (1-3) this day works on


class CoachOutput(BaseModel):
    """The AI coach: what the learner's own data says, three things to practise, and a 7-day plan built on them."""
    summary: str
    focus: list[CoachFocus]
    plan: list[CoachDay]
