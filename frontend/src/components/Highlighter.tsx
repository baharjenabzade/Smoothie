import { Eraser, Highlighter as PenIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import { useI18n, type Key } from "../lib/i18n";
import type { Highlight, HighlightKind } from "../lib/types";

/*
 * Marker-pen highlighting for model answers.
 * Pick a pen (collocation = yellow, grammar = coral, linking = violet, idiom = mint), then select words: the selection
 * snaps to whole words and is painted with a quick marker stroke. The eraser removes marks. Highlights are character
 * ranges over the model answer, saved with the Save button and shown read-only when reviewing.
 * "Highlights only" dims everything else, and the summary lists what was marked under each colour.
 */

export const HL_KINDS: HighlightKind[] = ["collocation", "grammar", "linking", "idiom"];
type Pen = HighlightKind | "erase" | null;

/** Insert a range; anything it overlaps is trimmed (kind null = erase). Result is sorted and non-overlapping. */
export function applyRange(list: Highlight[], start: number, end: number, kind: HighlightKind | null): Highlight[] {
  const out: Highlight[] = [];
  for (const h of list) {
    if (h.end <= start || h.start >= end) { out.push(h); continue; }
    if (h.start < start) out.push({ ...h, end: start });
    if (h.end > end) out.push({ ...h, start: end });
  }
  if (kind) out.push({ start, end, kind });
  return out.sort((a, b) => a.start - b.start);
}

function segments(text: string, hl: Highlight[]) {
  const segs: { text: string; h: Highlight | null }[] = [];
  let pos = 0;
  for (const h of [...hl].sort((a, b) => a.start - b.start)) {
    if (h.start > pos) segs.push({ text: text.slice(pos, h.start), h: null });
    segs.push({ text: text.slice(h.start, h.end), h });
    pos = h.end;
  }
  if (pos < text.length) segs.push({ text: text.slice(pos), h: null });
  return segs;
}

const isWord = (c: string | undefined) => !!c && /[\p{L}\p{N}'’-]/u.test(c);

function offsetsIn(root: HTMLElement, text: string): [number, number] | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const r = sel.getRangeAt(0);
  if (!root.contains(r.startContainer) || !root.contains(r.endContainer)) return null;
  const pre = document.createRange();
  pre.selectNodeContents(root);
  pre.setEnd(r.startContainer, r.startOffset);
  let start = pre.toString().length;
  let end = start + r.toString().length;
  // snap to whole words, then trim spaces
  while (start > 0 && isWord(text[start - 1]) && isWord(text[start])) start--;
  while (end < text.length && isWord(text[end - 1]) && isWord(text[end])) end++;
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  return end > start ? [start, end] : null;
}

export function HighlightedText({ text, highlights, onlyMarks = false, fresh, onMarkClick, textRef, noLookup }: {
  text: string; highlights: Highlight[]; onlyMarks?: boolean; fresh?: string | null;
  onMarkClick?: (h: Highlight) => void; textRef?: React.Ref<HTMLParagraphElement>; noLookup?: boolean;
}) {
  const { t } = useI18n();
  return (
    <p ref={textRef} className={`hl-text en ${onlyMarks ? "is-only" : ""}`} data-no-lookup={noLookup || undefined}>
      {segments(text, highlights).map((s, i) => s.h ? (
        <mark key={i} className={`hl hl-${s.h.kind} ${fresh === `${s.h.start}-${s.h.end}` ? "is-new" : ""}`}
          title={t(`hl.kind.${s.h.kind}` as Key)} onClick={onMarkClick ? () => onMarkClick(s.h!) : undefined}>{s.text}</mark>
      ) : <span key={i}>{s.text}</span>)}
    </p>
  );
}

export function HighlightSummary({ text, highlights }: { text: string; highlights: Highlight[] }) {
  const { t } = useI18n();
  const groups = HL_KINDS.map((k) => ({ k, items: highlights.filter((h) => h.kind === k).map((h) => text.slice(h.start, h.end)) })).filter((g) => g.items.length);
  if (!groups.length) return null;
  return (
    <dl className="hl-summary">
      {groups.map(({ k, items }) => (
        <div key={k} className="hl-sum-row">
          <dt><span className={`hl-swatch hl-${k}`} aria-hidden="true" />{t(`hl.kind.${k}` as Key)}</dt>
          <dd>{items.map((x, i) => <span key={i} className="hl-chip en">{x}</span>)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Unsaved marks by model answer, so leaving the page and coming back does not lose them (until the tab closes). */
const drafts = new Map<string, Highlight[]>();

export function ModelHighlighter({ answerId, text, initial, onSave, onCount }: {
  answerId: number; text: string; initial: Highlight[];
  /** where highlights are saved; speaking answers by default */
  onSave?: (id: number, highlights: Highlight[]) => Promise<unknown>;
  /** told how many marks there are now, saved or not */
  onCount?: (n: number) => void;
}) {
  const persist = onSave ?? api.saveHighlights;
  const { t, fmt } = useI18n();
  const [hl, setHl] = useState<Highlight[]>(() => drafts.get(`${answerId}:${text}`) ?? initial);
  const [saved, setSaved] = useState<Highlight[]>(initial);
  const [pen, setPen] = useState<Pen>(null);
  const [only, setOnly] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const textRef = useRef<HTMLParagraphElement>(null);
  const latest = useRef(hl);
  latest.current = hl;
  const dirty = JSON.stringify(hl) !== JSON.stringify(saved);

  const save = async () => {
    const sent = hl;
    setStatus("saving");
    try { await persist(answerId, sent); setSaved(sent); setStatus("saved"); }
    catch { setStatus("error"); }
  };

  useEffect(() => { onCount?.(hl.length); }, [hl, onCount]);
  useEffect(() => {
    if (!dirty) { drafts.delete(`${answerId}:${text}`); return; }
    drafts.set(`${answerId}:${text}`, hl);
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, hl, text]);

  const change = (next: Highlight[], newKey: string | null) => { setHl(next); setFresh(newKey); setStatus((s) => (s === "saving" ? s : "idle")); };

  const applySelection = useCallback(() => {
    if (!pen || !textRef.current) return;
    const r = offsetsIn(textRef.current, text);
    if (!r) return;
    const [s, e] = r;
    change(applyRange(latest.current, s, e, pen === "erase" ? null : pen), pen === "erase" ? null : `${s}-${e}`);
    window.getSelection()?.removeAllRanges();
  }, [pen, text]);

  const counts = useMemo(() => Object.fromEntries(HL_KINDS.map((k) => [k, hl.filter((h) => h.kind === k).length])), [hl]);

  return (
    <div className="hl-wrap">
      <div className="hl-tools" role="toolbar" aria-label={t("hl.pens")}>
        <span className="hl-tools-k"><PenIcon aria-hidden="true" />{t("hl.pens")}</span>
        {HL_KINDS.map((k) => (
          <button key={k} type="button" className={`hl-pen hl-pen-${k}`} aria-pressed={pen === k} onClick={() => setPen(pen === k ? null : k)}>
            <span className={`hl-swatch hl-${k}`} aria-hidden="true" />{t(`hl.kind.${k}` as Key)}
            {counts[k] > 0 && <span className="hl-count">{fmt.num(counts[k])}</span>}
          </button>
        ))}
        <button type="button" className="hl-pen hl-pen-erase" aria-pressed={pen === "erase"} onClick={() => setPen(pen === "erase" ? null : "erase")} disabled={!hl.length && pen !== "erase"}>
          <Eraser aria-hidden="true" />{t("hl.eraser")}
        </button>
        <label className="hl-only">
          <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} disabled={!hl.length} />{t("hl.onlyHighlights")}
        </label>
      </div>

      <div className={`hl-canvas ${pen ? `is-pen is-pen-${pen}` : ""}`} onPointerUp={applySelection}
        onKeyUp={(e) => { if (e.shiftKey) applySelection(); }}>
        <HighlightedText text={text} highlights={hl} onlyMarks={only} fresh={fresh} textRef={textRef} noLookup={!!pen}
          onMarkClick={pen === "erase" ? (h) => change(hl.filter((x) => x !== h), null) : undefined} />
      </div>

      <div className="hl-foot">
        <span className="subtle">{pen ? (pen === "erase" ? t("hl.eraseHint") : t("hl.hint")) : t("hl.pickHint")}</span>
        {pen && pen !== "erase" && <button type="button" className="btn btn-quiet btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={applySelection}>{t("hl.apply")}</button>}
        <span className={`hl-status is-${status}`} aria-live="polite">
          {status === "saving" ? t("hl.saving") : status === "error" ? t("hl.saveFailed") : dirty ? t("hl.unsaved") : status === "saved" ? t("hl.saved") : ""}
        </span>
        {(dirty || hl.length > 0) && (
          <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={!dirty || status === "saving"}>{t("hl.save")}</button>
        )}
      </div>
      <HighlightSummary text={text} highlights={hl} />
    </div>
  );
}
