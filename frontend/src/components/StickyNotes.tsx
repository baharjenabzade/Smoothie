import { ArrowLeft, Pencil, Trash2, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import notesUrl from "../assets/sticky-notes.webp";
import { api } from "../lib/api";
import { useQuery, type QueryState } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { useOwnKey } from "../lib/ownKey";
import { findPassage, passageOf, type Passage } from "../lib/passage";
import type { StickyNote } from "../lib/types";
import { ConfirmDialog, ErrorState, Skeleton, useAct, useToast } from "./ui";

type Color = StickyNote["color"];
const COLORS: Color[] = ["peach", "coral", "violet"];
const MAX = 2000;

/** One sheet of note paper to write on: the text, its colour and Save. */
function NoteForm({ start, label, onSave, onCancel, onText, focus }: {
  start: { text: string; color: Color }; label: string; onSave: (text: string, color: Color) => Promise<void>;
  onCancel?: () => void; onText?: (text: string) => void; focus?: boolean;
}) {
  const { t } = useI18n();
  const act = useAct();
  const id = useId();
  const [text, setText] = useState(start.text);
  const [color, setColor] = useState(start.color);
  const [busy, setBusy] = useState(false);
  const change = (v: string) => { setText(v); onText?.(v); };
  async function save() {
    setBusy(true);
    await act(async () => { await onSave(text, color); change(""); });
    setBusy(false);
  }
  return (
    <form className={`sn-paper sn-${color}`} onSubmit={(e) => { e.preventDefault(); save(); }}
      onKeyDown={(e) => { if (e.key === "Escape" && onCancel) { e.stopPropagation(); onCancel(); } }}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <textarea id={id} className="sn-text" dir="auto" rows={4} maxLength={MAX} placeholder={t("notes.placeholder")} value={text}
        autoFocus={focus} onChange={(e) => change(e.target.value)} />
      <div className="sn-foot">
        {onCancel && <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={onCancel} aria-label={t("action.cancel")}><ArrowLeft className="flip" /></button>}
        <div className="sn-colors" role="group" aria-label={t("notes.color")}>
          {COLORS.map((c) => (
            <button key={c} type="button" className={`sn-dot sn-${c}`} aria-pressed={color === c} aria-label={t(`notes.color.${c}` as Key)} onClick={() => setColor(c)} />
          ))}
        </div>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !text.trim()}>{t("action.save")}</button>
      </div>
    </form>
  );
}

