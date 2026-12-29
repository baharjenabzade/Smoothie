"""Measured speaking numbers for a recorded answer.

Duration and pauses are measured in the browser while recording (silence detection on the microphone level);
words and fillers come from the AI transcript, which keeps hesitations such as "um" and "uh".
These are facts about the recording, not judgements, so learners can watch them change over time.
"""
import re

# hesitation sounds and the most common empty fillers in spoken English
_HESITATION = re.compile(r"\b(?:um+|uh+|erm+|er+|ah+|hmm+|mm+)\b", re.I)
_PHRASES = re.compile(r"\b(?:you know|i mean|sort of|kind of)\b", re.I)
_LIKE = re.compile(r"(?:^|[,.;!?]\s*)like\s*,", re.I)  # "like" used as a pause: ", like," / "Like, ..."


def count_fillers(transcript: str) -> int:
    t = transcript or ""
    return len(_HESITATION.findall(t)) + len(_PHRASES.findall(t)) + len(_LIKE.findall(t))


def measured_note(duration_seconds: float | None, pauses: int | None, long_pauses: int | None) -> str:
    """What the browser measured, for the examiner's prompt: hearing alone, the model guesses at length and silence."""
    if not duration_seconds or not 3 <= duration_seconds <= 600:
        return ""
    facts = [f"{round(duration_seconds)} seconds long"]
    if pauses is not None and long_pauses is not None and 0 <= long_pauses <= pauses <= 500:
        facts.append(f"{pauses} silences of 0.7 seconds or more between words, {long_pauses} of them 2 seconds or longer")
    return ("\n\nMeasured from the recording: " + "; ".join(facts) + ". Use this with your transcript to judge speaking rate and "
            "hesitation in Fluency and Coherence. If it clearly contradicts what you hear, trust the audio.")


def speaking_metrics(transcript: str, duration_seconds: float | None, pauses: int | None,
                     long_pauses: int | None) -> dict | None:
    # hesitation sounds are not words: counting them would reward "um"s with a higher speaking rate
    words = sum(1 for w in re.findall(r"[A-Za-z']+", transcript or "") if not _HESITATION.fullmatch(w))
    if not words:
        return None
    out: dict = {"words": words, "fillers": count_fillers(transcript)}
    if duration_seconds and 3 <= duration_seconds <= 600:
        out["duration_seconds"] = round(float(duration_seconds), 1)
        out["wpm"] = round(words / (duration_seconds / 60))
    if pauses is not None and 0 <= pauses <= 500:
        out["pauses"] = int(pauses)
    if long_pauses is not None and 0 <= long_pauses <= 500:
        out["long_pauses"] = int(long_pauses)
    return out
