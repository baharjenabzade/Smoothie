import math


def round_half(x: float) -> float:
    """Round to the nearest 0.5, halves rounding up (IELTS-style)."""
    return math.floor(x * 2 + 0.5) / 2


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
