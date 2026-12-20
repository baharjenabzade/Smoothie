"""Step 2 of adding a Cambridge IELTS book to the exam simulator: turn the OCR text into simulator test files.

Usage, from smoothie/backend, after tools/cambridge_ocr.py:
    .venv/Scripts/python ../tools/cambridge_build.py --book 14 --ocr out/ [--tests 1,2] [--audio DIR]

For each test it asks Gemini to rebuild every Listening section, Reading passage and Writing task in the format of
app/seed/papers.py, using the book's own answer key and audio scripts, then checks the result (questions 1-40 all
present once, every answer in the key, valid letters) and writes <book>-<test>.json into the licensed content
folder, next to the Task 1 chart image and the four recordings (copied as <book>-<test>-part<N>.mp3).
A test that fails the check is not written; the problem is printed. Restart the backend to load new tests.

Licensed content: everything written here stays in backend/content/cambridge, which is never committed or deployed.
"""
import argparse
import asyncio
import hashlib
import io
import json
import re
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from google import genai  # noqa: E402
from google.genai import types  # noqa: E402
from PIL import Image  # noqa: E402

from app.core.config import get_settings  # noqa: E402

MODELS = ("gemini-3.8-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite")  # first one with quota left wins

FORMAT = """Simulator format. A part is {"title", "instructions", "groups": [...]} and, for Reading, also
"passage": {"title", "paragraphs": [...]}. A group has one "type":
- "gap": {"type":"gap","title"?:str,"instructions":str,"lines":[str],"answers":{"<n>":[accepted spellings]},
  "explain":{"<n>":str}}. Each gap in "lines" is written [[n]] at its place (n = question number). Keep the
  form/notes/table/flow-chart layout as lines; a table becomes one line per row with cells joined by " | ".
- "choice": {"type":"choice","instructions":str,"questions":[{"n","text","options":[texts without their letter],
  "answer":"A","explain"}]}. For "Choose TWO/THREE letters" make one group with "any_order": true and one question
  per answer box, each with the same text and full options, and the answers spread over the questions.
- "match": {"type":"match","instructions":str,"options":["A  text", ...] or ["i  heading", ...],
  "option_keys":["A",...] or ["i",...],"questions":[{"n","text","answer":key,"explain"}]}. Also for
  "Which paragraph contains..." (options are the paragraph letters, text "Paragraph A"...) and for labelling a map or
  diagram (options are the letters on it; describe the map/diagram in the group "title" in one sentence).
- "tfng" / "ynng": {"type":..., "instructions":str, "questions":[{"n","text","answer":"TRUE"|"FALSE"|"NOT GIVEN"
  (or "YES"|"NO"|"NOT GIVEN"),"explain"}]}.
Rules: copy the exam text exactly (fix only OCR damage: joined or split words, misread characters); never invent or
reword questions. Use the answer key for every answer: gap answers list every accepted form the key gives (words in
brackets are optional: give the forms with and without them; "/" means alternatives). "explain" is one short
sentence in English saying where the answer comes from, quoting a few words of the passage or audio script.
Every question number in the stated range appears exactly once. Answer with JSON only."""


def pages(text: str) -> dict[int, str]:
    return {int(m.group(1)): m.group(2) for m in re.finditer(r"=== Page (\d+) ===\n(.*?)(?=\n=== Page \d+ ===|\Z)", text, re.S)}


def find(pg: dict[int, str], pattern: str, after: int = 0) -> int:
    for n in sorted(pg):
        if n > after and re.search(pattern, pg[n], re.I | re.S):
            return n
    raise LookupError(pattern)