/** Saved notes, each with edit and delete. `from` says what a note is on, for the page with all of them. */
export function NotePapers({ notes, setNotes, from, onQuote }: {
  notes: StickyNote[]; setNotes: QueryState<StickyNote[]>["setData"]; from?: (n: StickyNote) => ReactNode;
  /** go to the passage on this page; without it the passage links to its page */
  onQuote?: (n: StickyNote) => void;
}) {
  const { t, fmt } = useI18n();
  const act = useAct();
  const toast = useToast();
  const [editing, setEditing] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    await act(async () => {
      await api.deleteSticky(deleting!);
      setNotes((xs) => xs?.filter((n) => n.id !== deleting));
      toast(t("notes.deleted"));
    });
    setDeleting(null);
    setBusy(false);
  }
  return (
    <>
      <ul className="sn-list">
        {notes.map((n) => (
          <li key={n.id}>
            {editing === n.id ? (
              <NoteForm start={n} label={t("notes.edit")} focus onCancel={() => setEditing(null)} onSave={async (text, color) => {
                const saved = await api.editSticky(n.id, { text, color });
                setNotes((xs) => xs?.map((x) => (x.id === n.id ? saved : x)));
                setEditing(null);
              }} />
            ) : (
              <article className={`sn-paper sn-${n.color}`}>
                {n.quote && (onQuote
                  ? <button type="button" className="sn-quote" dir="auto" title={t("notes.goto")} onClick={() => onQuote(n)}>{n.quote}</button>
                  : <Link className="sn-quote" dir="auto" title={t("notes.goto")} to={`${n.page}#note-${n.id}`}>{n.quote}</Link>)}
                <p className="sn-text" dir="auto">{n.text}</p>
                <div className="sn-foot">
                  {from?.(n) ?? <time dateTime={n.created_at}>{fmt.dateShort(n.created_at)}</time>}
                  <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setEditing(n.id)} aria-label={t("notes.edit")}><Pencil /></button>
                  <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setDeleting(n.id)} aria-label={t("notes.delete")}><Trash2 /></button>
                </div>
              </article>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog open={deleting !== null} title={t("notes.deleteTitle")} body={t("notes.deleteBody")} confirmLabel={t("action.delete")}
        busy={busy} onCancel={() => setDeleting(null)} onConfirm={remove} />
    </>
  );
}

/* ---------- marks: the passages with a note, painted over the text without touching it (CSS Custom Highlight API) ---------- */
const PAINT = typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";
const pageRoot = () => document.getElementById("app-main")!;

function paint(notes: StickyNote[]) {
  if (!PAINT) return;
  for (const c of COLORS) {
    const ranges = notes.filter((n) => n.quote && n.color === c).map((n) => findPassage(pageRoot(), n)).filter((r) => r !== null);
    CSS.highlights.set(`sn-${c}`, new Highlight(...ranges));
  }
}

/** Scroll to the passage a note points to and light it up for a moment. False when it is not on the page. */
function showPassage(n: StickyNote): boolean {
  let range = findPassage(pageRoot(), n);
  if (!range) return false;
  for (let d = range.startContainer.parentElement?.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollBy({ top: range.getBoundingClientRect().top - innerHeight * 0.35, behavior: calm ? "auto" : "smooth" });
  if (PAINT) {
    const lit = new Highlight(range);
    lit.priority = 1;
    CSS.highlights.set("sn-now", lit);
    setTimeout(() => { if (CSS.highlights.get("sn-now") === lit) CSS.highlights.delete("sn-now"); }, 2600);
  } else {
    const sel = getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }
  return true;
}

/** Select text and a small button appears under it; it opens into a floating panel for a note on that passage. */
function PassageNote({ draft, keep, onSave }: {
  draft: () => string; keep: (v: string) => void; onSave: (text: string, color: Color, at: Passage) => Promise<void>;
}) {
  const { t } = useI18n();
  const [spot, setSpot] = useState<{ x: number; top: number; bottom: number } | null>(null);
  const [at, setAt] = useState<(Passage & { style: CSSProperties }) | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  const held = useRef(false); // a tap on the button may clear the selection before it counts as a click
  const picked = useRef<Passage | null>(null);
  const id = useId();

  useEffect(() => {
    let timer = 0;
    const look = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (held.current) return;
        const sel = getSelection();
        const range = sel && !sel.isCollapsed && sel.rangeCount ? sel.getRangeAt(0) : null;
        picked.current = range && passageOf(pageRoot(), range);
        const r = picked.current && range!.getBoundingClientRect();
        setSpot(r ? { x: r.left + r.width / 2, top: r.top, bottom: r.bottom } : null);
      }, 180);
    };
    document.addEventListener("selectionchange", look);
    window.addEventListener("scroll", look, { passive: true });
    return () => { clearTimeout(timer); document.removeEventListener("selectionchange", look); window.removeEventListener("scroll", look); };
  }, []);

  useEffect(() => {
    if (!at || !box.current || box.current.open) return;
    box.current.showModal();
    box.current.querySelector("textarea")?.focus();
  }, [at]);

  const btnTop = spot ? Math.min(Math.max(spot.bottom + 10, 12), innerHeight - 60) : 0;
  function open() {
    held.current = false;
    if (!picked.current || !spot) return;
    const width = Math.min(320, innerWidth - 24);
    const left = Math.min(Math.max(spot.x - width / 2, 12), innerWidth - width - 12);
    const lowest = innerWidth <= 860 ? innerHeight * 0.22 : innerHeight - 360; // room for the panel, and for a phone's keyboard
    const top = Math.max(12, Math.min(btnTop, lowest));
    setAt({ ...picked.current, style: { width, left, top, transformOrigin: `${spot.x - left}px ${btnTop - top}px` } });
    setSpot(null);
  }
  const close = () => box.current?.close();
  return (
    <>
      {spot && (
        <button type="button" data-notes className="sn-add" style={{ left: Math.min(Math.max(spot.x, 32), innerWidth - 32), top: btnTop }}
          onPointerDown={(e) => { held.current = true; e.preventDefault(); }} onPointerCancel={() => { held.current = false; }} onClick={open}>
          <img src={notesUrl} alt="" width={34} height={34} draggable={false} /><span className="sn-tip">{t("notes.open")}</span>
        </button>
      )}
      <dialog ref={box} className="sn-float" style={at?.style} aria-labelledby={id}
        onClose={() => getSelection()?.removeAllRanges()} onClick={(e) => { if (e.target === box.current) close(); }}>
        {at && (
          <div className="sn-float-body">
            <h2 id={id}>{t("notes.open")}</h2>
            <blockquote className="sn-quote" dir="auto">{at.quote}</blockquote>
            <NoteForm key={`${at.nth} ${at.quote}`} start={{ text: draft(), color: "peach" }} label={t("notes.new")} onText={keep} onCancel={close}
              onSave={async (text, color) => { await onSave(text, color, { quote: at.quote, nth: at.nth }); close(); }} />
          </div>
        )}
      </dialog>
    </>
  );
}

