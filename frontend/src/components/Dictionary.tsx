import { Bookmark, BookmarkCheck, Search, Volume2 } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useI18n, type Key } from "../lib/i18n";
import { Say } from "./Say";
import type { DictResult, Suggestion, VocabItem } from "../lib/types";
import { Loader } from "./Loader";
import { ErrorState, Modal, useToast } from "./ui";

// one list per account: several people can log in on the same browser
const RECENT_KEY = "smoothie:recent-lookups";
export const recentLookups = (uid: number): string[] => { try { return JSON.parse(localStorage.getItem(`${RECENT_KEY}:${uid}`) || "[]"); } catch { return []; } };
export function pushRecent(uid: number, w: string) {
  try {
    localStorage.removeItem(RECENT_KEY); // the old list shared by every account
    localStorage.setItem(`${RECENT_KEY}:${uid}`, JSON.stringify([w, ...recentLookups(uid).filter((x) => x !== w)].slice(0, 8)));
  } catch { /* storage off: no history */ }
}

function playUrl(url: string) {
  const a = new Audio(url);
  a.play().catch(() => {});
}

export function DictionaryCard({ data, onLookup }: { data: DictResult; onLookup?: (w: string) => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const d = data.dictionary;
  const e = data.enrichment;
  const cw = data.curated;
  const ipa = cw?.ipa || d?.phonetics.find((p) => p.text)?.text;
  const { lang } = useI18n();

  async function save() {
    setSaving(true);
    const first = d?.meanings[0];
    try {
      await api.addVocab({
        term: data.word, type: e?.entry_type ?? "word", level: (cw?.level || e?.level || "") as VocabItem["level"],
        meaning: cw?.meaning || e?.meaning || first?.definitions[0]?.definition || "",
        example: cw?.examples[0] || e?.speaking_example || first?.definitions.find((x) => x.example)?.example || "",
        synonyms: (cw?.synonyms.length ? cw.synonyms : first?.synonyms ?? []).slice(0, 6), usage_note: cw?.notes || e?.usage_register || "", source: "manual",
      });
      setSaved(true); toast(t("dict.saved"));
    } catch (x) {
      if (x instanceof ApiError && x.code === "duplicate_term") setSaved(true);
      else toast(t("error.generic"));
    } finally { setSaving(false); }
  }

  const Chip = ({ w }: { w: string }) => onLookup
    ? <button type="button" className="chip en" onClick={() => onLookup(w)}>{w}</button>
    : <span className="chip en">{w}</span>;

  return (
    <article className="dict" aria-label={data.word}>
      <header className="dict-head">
        <div className="dict-word">
          <h3 className="en">{data.word}</h3>
          {ipa && <span className="dict-ipa en">{ipa}</span>}
        </div>
        <div className="row" style={{ gap: 6 }}>
          {d?.phonetics.filter((p) => p.audio).map((p) => (
            <button key={p.audio} type="button" className="btn btn-secondary btn-sm" onClick={() => playUrl(p.audio)}
              aria-label={t("dict.play", { accent: t(`dict.accent.${p.accent || "other"}` as Key) })}>
              <Volume2 />{p.accent ? t(`dict.accent.${p.accent}` as Key) : t("dict.accent.other")}
            </button>
          ))}
          <Say text={data.word}>{t("dict.playDevice")}</Say>
          <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saved || saving}>
            {saved ? <BookmarkCheck /> : <Bookmark />}{saved ? t("dict.saved") : t("dict.save")}
          </button>
        </div>
      </header>

      {(e || (data.enrichment_status !== "ok" && !cw?.level)) && (
        <div className="dict-tags">
          {e && (
            <>
              <span className="level-tag" data-level={e.level} title={t("dict.levelEstimate")}>
                <b>{e.level}</b> {t(`listen.cefr.${e.level}` as Key)}
              </span>
              <span className="chip">{t(`vocab.type.${e.entry_type}` as Key)}</span>
              <span className="chip">{e.is_collocation ? t("dict.isCollocation") : t("dict.single")}</span>
              {e.usage_register && <span className="subtle en">{e.usage_register}</span>}
              <span className="subtle">· {t("dict.levelEstimate")}</span>
            </>
          )}
          {data.enrichment_status === "unavailable" && <span className="subtle">{t("dict.aiOff")}</span>}
          {data.enrichment_status === "pending" && <span className="subtle dict-ai-pending"><span className="spinner" aria-hidden="true" />{t("dict.aiPending")}</span>}
          {data.enrichment_status === "quota_reached" && <span className="subtle">{t("dict.aiQuota")} <Link to="/app/plans">{t("quota.upgrade")}</Link></span>}
        </div>
      )}

      {cw && (
        <section className="dict-curated">
          <div className="row" style={{ gap: 8 }}>
            <span className="dict-curated-flag">{t("dict.curated")}</span>
            {cw.level && <span className="level-tag" data-level={cw.level}><b>{cw.level}</b> {t(`listen.cefr.${cw.level}` as Key)}</span>}
            <span className="chip">{t(`vocab.type.${cw.entry_type}` as Key)}</span>
            {cw.part_of_speech && <i className="subtle en">{cw.part_of_speech}</i>}
          </div>
          {cw.meaning && <p className="en">{cw.meaning}</p>}
          {cw.meaning_fa && (lang === "fa" || !cw.meaning) && <p lang="fa" dir="rtl">{cw.meaning_fa}</p>}
          {cw.examples.length > 0 && <ul className="en dict-cw-ex">{cw.examples.map((x) => <li key={x}>“{x}”</li>)}</ul>}
          {cw.collocations.length > 0 && <div className="dict-rel"><span>{t("dict.collocations")}</span>{cw.collocations.map((w) => <span key={w} className="chip en">{w}</span>)}</div>}
          {cw.synonyms.length > 0 && <div className="dict-rel"><span>{t("dict.synonyms")}</span>{cw.synonyms.map((w) => <Chip key={w} w={w} />)}</div>}
          {cw.antonyms.length > 0 && <div className="dict-rel"><span>{t("dict.antonyms")}</span>{cw.antonyms.map((w) => <Chip key={w} w={w} />)}</div>}
          {cw.notes && <p className="subtle" dir="auto">{cw.notes}</p>}
          {cw.source && <p className="dict-source">{cw.source}</p>}
        </section>
      )}

      {!data.found && !cw && <p className="subtle">{t("dict.notInDictionary")}</p>}
      {!data.found && e?.meaning && <p className="en">{e.meaning}</p>}

      {d && d.meanings.length > 0 && (
        <div className="dict-meanings">
          {d.meanings.map((m) => (
            <section key={m.part_of_speech} className="dict-pos">
              <h4 className="en"><i>{m.part_of_speech}</i></h4>
              <ol className="en">
                {m.definitions.map((x, i) => (
                  <li key={i}>{x.definition}{x.example && <span className="dict-ex">“{x.example}”</span>}</li>
                ))}
              </ol>
              {m.synonyms.length > 0 && <div className="dict-rel"><span>{t("dict.synonyms")}</span>{m.synonyms.map((w) => <Chip key={w} w={w} />)}</div>}
              {m.antonyms.length > 0 && <div className="dict-rel"><span>{t("dict.antonyms")}</span>{m.antonyms.map((w) => <Chip key={w} w={w} />)}</div>}
            </section>
          ))}
        </div>
      )}

      {e && (e.collocations.length > 0 || e.speaking_example || (e.word_family?.length ?? 0) > 1) && (
        <div className="dict-extra">
          {(e.word_family?.length ?? 0) > 1 && (
            <div className="dict-rel dict-family"><span>{t("dict.wordFamily")}</span>
              {(["noun", "verb", "adjective", "adverb"] as const).flatMap((pos) => e.word_family!.filter((m) => m.pos === pos)).map((m) => (
                <span key={m.pos + m.word} className="dict-fam">
                  {m.word.toLowerCase() === data.word.toLowerCase() ? <span className="chip en" aria-current="true">{m.word}</span> : <Chip w={m.word} />}
                  <small>{t(`dict.pos.${m.pos}`)} · <span dir="ltr">{m.level}</span></small>
                </span>
              ))}
            </div>
          )}
          {e.collocations.length > 0 && <div className="dict-rel"><span>{t("dict.collocations")}</span>{e.collocations.map((w) => <span key={w} className="chip en">{w}</span>)}</div>}
          {e.speaking_example && (
            <p className="dict-say"><span className="subtle">{t("dict.speakingExample")}</span>
              <span className="en">{e.speaking_example}</span>
              <Say text={e.speaking_example} label={t("dict.playDevice")} />
            </p>
          )}
        </div>
      )}
      <p className="dict-source">{d?.license && <span className="en" dir="ltr">{d.license} </span>}{e && t("dict.source")}</p>
    </article>
  );
}

