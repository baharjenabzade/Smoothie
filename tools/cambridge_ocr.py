"""Step 1 of adding a Cambridge IELTS book to the exam simulator: read a scanned book PDF with local OCR.

The licensed books are scans with no text layer, and Gemini refuses to transcribe them, so this runs RapidOCR on
your own computer. It writes:
  <out>/c<book>.txt          the text of every page, with '=== Page N ===' markers
  <out>/c<book>-p<N>.png     every page with a Writing Task 1 on it, for the chart image (step 2 crops it)
  <out>/c<book>-key<N>.png   every answer-key page (OCR misreads roman numerals; step 2 reads these images too)

With --images-only it writes just the images, using a <out>/c<book>.txt made earlier.

It needs its own small environment (the OCR models are large, so they are not in the backend's requirements):
    python -m venv ocrenv
    ocrenv/Scripts/python -m pip install rapidocr-onnxruntime pypdfium2 wordninja
    ocrenv/Scripts/python tools/cambridge_ocr.py backend/content/cambridge/src/Cambridge-IELTS-14-Academic.pdf 14 out/

Nothing it writes may go into git or the public Space: it is licensed content.
"""
import re
import sys
from pathlib import Path

import numpy as np
import pypdfium2 as pdfium
import wordninja
from rapidocr_onnxruntime import RapidOCR


def lines_of(result) -> list[str]:
    """OCR boxes grouped into lines by their vertical centre, left to right."""
    boxes = sorted(((sum(p[1] for p in b) / 4, b[0][0], max(p[1] for p in b) - min(p[1] for p in b), t)
                    for b, t, c in (result or []) if c > .3))
    rows: list[list] = []
    for yc, x, h, t in boxes:
        if rows and abs(yc - rows[-1][0]) < h * .5:
            rows[-1][1].append((x, t))
        else:
            rows.append([yc, [(x, t)]])
    return [" ".join(t for _, t in sorted(r[1])) for r in rows]


def respace(line: str) -> str:
    """The OCR often drops spaces ('Thisisananswer'); split long glued words back into words."""
    line = re.sub(r"([.,;:!?])(?=[A-Za-z])", r"\1 ", line)
    line = re.sub(r"(?<=[A-Za-z])(?=\d)|(?<=\d)(?=[A-Za-z])", " ", line)
    out = []
    for tok in line.split(" "):
        m = re.match(r"^([^A-Za-z]*)([A-Za-z][A-Za-z']*[A-Za-z])([^A-Za-z]*)$", tok)
        if m and len(m.group(2)) >= 9 and not m.group(2).isupper():
            parts = wordninja.split(m.group(2))
            if len(parts) > 1:
                word = " ".join(parts)
                tok = m.group(1) + (word[0].upper() + word[1:] if m.group(2)[0].isupper() else word) + m.group(3)
        out.append(tok)
    return " ".join(out)


def save_images(img, text: str, n: int, book: str, out_dir: Path) -> None:
    if re.search(r"WRITING\s*TASK\s*1", text) and re.search(r"150\s*words", text) and "SAMPLE" not in text.upper():
        img.save(out_dir / f"c{book}-p{n}.png")
    if re.search(r"answer\s*keys?", text, re.I) and re.search(r"LISTENING|READING", text):
        img.save(out_dir / f"c{book}-key{n}.png")


def main(pdf: str, book: str, out: str, images_only: bool = False) -> None:
    out_dir = Path(out)
    out_dir.mkdir(parents=True, exist_ok=True)
    doc = pdfium.PdfDocument(pdf)
    if images_only:
        done = Path(out_dir / f"c{book}.txt").read_text(encoding="utf-8")
        for m in re.finditer(r"=== Page (\d+) ===\n(.*?)(?=\n=== Page \d+ ===|\Z)", done, re.S):
            n, text = int(m.group(1)), m.group(2)
            if re.search(r"WRITING\s*TASK\s*1|answer\s*keys?", text, re.I):
                save_images(doc[n - 1].render(scale=2).to_pil().convert("RGB"), text, n, book, out_dir)
        return
    ocr, pages = RapidOCR(), []
    for i in range(len(doc)):
        img = doc[i].render(scale=3).to_pil().convert("RGB")
        res, _ = ocr(np.array(img))
        text = "\n".join(respace(l) for l in lines_of(res))
        pages.append(f"=== Page {i + 1} ===\n{text}")
        save_images(img, text, i + 1, book, out_dir)
        print(f"page {i + 1}/{len(doc)}", flush=True)
    (out_dir / f"c{book}.txt").write_text("\n\n".join(pages), encoding="utf-8")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--images-only"]
    if len(args) != 3:
        sys.exit(__doc__)
    main(*args, images_only="--images-only" in sys.argv)
