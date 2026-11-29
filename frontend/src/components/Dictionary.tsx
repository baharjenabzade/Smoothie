import { Bookmark, BookmarkCheck, Search, Volume2 } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { useI18n, type Key } from "../lib/i18n";
import { speak, ttsSupported } from "../lib/speech";
import type { DictResult } from "../lib/types";
import { Loader } from "./Loader";
import { ErrorState, Modal, useToast } from "./ui";

const RECENT_KEY = "smoothie:recent-lookups";
export const recentLookups = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); } catch { return []; } };
const pushRecent = (w: string) => localStorage.setItem(RECENT_KEY, JSON.stringify([w, ...recentLookups().filter((x) => x !== w)].slice(0, 8)));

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
        term: data.word, type: e?.entry_type ?? "word",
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
          {ttsSupported() && (
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => speak(data.word, { rate: 0.85 })} title={t("dict.deviceVoice")}>
              <Volume2 />{t("dict.playDevice")}
            </button>
          )}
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

      {e && (e.collocations.length > 0 || e.speaking_example) && (
        <div className="dict-extra">
          {e.collocations.length > 0 && <div className="dict-rel"><span>{t("dict.collocations")}</span>{e.collocations.map((w) => <span key={w} className="chip en">{w}</span>)}</div>}
          {e.speaking_example && (
            <p className="dict-say"><span className="subtle">{t("dict.speakingExample")}</span>
              <span className="en">{e.speaking_example}</span>
              {ttsSupported() && <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => speak(e.speaking_example)} aria-label={t("dict.playDevice")}><Volume2 /></button>}
            </p>
          )}
        </div>
      )}
      <p className="dict-source">{d?.license && <span className="en" dir="ltr">{d.license} </span>}{e && t("dict.source")}</p>
    </article>
  );
}

/** Search box + result, used on the Vocabulary page and inside the lookup pop-up. */
export function DictionarySearch({ initial, autoFocus, compact }: { initial?: string; autoFocus?: boolean; compact?: boolean }) {
  const { t } = useI18n();
  const [q, setQ] = useState(initial ?? "");
  const [word, setWord] = useState(initial ?? "");
  const [data, setData] = useState<DictResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [recent, setRecent] = useState(recentLookups);
  const reqId = useRef(0);

  const run = useCallback(async (w: string) => {
    const term = w.trim();
    if (!term) return;
    setQ(term); setWord(term);
    const id = ++reqId.current;
    setLoading(true); setError(null);
    try {
      const r = await api.lookup(term);
      if (id !== reqId.current) return;
      setData(r); pushRecent(r.word); setRecent(recentLookups());
    } catch (e) {
      if (id === reqId.current) { setData(null); setError(e); }
    } finally { if (id === reqId.current) setLoading(false); }
  }, []);

  useEffect(() => { if (initial) run(initial); }, [initial, run]);

  return (
    <div className="dict-search">
      <form className="dict-form" role="search" onSubmit={(e: FormEvent) => { e.preventDefault(); run(q); }}>
        <Search aria-hidden="true" />
        <input className="input en" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("dict.placeholder")}
          aria-label={t("dict.placeholder")} autoFocus={autoFocus} maxLength={60} lang="en" dir="ltr" />
        <button type="submit" className="btn btn-primary" disabled={loading || !q.trim()}>{t("dict.search")}</button>
      </form>
      {!compact && recent.length > 0 && !data && !loading && (
        <div className="dict-rel" style={{ marginTop: 12 }}><span>{t("dict.recent")}</span>
          {recent.map((w) => <button key={w} type="button" className="chip en" onClick={() => run(w)}>{w}</button>)}
        </div>
      )}
      <div aria-live="polite">
        {loading && <div style={{ padding: "32px 0", display: "grid", placeItems: "center" }}><Loader size={44} label={t("dict.searching")} /></div>}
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
      if (!target.closest?.(".lookup-scope") || target.closest("input, textarea, button")) return;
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