def layout(pg: dict[int, str], test: int) -> dict:
    """Page numbers of one test's sections, its answer key and its audio script."""
    # the first Listening page of each test, in order: it alone says "Part/Section 1 Questions 1-10" (the keys put a
    # comma after the 1). Used when the "Test n" banner is lost in the OCR.
    firsts = [n for n in sorted(pg) if re.search(r"(SECTION|PART)\s*1\s*Questions\s*1\s*[-–]\s*10", pg[n], re.I)]
    try:
        start = find(pg, rf"Test\s*{test}\b.*?LISTENING.*?(SECTION|PART)\s*1")
    except LookupError:
        start = 10 ** 6
    if len(firsts) >= test and firsts[test - 1] < start:
        start = firsts[test - 1]
    reading = find(pg, r"READING\s*PASSAGE\s*1", start)
    writing = find(pg, r"WRITING\s*TASK\s*1", reading)
    end = find(pg, r"SPEAKING|PART\s*1\b", writing)
    # answer keys, found by their layout (headings are often damaged by watermarks): the Listening key page lists
    # "Section 1, Questions 1-10" under TEST n; the Reading key is that page or the next with "Reading Passage 1"
    lkey = [n for n in sorted(pg) if n > end and re.search(rf"TEST\s*{test}\b", pg[n])
            and re.search(r"Section\s*1\s*,?\s*Questions\s*1\s*[-–]\s*10", pg[n], re.I)]
    keys = lkey[:1] or [n for n in sorted(pg) if n > end and re.search(r"answer\s*keys?", pg[n], re.I)
                        and re.search(rf"TEST\s*{test}\b", pg[n]) and re.search(r"LISTENING", pg[n])][:1]
    if keys and not re.search(r"Reading\s*Passage\s*1", pg[keys[0]], re.I) and re.search(r"Reading\s*Passage\s*1", pg.get(keys[0] + 1, ""), re.I):
        keys.append(keys[0] + 1)
    scripts = find(pg, r"(Audio|Tape)\s*scripts", end)  # the transcripts start after the last test
    s0 = find(pg, rf"TEST\s*{test}\b.*?(SECTION|PART)\s*1", scripts - 1)
    try:
        s1 = find(pg, rf"TEST\s*{test + 1}\b.*?(SECTION|PART)\s*1", s0) - 1
    except LookupError:
        s1 = 10 ** 6
    first_key = min((n for n in pg if n > scripts and (re.search(r"Section\s*1\s*,?\s*Questions\s*1\s*[-–]\s*10", pg[n], re.I)
                     or re.search(r"answer\s*keys?", pg[n][:300], re.I))), default=10 ** 6)
    s1 = min(s1, first_key - 1)  # the last test's transcript ends where the keys begin
    passages = [reading, find(pg, r"READING\s*PASSAGE\s*2", reading), find(pg, r"READING\s*PASSAGE\s*3", reading), writing]
    return {"listening": list(range(start, reading)), "passages": [list(range(a, b)) for a, b in zip(passages, passages[1:])],
            "writing": list(range(writing, end)), "key": sorted(keys), "script": list(range(s0, s1 + 1))}


class Builder:
    def __init__(self, cache: Path):
        self.client = genai.Client(api_key=get_settings().gemini_api_key)
        self.cache = cache  # answers kept on disk, so a rerun after a failure doesn't ask (and pay) again
        cache.mkdir(parents=True, exist_ok=True)

    async def ask(self, prompt: str, image: bytes | list[bytes] | None = None, models: tuple[str, ...] = MODELS) -> dict:
        key = prompt.encode() + b"".join(image if isinstance(image, list) else [image or b""])
        h = hashlib.sha256(key + ("|".join(models).encode() if models != MODELS else b"")).hexdigest()[:24]
        f = self.cache / f"{h}.json"
        if f.is_file():
            out = json.loads(f.read_text(encoding="utf-8"))
        else:
            out = await self._ask(prompt, image, models)
            f.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
        return out[0] if isinstance(out, list) and len(out) == 1 and isinstance(out[0], dict) else out  # sometimes wrapped

    async def _ask(self, prompt: str, image: bytes | list[bytes] | None = None, models: tuple[str, ...] = MODELS) -> dict:
        images = image if isinstance(image, list) else [image] if image else []
        contents = [types.Part.from_bytes(data=i, mime_type="image/png") for i in images] + [prompt] if images else prompt
        last = None
        for model in models:
            for _ in range(2):
                try:
                    r = await self.client.aio.models.generate_content(
                        model=model, contents=contents,
                        config=types.GenerateContentConfig(response_mime_type="application/json", temperature=0))
                    if not r.text:
                        raise RuntimeError(f"empty answer ({r.candidates[0].finish_reason if r.candidates else '?'})")
                    return json.loads(r.text)
                except Exception as e:  # quota, overload, a refusal or broken JSON: try again, then the next model
                    last = e
                    if "429" in str(e) or "quota" in str(e).lower():
                        break
                    await asyncio.sleep(3)
        raise RuntimeError(f"Gemini failed: {last}")