const suggestCache = new Map<string, Suggestion[]>();
let cacheOwner = 0; // suggestions include the learner's own saved words, so another account starts empty

/** Search box + result, used on the Vocabulary page and inside the lookup pop-up.
 *  Typing shows matching words instantly (saved words, curated and cached entries, then the dictionary), each with
 *  its meaning and level. Picking one shows that preview at once while the full entry loads; AI extras arrive last. */
export function DictionarySearch({ initial, autoFocus, compact }: { initial?: string; autoFocus?: boolean; compact?: boolean }) {
  const { t } = useI18n();
  const uid = useAuth().user?.id ?? 0;
  if (cacheOwner !== uid) { suggestCache.clear(); cacheOwner = uid; }
  const [q, setQ] = useState(initial ?? "");
  const [word, setWord] = useState(initial ?? "");
  const [data, setData] = useState<DictResult | null>(null);
  const [preview, setPreview] = useState<Suggestion | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [recent, setRecent] = useState(() => recentLookups(uid));
  const [sugg, setSugg] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const reqId = useRef(0);
  const listId = useId();

  const run = useCallback(async (w: string, hint?: Suggestion) => {
    const term = w.trim();
    if (!term) return;
    setQ(term); setWord(term); setOpen(false); setActive(-1);
    setPreview(hint ?? suggestCache.get(term.toLowerCase())?.find((x) => x.word === term.toLowerCase()) ?? null);
    const id = ++reqId.current;
    setLoading(true); setError(null); setData(null);
    try {
      const r = await api.lookup(term, false);              // dictionary data only: fast, often cached
      if (id !== reqId.current) return;
      setData(r); setLoading(false); pushRecent(uid, r.word); setRecent(recentLookups(uid));
      if (r.enrichment_status === "pending") {              // AI extras follow without blocking the entry
        const e = await api.enrichWord(r.word).catch(() => null);
        if (id === reqId.current && e) setData((d) => d && { ...d, enrichment: e.enrichment, enrichment_status: e.enrichment_status });
      }
    } catch (e) {
      if (id === reqId.current) { setData(null); setError(e); }
    } finally { if (id === reqId.current) setLoading(false); }
  }, [uid]);

  useEffect(() => { if (initial) run(initial); }, [initial, run]);

  // live suggestions, in three layers so something useful shows on every keystroke:
  // 1) instantly: anything already fetched for a shorter prefix, filtered in the browser
  // 2) ~10 ms: local matches from the server (saved words, curated and cached entries)
  // 3) dictionary matches merged in when they arrive (cached per prefix, stale requests aborted)
  useEffect(() => {
    const term = q.trim().toLowerCase();
    if (!term || term === word.toLowerCase()) { if (!term) setSugg([]); return; }
    const cached = suggestCache.get(term);
    if (cached) { setSugg(cached); setOpen(true); return; }
    for (let n = term.length - 1; n >= 1; n--) {
      const prev = suggestCache.get(term.slice(0, n));
      if (prev) { const f = prev.filter((x) => x.word.startsWith(term)); if (f.length) { setSugg(f); setOpen(true); } break; }
    }
    const ctrl = new AbortController();
    const merge = (a: Suggestion[], b: Suggestion[]) => {
      const seen = new Set(a.map((x) => x.word));
      return [...a, ...b.filter((x) => !seen.has(x.word))].slice(0, 8);
    };
    let local: Suggestion[] = [];
    const tm = window.setTimeout(() => {
      api.suggest(term, ctrl.signal, false).then((r) => { local = r.items; if (r.items.length) { setSugg(r.items); setOpen(true); } }).catch(() => {});
      api.suggest(term, ctrl.signal).then((r) => {
        const all = merge(local, r.items);
        suggestCache.set(term, all); setSugg(all); setOpen(true); setActive(-1);
      }).catch(() => {});
    }, 90);
    return () => { window.clearTimeout(tm); ctrl.abort(); };
  }, [q, word]);

  function onKey(e: React.KeyboardEvent) {
    if (!open || !sugg.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % sugg.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a <= 0 ? sugg.length - 1 : a - 1)); }
    else if (e.key === "Escape") setOpen(false);
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); run(sugg[active].word, sugg[active]); }
  }

  const showList = open && sugg.length > 0 && q.trim().length > 0;
  return (
    <div className="dict-search">
      <form className="dict-form" role="search" onSubmit={(e: FormEvent) => { e.preventDefault(); run(q); }}>
        <Search aria-hidden="true" />
        <input className="input en" value={q} onChange={(e) => { setQ(e.target.value); setWord(""); }} onKeyDown={onKey}
          onFocus={() => sugg.length && setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          placeholder={t("dict.placeholder")} aria-label={t("dict.placeholder")} autoFocus={autoFocus} maxLength={60} lang="en" dir="ltr"
          role="combobox" aria-expanded={showList} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined} autoComplete="off" spellCheck={false} />
        <button type="submit" className="btn btn-primary" disabled={!q.trim()}>{t("dict.search")}</button>
        {showList && (
          <ul className="dict-suggest" id={listId} role="listbox" aria-label={t("dict.suggestions")}>
            {sugg.map((s, i) => (
              <li key={s.word} id={`${listId}-${i}`} role="option" aria-selected={i === active} className={i === active ? "is-active" : ""}
                onMouseDown={(e) => { e.preventDefault(); run(s.word, s); }} onMouseMove={() => setActive(i)} style={{ ["--i" as string]: i }}>
                <b className="en">{s.word}</b>
                {s.level && <span className="level-tag" data-level={s.level} title={s.level_estimated ? t("dict.levelEstimate") : undefined}><b>{s.level}</b></span>}
                {s.source === "saved" && <span className="chip">{t("dict.inYourWords")}</span>}
                <span className="dict-suggest-mean en">{s.pos && <i>{s.pos} · </i>}{s.meaning || "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </form>
      {!compact && recent.length > 0 && !data && !loading && !preview && (
        <div className="dict-rel" style={{ marginTop: 12 }}><span>{t("dict.recent")}</span>
          {recent.map((w) => <button key={w} type="button" className="chip en" onClick={() => run(w)}>{w}</button>)}
        </div>
      )}
      <div aria-live="polite">
        {loading && (preview ? (
          <article className="dict dict-preview" aria-busy="true">
            <header className="dict-head"><div className="dict-word"><h3 className="en">{preview.word}</h3>
              {preview.level && <span className="level-tag" data-level={preview.level}><b>{preview.level}</b></span>}</div></header>
            {preview.meaning && <p className="en">{preview.pos && <i className="subtle">{preview.pos} · </i>}{preview.meaning}</p>}
            <div className="dict-shimmer" aria-hidden="true"><i /><i /><i /></div>
          </article>
        ) : <div style={{ padding: "32px 0", display: "grid", placeItems: "center" }}><Loader size={44} label={t("dict.searching")} /></div>)}
        {!loading && error !== null && (
          <div style={{ marginTop: 16 }}><ErrorState error={error} onRetry={(error as ApiError)?.code === "word_not_found" ? undefined : () => run(word)} /></div>
        )}
        {!loading && data && <DictionaryCard data={data} onLookup={run} />}
      </div>
    </div>
  );
}

/* ---------- app-wide pop-up: double-click a word inside a .lookup-scope element ---------- */
const LookupCtx = createContext<(w: string) => void>(() => {});
export const useLookup = () => useContext(LookupCtx);

export function LookupProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [word, setWord] = useState<string | null>(null);
  const [bubble, setBubble] = useState<{ word: string; x: number; y: number } | null>(null);

  useEffect(() => {
    const onDbl = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest?.(".lookup-scope") || target.closest("input, textarea, button, [data-no-lookup]")) return;
      const sel = window.getSelection()?.toString().trim() ?? "";
      const w = sel.replace(/[^A-Za-z'-]/g, "");
      if (w.length < 2 || w.length > 40) return;
      setBubble({ word: w.toLowerCase(), x: e.clientX, y: e.clientY });
    };
    const close = (e: Event) => { if (!(e.target as HTMLElement).closest?.(".lookup-bubble")) setBubble(null); };
    document.addEventListener("dblclick", onDbl);
    document.addEventListener("mousedown", close);
    document.addEventListener("scroll", close, true);
    return () => { document.removeEventListener("dblclick", onDbl); document.removeEventListener("mousedown", close); document.removeEventListener("scroll", close, true); };
  }, []);

  return (
    <LookupCtx.Provider value={setWord}>
      {children}
      {bubble && (
        <button type="button" className="lookup-bubble btn btn-primary btn-sm" style={{ left: bubble.x, top: bubble.y }}
          onClick={() => { setWord(bubble.word); setBubble(null); window.getSelection()?.removeAllRanges(); }}>
          <Search />{t("dict.lookupSelection", { word: bubble.word })}
        </button>
      )}
      <Modal open={word !== null} onClose={() => setWord(null)} wide>
        {word !== null && (
          <div className="stack">
            <div className="row-between">
              <h2>{t("dict.title")}</h2>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => setWord(null)}>{t("action.close")}</button>
            </div>
            <DictionarySearch key={word} initial={word} compact />
            <Link to="/app/vocabulary" onClick={() => setWord(null)} className="subtle">{t("dict.openFull")}</Link>
          </div>
        )}
      </Modal>
    </LookupCtx.Provider>
  );
}
