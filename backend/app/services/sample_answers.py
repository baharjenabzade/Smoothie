"""Write a sample answer at a chosen band, then have a separate examiner pass score it.

If the checked band misses the target by more than half a band, write it once more with that feedback.
"""
from app.ai import prompts
from app.ai.provider import LLMProvider
from app.ai.schemas import BandCheckOutput
from app.services.bands import clean_band, round_half

BANDS = [b / 2 for b in range(10, 19)]  # 5.0 .. 9.0


async def check_band(provider: LLMProvider, *, part: int, question: str, text: str) -> dict:
    out = await provider.generate(system=prompts.BAND_CHECK_SYSTEM,
                                  prompt=prompts.band_check_prompt(part=part, question=question, text=text.replace("**", "")
                                                                   .replace("[[", "").replace("]]", "")),
                                  schema=BandCheckOutput, temperature=0.1)
    scores = [clean_band(v) for v in (out.fluency_coherence, out.lexical_resource, out.grammar)]
    if any(s is None for s in scores):
        return {"overall": None, "note": ""}
    return {"overall": round_half(sum(scores) / 3), "fluency_coherence": scores[0], "lexical_resource": scores[1],
            "grammar": scores[2], "note": out.note}


async def write_checked(provider: LLMProvider, band: float, write, *, part: int, question: str, text_of) -> tuple:
    """write(retry_note) -> model output; text_of(output) -> answer text. Returns (output, check)."""
    out = await write("")
    check = await check_band(provider, part=part, question=question, text=text_of(out))
    if check["overall"] is not None and abs(check["overall"] - band) > 0.5:
        direction = "higher" if check["overall"] < band else "lower"
        note = (f"\nA previous draft was scored {check['overall']} by an examiner ({check['note']}). "
                f"Aim {direction}, exactly at band {band}.")
        out = await write(note)
        check = await check_band(provider, part=part, question=question, text=text_of(out))
    return out, check