def text_of(pg: dict[int, str], nums: list[int]) -> str:
    return "\n\n".join(f"--- page {n} ---\n{pg[n]}" for n in nums)


def nums_of(g: dict) -> list[int]:
    if g.get("type") == "gap":
        return [int(n) for n in re.findall(r"\[\[(\d+)\]\]", " ".join(g.get("lines", [])))]
    return [int(q["n"]) for q in g.get("questions", [])]


def tidy(part: dict, first: int, last: int) -> dict:
    """Question numbers as integers, and only the groups of this section (the model sometimes adds the others).
    Also repairs two common slips: a list instead of one part, and YES/NO questions labelled tfng (or the reverse)."""
    if isinstance(part, list):
        if all(isinstance(x, dict) and "groups" in x for x in part):  # several parts: keep their groups together
            part = {**part[0], "groups": [g for x in part for g in x["groups"]]}
        else:  # a bare list of groups
            part = {"title": "", "instructions": "", "groups": [x for x in part if isinstance(x, dict)]}
    for g in part.get("groups", []):
        # one answer split over two blanks ("[[23]] and [[23]]"): keep a single blank
        seen = set()
        for i, line in enumerate(g.get("lines", [])):
            line = re.sub(r"\[\[(\d+)\]\](\s*(?:and|or|,)\s*)\[\[\1\]\]", r"[[\1]]", line)
            for n in re.findall(r"\[\[(\d+)\]\]", line):
                if n in seen:
                    line = line.replace(f"[[{n}]]", "…", 1) if line.count(f"[[{n}]]") == 1 else line
                seen.add(n)
            g["lines"][i] = line
        for q in g.get("questions", []):
            q["n"] = int(q["n"])
            q["answer"] = str(q.get("answer", "")).strip()
        answers = {q["answer"] for q in g.get("questions", [])}
        if g.get("type") in ("tfng", "ynng") and answers:
            if answers <= {"YES", "NO", "NOT GIVEN"} and answers & {"YES", "NO"}:
                g["type"] = "ynng"
            elif answers <= {"TRUE", "FALSE", "NOT GIVEN"} and answers & {"TRUE", "FALSE"}:
                g["type"] = "tfng"
    part["groups"] = [g for g in part.get("groups", []) if nums_of(g) and all(first <= n <= last for n in nums_of(g))]
    return part


async def ask_part(b: "Builder", prompt: str, first: int, last: int, images: list[bytes]) -> dict:
    """One section, checked; asked again with the problems spelled out if it fails, then once more on the next model
    (answers are cached at temperature 0, so asking the same model the same thing again gives the same answer)."""
    part = tidy(await b.ask(prompt, images), first, last)
    errs = check({"parts": [part]}, first, last)
    for models in (MODELS, MODELS[1:]):
        if not errs:
            break
        fix = (f"\n\nYour previous answer had these problems; fix them:\n" + "\n".join(errs)
               + f"\nEvery question from {first} to {last} must appear exactly once.")
        part = tidy(await b.ask(prompt + fix, images, models), first, last)
        errs = check({"parts": [part]}, first, last)
    return part


