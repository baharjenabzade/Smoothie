import math


def round_half(x: float) -> float:
    """Round to the nearest 0.5, halves rounding up (IELTS-style)."""
    return math.floor(x * 2 + 0.5) / 2


def floor_half(x: float) -> float:
    """Round down to the half band below. A skill band (Speaking, Writing) is the criteria average rounded down."""
    return math.floor(x * 2 + 1e-9) / 2


def clean_criterion(value: float) -> float | None:
    """A criterion band (e.g. Lexical Resource) is a whole number in IELTS. Validate a model-supplied band (0-9)
    and round it DOWN to the whole band, so a hesitant "7.5" counts as 7. None if invalid."""
    v = clean_band(value)
    return None if v is None else float(math.floor(v))


def writing_criterion(value: float) -> float | None:
    """A Writing criterion band as a whole number. The marker says 6.5 when a script is between bands; tested against
    examiner-marked scripts it still marks low, so a half goes UP (Speaking stays on the safe side: clean_criterion)."""
    v = clean_band(value)
    return None if v is None else float(math.floor(v + 0.5))


def clean_band(value: float) -> float | None:
    """Validate a model-supplied band (0-9) and snap it to a 0.5 step. None if invalid."""
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(v) or v < 0 or v > 9:
        return None
    return round_half(v)


def mean_or_none(values: list[float]) -> float | None:
    return sum(values) / len(values) if values else None