/** The learner's notes on one page: a button in the corner that opens them beside the text, and one under any text
 *  they select. `page` is the path they belong to, `title` its name in the list of all notes. */
export function StickyNotes(props: { page: string; title: string }) {
  return <PageNotes key={props.page} {...props} />; // another story starts clean
}

function PageNotes({ page, title }: { page: string; title: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const { hash } = useLocation();
  const q = useQuery(() => api.sticky(page), [page]);
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const used = useRef(false);
  // an unsaved note waits in this browser
  const draftKey = useOwnKey()(`smoothie:sticky:${page}`);
  const [first] = useState(() => { try { return localStorage.getItem(draftKey) ?? ""; } catch { return ""; } });
  const draft = useRef(first);
  const keep = (v: string) => {
    draft.current = v;
    try { if (v.trim()) localStorage.setItem(draftKey, v); else localStorage.removeItem(draftKey); } catch { /* storage off */ }
  };
  const add = async (text: string, color: Color, at?: Passage) => {
    const saved = await api.addSticky({ page, title, text, color, quote: at?.quote ?? "", nth: at?.nth ?? 0 });
    q.setData((xs) => [saved, ...(xs ?? [])]);
    toast(t("notes.saved"));
  };
  const show = (n: StickyNote) => { if (showPassage(n)) setOpen(false); else toast(t("notes.lost")); };

  useEffect(() => {
    if (open) { used.current = true; panel.current?.querySelector("textarea")?.focus(); }
    else if (used.current) opener.current?.focus({ preventScroll: true });
  }, [open]);

  // keep the marks on the text as the page is redrawn
  const notes = q.data;
  useEffect(() => {
    if (!PAINT || !notes?.some((n) => n.quote)) return;
    let timer = 0;
    paint(notes);
    const seen = new MutationObserver(() => { clearTimeout(timer); timer = window.setTimeout(() => paint(notes), 250); });
    seen.observe(pageRoot(), { childList: true, characterData: true, subtree: true });
    return () => { clearTimeout(timer); seen.disconnect(); COLORS.forEach((c) => CSS.highlights.delete(`sn-${c}`)); };
  }, [notes]);

  // a link from the page of all notes: #note-12
  const loaded = !!notes;
  useEffect(() => {
    const n = notes?.find((x) => hash === `#note-${x.id}`);
    if (!n) return;
    const timer = setTimeout(() => show(n), 350);
    return () => clearTimeout(timer);
  }, [loaded, hash]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = notes?.length ?? 0;
  return (
    <>
      <PassageNote draft={() => draft.current} keep={keep} onSave={add} />
      <button ref={opener} type="button" data-notes className="sn-open" hidden={open} aria-expanded={open} onClick={() => setOpen(true)}
        aria-label={n ? t("notes.openN", { n }) : t("notes.open")}>
        <img src={notesUrl} alt="" width={52} height={52} draggable={false} /><span className="sn-tip" aria-hidden="true">{t("notes.open")}</span>{n > 0 && <b aria-hidden="true">{t("notes.n", { n })}</b>}
      </button>
      <aside ref={panel} data-notes className="sn-panel" hidden={!open} aria-label={t("notes.here")}
        onKeyDown={(e) => { if (e.key === "Escape" && !(e.target as Element).closest("dialog")) setOpen(false); }}>
        <div className="sn-head">
          <h2>{t("notes.here")}</h2>
          <Link to="/app/notes">{t("notes.all")}</Link>
          <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setOpen(false)} aria-label={t("action.close")}><X /></button>
        </div>
        {open && <NoteForm start={{ text: draft.current, color: "peach" }} label={t("notes.new")} onText={keep} onSave={(text, color) => add(text, color)} />}
        <p className="sn-hint">{t("notes.hint")}</p>
        {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : !notes ? <Skeleton h={90} r={6} />
          : <NotePapers notes={notes} setNotes={q.setData} onQuote={show} />}
      </aside>
    </>
  );
}