def check(section: dict, first: int, last: int) -> list[str]:
    """Problems that would break the simulator or its marking."""
    seen, errs = [], []
    for part in section["parts"]:
        for g in part["groups"]:
            t = g.get("type")
            if t == "gap":
                gaps = [int(n) for n in re.findall(r"\[\[(\d+)\]\]", " ".join(g.get("lines", [])))]
                seen += gaps
                for n in gaps:
                    if not g.get("answers", {}).get(str(n)) or not g.get("explain", {}).get(str(n)):
                        errs.append(f"Q{n}: gap without answer or explanation")
            elif t in ("choice", "match", "tfng", "ynng"):
                keys = g.get("option_keys") or []
                for q in g.get("questions", []):
                    seen.append(int(q["n"]))
                    a = str(q.get("answer", "")).strip()
                    if t == "choice" and (len(a) != 1 or a not in "ABCDEFGHI"[:len(q.get("options", []))]):
                        errs.append(f"Q{q['n']}: answer {a!r} is not one of its options")
                    if t == "match" and a not in keys:
                        errs.append(f"Q{q['n']}: answer {a!r} is not in option_keys")
                    if t == "tfng" and a not in ("TRUE", "FALSE", "NOT GIVEN") or t == "ynng" and a not in ("YES", "NO", "NOT GIVEN"):
                        errs.append(f"Q{q['n']}: answer {a!r} is not valid for {t}")
            else:
                errs.append(f"unknown group type {t!r}")
    want = list(range(first, last + 1))
    if sorted(seen) != want:
        missing = sorted(set(want) - set(seen))
        extra = sorted(n for n in set(seen) if seen.count(n) > 1 or n not in want)
        errs.append(f"questions {first}-{last}: missing {missing}, duplicated or out of range {extra}")
    return errs


