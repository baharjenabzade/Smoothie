"""Learner highlights on a text: character ranges tagged with a kind (collocation, grammar, linking, idiom)."""


def clean_highlights(items, n: int) -> list[dict]:
    """Clip ranges to a text of length n, drop empty ones, resolve overlaps in favour of the later range, sort."""
    clean: list[dict] = []
    for h in items:
        start, end = min(h.start, n), min(h.end, n)
        if end <= start:
            continue
        kept = []
        for c in clean:                          # trim earlier ranges that the new one covers
            if c["end"] <= start or c["start"] >= end:
                kept.append(c)
                continue
            if c["start"] < start:
                kept.append({**c, "end": start})
            if c["end"] > end:
                kept.append({**c, "start": end})
        clean = kept + [{"start": start, "end": end, "kind": h.kind}]
    return sorted(clean, key=lambda x: x["start"])