async def build_test(b: Builder, pg: dict[int, str], book: int, test: int, ocr_dir: Path, audio: dict[int, Path],
                     in_book: int) -> dict:
    # an edition whose headings the finder can't read (a retyped reprint) gives its pages in c<book>-layout.json:
    # {"<test>": {"listening": [first, last], "passages": [[f, l], [f, l], [f, l]], "writing": [f, l], "key": [f, l], "script": [f, l]}}
    manual = ocr_dir / f"c{book}-layout.json"
    if manual.is_file():
        span = lambda r: list(range(r[0], r[1] + 1))
        t = json.loads(manual.read_text(encoding="utf-8"))[str(in_book)]
        lay = {k: [span(r) for r in v] if k == "passages" else span(v) for k, v in t.items()}
    else:
        lay = layout(pg, in_book)
    key = text_of(pg, lay["key"])
    # the answer-key pages as images: the answers are read from these (OCR misreads roman numerals such as iii/ii)
    key_png = [(ocr_dir / f"c{book}-key{n}.png").read_bytes() for n in lay["key"] if (ocr_dir / f"c{book}-key{n}.png").is_file()]
    key_note = ("\nThe attached images are the answer-key pages: take every answer from the images (the OCR text of the"
                " key can be wrong).") if key_png else ""
    script = text_of(pg, lay["script"])
    name = f"{book}-{test}"

    async def listening_part(i: int) -> dict:
        prompt = (f"{FORMAT}\n\nBuild Listening Section {i} (questions {10 * i - 9}-{10 * i}) of Test {in_book} as one part:"
                  f' {{"title": "Part {i}", "instructions": "Questions {10 * i - 9}–{10 * i}", "groups": [...]}}.'
                  f"\n\nTHE QUESTION PAGES (OCR):\n{text_of(pg, lay['listening'])}\n\nANSWER KEY (OCR; use Test {in_book}"
                  f" Listening only):\n{key}\n\nAUDIO SCRIPT (OCR, for the explanations):\n{script}")
        part = await ask_part(b, prompt + key_note, 10 * i - 9, 10 * i, key_png)
        if i in audio:
            part["audio"] = f"{name}-part{i}{audio[i].suffix}"
        return part

    async def reading_part(i: int) -> dict:
        first, last = ((1, 13), (14, 26), (27, 40))[i - 1]
        prompt = (f"{FORMAT}\n\nBuild Reading Passage {i} (questions {first}-{last}) of Test {in_book} as one part:"
                  f' {{"title": "Part {i}", "instructions": "You should spend about 20 minutes on Questions {first}–{last},'
                  f' which are based on Reading Passage {i}.", "passage": {{"title": ..., "paragraphs": [...]}}, "groups": [...]}}.'
                  " Put the whole passage text in paragraphs, in order, one string per paragraph; if paragraphs are"
                  ' lettered, start each with its letter ("A  ...").'
                  f"\n\nTHE PAGES (OCR):\n{text_of(pg, lay['passages'][i - 1])}\n\nANSWER KEY (OCR; use Test {in_book}"
                  f" Reading only):\n{key}")
        try:
            part = await ask_part(b, prompt + key_note, first, last, key_png)
            if part.get("groups") and part.get("passage", {}).get("paragraphs"):
                return part
        except RuntimeError:  # e.g. a RECITATION refusal of the long passage
            pass
        return await reading_split(i, first, last)

    async def reading_split(i: int, first: int, last: int) -> dict:
        """The fallback for a passage the model won't return whole: the questions in one call, the passage a page at a
        time (short answers get past RECITATION refusals), and the raw OCR text for any page it still refuses."""
        pages_ = lay["passages"][i - 1]
        q_prompt = (f"{FORMAT}\n\nBuild ONLY the questions of Reading Passage {i} (questions {first}-{last}) of Test {in_book}:"
                    f' {{"title": "Part {i}", "instructions": "You should spend about 20 minutes on Questions {first}–{last},'
                    f' which are based on Reading Passage {i}.", "groups": [...]}}. Do not include the passage text.'
                    f"\n\nTHE PAGES (OCR):\n{text_of(pg, pages_)}\n\nANSWER KEY (OCR; use Test {in_book} Reading only):\n{key}")
        part = await ask_part(b, q_prompt + key_note, first, last, key_png)
        title, paras = None, []
        for n in pages_:
            try:
                got = await b.ask("This OCR text is one page of an IELTS reading test. Return {\"title\": the passage title if"
                                  " this page shows it, else null, \"paragraphs\": [the passage text on this page only, one string"
                                  " per paragraph, OCR damage fixed; leave out question pages, instructions and page furniture;"
                                  " lettered paragraphs start with their letter]}. JSON only.\n\n" + pg[n])
                title = title or got.get("title")
                paras += [x for x in got.get("paragraphs", []) if isinstance(x, str) and x.strip()]
            except RuntimeError:
                if not re.search(r"Questions\s*\d", pg[n]):  # a passage page it refuses: keep the OCR text
                    paras.append(" ".join(pg[n].split("\n")[1:]))
        part["passage"] = {"title": title or f"Reading Passage {i}", "paragraphs": paras}
        return part

    async def writing() -> dict:
        w = await b.ask(
            'From these exam pages, give {"task1": the full Task 1 instructions and question text, "task2": the full'
            ' Task 2 instructions and topic}, copied exactly (fix only OCR damage). JSON only.\n\n' + text_of(pg, lay["writing"]))
        tasks = [{"task": 1, "prompt": w["task1"]}, {"task": 2, "prompt": w["task2"]}]
        png = next((ocr_dir / f"c{book}-p{n}.png" for n in lay["writing"] if (ocr_dir / f"c{book}-p{n}.png").is_file()), None)
        if png:
            img = Image.open(png)
            buf = io.BytesIO(); img.save(buf, "PNG")
            v = await b.ask(
                'This exam page has a Writing Task 1 visual (chart, graph, table, map, diagram or process). Give'
                ' {"box": [ymin, xmin, ymax, xmax] of the visual only (with its own title, labels and key, but not the'
                ' task instructions above it), as integers on a 0-1000 scale, "description": the visual described as'
                ' data in plain text: its type, title, axes or labels, every figure or stage, so someone who cannot see'
                ' it can answer the task}. JSON only.', buf.getvalue())
            if isinstance(v, list):  # several visuals (a chart and a table, say): one box around them all
                parts = [x for x in v if isinstance(x, dict)]
                boxes = [x.get("box") or x.get("box_2d") or x.get("bbox") for x in parts]
                boxes = [bx for bx in boxes if isinstance(bx, list) and len(bx) == 4]
                v = {"description": "\n\n".join(str(x.get("description", "")) for x in parts),
                     "box": [min(bx[0] for bx in boxes), min(bx[1] for bx in boxes), max(bx[2] for bx in boxes), max(bx[3] for bx in boxes)]
                     if boxes else None}
            box = v.get("box") or v.get("box_2d") or v.get("bbox")
            if isinstance(box, dict):
                box = [box.get(k) for k in ("ymin", "xmin", "ymax", "xmax")]
            tasks[0]["image_description"] = v.get("description", "")
            if box and len(box) == 4 and all(isinstance(x, (int, float)) for x in box):
                y0, x0, y1, x1 = (int(x) for x in box)
                W, H = img.size
                pad = 12
                tasks[0]["image"] = f"{name}-task1.png"
                tasks[0]["_crop"] = img.crop((max(0, x0 * W // 1000 - pad), max(0, y0 * H // 1000 - pad),
                                              min(W, x1 * W // 1000 + pad), min(H, y1 * H // 1000 + pad)))
            else:
                print(f"{name}: no chart position from Gemini ({list(v)}); Task 1 keeps only its description")
        return {"minutes": 60, "tasks": tasks}

    # a Listening test without all four recordings can't be taken: build Reading and Writing only
    lp = await asyncio.gather(*(listening_part(i) for i in (1, 2, 3, 4))) if len(audio) == 4 else None
    rp = await asyncio.gather(*(reading_part(i) for i in (1, 2, 3)))
    wr = await writing()
    return {**({"listening": {"minutes": 30, "parts": lp}} if lp else {}), "reading": {"minutes": 60, "parts": rp}, "writing": wr}


def audio_files(folder: Path | None, test: int) -> dict[int, Path]:
    """The four recordings of a test, whatever the publisher called them: the last two numbers in the file name are
    the test and the section (C14T1S1, IELTS 10 Test 1 Section 1, IELTS13_Test1_01, Task 1 - 01, Test 5 Section 1)."""
    if not folder or not folder.is_dir():
        return {}
    found = {}
    for f in folder.rglob("*"):
        if f.suffix.lower() not in (".mp3", ".m4a", ".wav") or "__MACOSX" in f.parts:
            continue
        nums = [int(n) for n in re.findall(r"\d+", f.stem)]
        if len(nums) >= 2 and nums[-2] == test and 1 <= nums[-1] <= 4:
            found[nums[-1]] = f
    return found


async def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--book", type=int, required=True)
    ap.add_argument("--ocr", type=Path, required=True, help="folder written by cambridge_ocr.py")
    ap.add_argument("--tests", default="1,2,3,4")
    ap.add_argument("--audio", type=Path, help="folder with the book's recordings")
    ap.add_argument("--first", type=int, default=1, help="the book's own number for its first test (Cambridge 12 Academic: 5)")
    a = ap.parse_args()
    out = Path(get_settings().cambridge_dir)
    pg = pages((a.ocr / f"c{a.book}.txt").read_text(encoding="utf-8"))
    b = Builder(a.ocr / "cache")
    for test in (int(t) for t in a.tests.split(",")):
        name = f"{a.book}-{test}"
        in_book = test + a.first - 1  # how the book numbers this test
        audio = audio_files(a.audio, in_book)
        try:
            data = await build_test(b, pg, a.book, test, a.ocr, audio, in_book)
        except Exception as e:
            import traceback; traceback.print_exc(limit=-6)
            print(f"{name}: FAILED to build: {e}")
            continue
        errs = (check(data["listening"], 1, 40) if "listening" in data else []) + check(data["reading"], 1, 40)
        if errs:
            (a.ocr / f"{name}.rejected.json").write_text(json.dumps(
                {**data, "writing": {**data["writing"], "tasks": [{k: v for k, v in t.items() if k != "_crop"} for t in data["writing"]["tasks"]]}},
                ensure_ascii=False, indent=1), encoding="utf-8")
            print(f"{name}: NOT written, {len(errs)} problems:\n  " + "\n  ".join(errs))
            continue
        if "listening" not in data:
            print(f"{name}: only {len(audio)} of 4 recordings found, so Listening is left out")
        for t in data["writing"]["tasks"]:
            crop = t.pop("_crop", None)
            if crop:
                crop.save(out / t["image"])
        for i, f in audio.items():
            shutil.copyfile(f, out / f"{name}-part{i}{f.suffix}")
        (out / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{name}: written ({len(audio)} recordings{', chart image' if any('image' in t for t in data['writing']['tasks']) else ''})")


if __name__ == "__main__":
    asyncio.run(main())
