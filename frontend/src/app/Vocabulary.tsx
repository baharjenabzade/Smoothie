import { Plus, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { DictionarySearch } from "../components/Dictionary";
import { Accents } from "../components/Say";
import { FlashcardsPanel } from "../components/Flashcards";
import { LevelMeter } from "../components/LevelMeter";
import { ConfirmDialog, ErrorState, Field, Modal, Skeleton, StartCards, useToast } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useDebounced, useDocumentTitle } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { CEFR_LEVELS, type CefrLevel, type GenerateResult, type VocabItem, type VocabType } from "../lib/types";

const TYPES: VocabType[] = ["word", "collocation", "idiom", "phrasal_verb", "expression"];
const SOURCES = ["answer", "suggestion", "correction", "upgrade", "topic", "manual"] as const;
const PAGE = 50;

function AddForm({ onSaved, onCancel }: { onSaved: (v: VocabItem) => void; onCancel: () => void }) {
  const { t, errorText } = useI18n();
  const [f, setF] = useState({ term: "", type: "word" as VocabType, topic: "", meaning: "", example: "" });
  const [err, setErr] = useState<{ term?: string; form?: unknown }>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!f.term.trim()) { setErr({ term: t("field.required") }); return; }
    setBusy(true); setErr({});
    try { onSaved(await api.addVocab({ ...f, term: f.term.trim(), source: "manual" })); }
    catch (x) {
      if (x instanceof ApiError && x.code === "duplicate_term") setErr({ term: t("error.duplicate_term") });
      else setErr({ form: x });
    } finally { setBusy(false); }
  }

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <h2>{t("vocab.add")}</h2>
      {err.form !== undefined && <div className="alert alert-error" role="alert">{errorText(err.form)}</div>}
      <div className="grid-2">
        <Field label={t("vocab.form.term")} error={err.term}>
          {({ id, describedBy, invalid }) => <input id={id} className="input en" value={f.term} onChange={set("term")} maxLength={200} aria-invalid={invalid} aria-describedby={describedBy} autoFocus />}
        </Field>
        <Field label={t("vocab.form.type")}>
          {({ id }) => <select id={id} className="select" value={f.type} onChange={set("type")}>{TYPES.map((x) => <option key={x} value={x}>{t(`vocab.type.${x}` as Key)}</option>)}</select>}
        </Field>
      </div>
      <Field label={t("vocab.form.topic")}>{({ id }) => <input id={id} className="input" value={f.topic} onChange={set("topic")} maxLength={120} />}</Field>
      <Field label={t("vocab.form.meaning")}>{({ id }) => <input id={id} className="input" value={f.meaning} onChange={set("meaning")} dir="auto" />}</Field>
      <Field label={t("vocab.form.example")}>{({ id }) => <textarea id={id} className="textarea en" rows={2} value={f.example} onChange={set("example")} />}</Field>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>{t("action.cancel")}</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" aria-hidden="true" />}{t("action.save")}</button>
      </div>
    </form>
  );
}

function GenerateForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const { t, fmt, lang, errorText } = useI18n();
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(10);
  const [level, setLevel] = useState<CefrLevel | null>(null);
  const [save, setSave] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ topic?: string; form?: unknown }>({});
  const [result, setResult] = useState<{ topic: string; data: GenerateResult } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (topic.trim().length < 2) { setErr({ topic: t("field.required") }); return; }
    setBusy(true); setErr({});
    try {
      const data = await api.generateVocab({ topic: topic.trim(), count, level, save, feedback_language: lang });
      setResult({ topic: topic.trim(), data });
      if (save) onDone();
    } catch (x) { setErr({ form: x }); } finally { setBusy(false); }
  }

  return (
    <div className="stack">
      <h2>{t("vocab.generate")}</h2>
      <form className="stack" onSubmit={submit} noValidate>
        {err.form !== undefined && <div className="alert alert-error" role="alert">{errorText(err.form)}</div>}
        <div className="grid-2" style={{ gridTemplateColumns: "2fr 1fr" }}>
          <Field label={t("vocab.gen.topic")} error={err.topic}>
            {({ id, describedBy, invalid }) => <input id={id} className="input" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={120}
              placeholder={t("vocab.gen.topicPlaceholder")} aria-invalid={invalid} aria-describedby={describedBy} autoFocus />}
          </Field>
          <Field label={t("vocab.gen.count")}>
            {({ id }) => <select id={id} className="select" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[5, 10, 15, 20].map((n) => <option key={n} value={n}>{fmt.num(n)}</option>)}</select>}
          </Field>
        </div>
        <fieldset className="gen-level">
          <legend>{t("vocab.gen.level")}</legend>
          <div className="seg" role="group">
            <button type="button" aria-pressed={level === null} onClick={() => setLevel(null)}>{t("vocab.gen.levelAuto")}</button>
            {CEFR_LEVELS.map((l) => (
              <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)} title={t(`cefr.${l}`)} className="en">{l}</button>
            ))}
          </div>
          <p className="subtle">{level ? `${level} · ${t(`cefr.${level}`)}` : t("vocab.gen.levelAutoHint")}</p>
        </fieldset>
        <label className="check"><input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />{t("vocab.gen.save")}</label>
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>{result ? t("action.close") : t("action.cancel")}</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <span className="spinner" aria-hidden="true" /> : <Sparkles />}{busy ? t("vocab.gen.submitting") : t("vocab.gen.submit")}
          </button>
        </div>
      </form>
      {result && (
        <section className="stack" aria-live="polite">
          <h3 style={{ fontSize: "var(--fs-lg)" }}>{t("vocab.gen.result", { n: result.data.items.length, topic: result.topic })}</h3>
          <p className="subtle">{t("vocab.gen.note")}</p>
          <div className="gen-results">
            {result.data.items.map((it) => (
              <div key={it.term} className="gen-item">
                <div className="gen-item-top">
                  <b className="en">{it.term}</b>
                  <span className="subtle">{it.duplicate ? t("vocab.gen.duplicate") : it.saved_id ? t("vocab.gen.saved") : t("vocab.gen.notSaved")}</span>
                </div>
                <span className="muted">{it.meaning}</span>
                <i className="en">{it.example}</i>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function Vocabulary() {
  const { t, fmt } = useI18n();
  const toast = useToast();
  useDocumentTitle(t("vocab.title"));
  const [q, setQ] = useState("");
  const [topic, setTopic] = useState("");
  const [type, setType] = useState("");
  const [source, setSource] = useState("");
  const [level, setLevel] = useState("");
  // saved grammar corrections live in their own tab, so they don't get mixed in with words and phrases
  const [view, setView] = useState<"words" | "grammar" | "cards">(() => (window.location.hash === "#flashcards" ? "cards" : "words"));
  const group = view === "grammar" ? "grammar" : "words";
  const [deckKey, setDeckKey] = useState(0);
  const levelsTried = useRef(false);
  const dq = useDebounced(q, 150);
  const [items, setItems] = useState<VocabItem[]>([]);
  const [total, setTotal] = useState(0);
  const [topics, setTopics] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [tick, setTick] = useState(0);
  const [modal, setModal] = useState<"add" | "gen" | null>(null);
  const [deleting, setDeleting] = useState<VocabItem | null>(null);

  const filtered = !!(dq || topic || type || source || level);
  const grammar = group === "grammar";
  const bare = !loading && error === null && !items.length && !filtered;   // an empty notebook has nothing to filter

  async function load(offset: number, signal?: AbortSignal) {
    setLoading(true); setError(null);
    try {
      const page = await api.vocabulary({ q: dq, topic, type: grammar ? "" : type, source: grammar ? "" : source, level: grammar ? "" : level, group, limit: PAGE, offset }, signal);
      setItems((prev) => (offset ? [...prev, ...page.items] : page.items));
      setTotal(page.total); setTopics(page.topics);
    } catch (e) { if ((e as Error).name !== "AbortError") setError(e); }
    finally { if (!signal?.aborted) setLoading(false); }
  }

  useEffect(() => {
    const c = new AbortController();
    load(0, c.signal);
    return () => c.abort();
  }, [dq, topic, type, source, level, group, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Older or hand-added terms have no CEFR level yet: estimate them once per visit (dictionary cache first, then AI).
  useEffect(() => {
    if (levelsTried.current || !items.some((v) => !v.level)) return;
    levelsTried.current = true;
    api.fillVocabLevels().then(({ items: got }) => {
      if (!got.length) return;
      const map = new Map(got.map((x) => [x.id, x.level]));
      setItems((xs) => xs.map((v) => (map.has(v.id) ? { ...v, level: map.get(v.id)! } : v)));
      setDeckKey((k) => k + 1);
    }).catch(() => { /* levels stay unknown; nothing else depends on them */ });
  }, [items]);

  const applyMastery = (m: { id: number; mastery: number }[]) => {
    const map = new Map(m.map((x) => [x.id, x.mastery]));
    setItems((xs) => xs.map((v) => (map.has(v.id) ? { ...v, mastery: map.get(v.id)! } : v)));
  };

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await api.deleteVocab(deleting.id);
      setItems((xs) => xs.filter((x) => x.id !== deleting.id));
      setTotal((n) => n - 1);
      setDeckKey((k) => k + 1);
      toast(t("vocab.deleted"));
    } catch { toast(t("error.generic")); }
    setDeleting(null);
  }

  return (
    <>
      <header className="vocab-hero">
        <div className="vocab-hero-text">
          <h1>{t("vocab.title")}</h1>
          <p>{t("vocab.sub")}</p>
        </div>
        <img src="/hero/vocab.webp" width={1376} height={810} alt="" decoding="async" />
        <DictionarySearch />
      </header>

      <div className="row-between vocab-bar">
        <div className="seg" role="tablist" aria-label={t("vocab.title")}>
          {(["words", "grammar", "cards"] as const).map((x) => (
            <button key={x} type="button" role="tab" aria-selected={view === x} onClick={() => setView(x)}>{t(`vocab.group.${x}`)}</button>
          ))}
        </div>
        {view === "words" && (items.length > 0 || filtered) && (
          <div className="row">
            <button type="button" className="btn btn-secondary" onClick={() => setModal("add")}><Plus />{t("vocab.add")}</button>
            <button type="button" className="btn btn-primary" onClick={() => setModal("gen")}><Sparkles />{t("vocab.generate")}</button>
          </div>
        )}
      </div>

      {view === "cards" ? <FlashcardsPanel refreshKey={deckKey + tick} onMastery={applyMastery} /> : <>
      {!bare && <div className="vocab-tools">
        <input type="search" className="input search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("vocab.search")} aria-label={t("vocab.search")} />
        <select className="select" value={topic} onChange={(e) => setTopic(e.target.value)} aria-label={t("vocab.filter.topic")}>
          <option value="">{t("vocab.filter.topic")}: {t("vocab.filter.all")}</option>
          {topics.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        {!grammar && (
          <select className="select" value={type} onChange={(e) => setType(e.target.value)} aria-label={t("vocab.filter.type")}>
            <option value="">{t("vocab.filter.type")}: {t("vocab.filter.all")}</option>
            {TYPES.map((x) => <option key={x} value={x}>{t(`vocab.type.${x}` as Key)}</option>)}
          </select>
        )}
        {!grammar && (
          <select className="select" value={source} onChange={(e) => setSource(e.target.value)} aria-label={t("vocab.filter.source")}>
            <option value="">{t("vocab.filter.source")}: {t("vocab.filter.all")}</option>
            {SOURCES.map((x) => <option key={x} value={x}>{t(`vocab.source.${x}` as Key)}</option>)}
          </select>
        )}
        {!grammar && (
          <select className="select" value={level} onChange={(e) => setLevel(e.target.value)} aria-label={t("vocab.filter.level")}>
            <option value="">{t("vocab.filter.level")}: {t("vocab.filter.all")}</option>
            {CEFR_LEVELS.map((x) => <option key={x} value={x}>{x} · {t(`cefr.${x}` as Key)}</option>)}
          </select>
        )}
      </div>}

      {error !== null ? <ErrorState error={error} onRetry={() => setTick((x) => x + 1)} /> : loading && !items.length ? (
        <div className="stack"><Skeleton h={72} r={14} /><Skeleton h={72} r={14} /><Skeleton h={72} r={14} /></div>
      ) : items.length === 0 ? (
        filtered ? <p className="muted">{t("vocab.empty.filtered")}</p> : (
          <StartCards title={t(grammar ? "vocab.empty.grammar" : "vocab.empty.title")} body={t(grammar ? "vocab.empty.grammar.body" : "vocab.empty.body")} items={grammar ? [
            { tone: "sun", label: t("start.speaking"), sub: t("start.speaking.sub"), to: "/app/practice" },
            { tone: "lilac", label: t("start.writing"), sub: t("start.writing.sub"), to: "/app/writing" },
          ] : [
            { tone: "sun", label: t("vocab.generate"), sub: t("start.generate.sub"), onClick: () => setModal("gen") },
            { tone: "lilac", label: t("vocab.add"), sub: t("start.add.sub"), onClick: () => setModal("add") },
            { tone: "peach", label: t("nav.startPractice"), sub: t("start.feedback.sub"), to: "/app/practice" },
          ]} />
        )
      ) : (
        <>
          <p className="subtle" style={{ marginBottom: 8 }} aria-live="polite">{t(grammar ? "vocab.countGrammar" : "vocab.count", { n: total })}</p>
          <ul className="vocab-list" style={{ listStyle: "none" }}>
            {items.map((v, k) => (
              <li key={v.id} className="vocab-item" data-band={v.level ? v.level[0] : undefined} style={{ ["--i" as string]: Math.min(k, 12) }}>
                <div className="vocab-term">
                  <LevelMeter level={v.level} />
                  <b className="en">{v.term}</b>
                  {!grammar && <Accents word={v.term} />}
                  <div className="row" style={{ gap: 6 }}>
                    <span className="chip">{t(`vocab.type.${v.type}` as Key)}</span>
                    {v.topic && <span className="chip">{v.topic}</span>}
                  </div>
                  <span className="vocab-mastery" title={t("vocab.mastery", { n: fmt.num(v.mastery) })}>
                    <span className="vm-dots" aria-hidden="true">{[0, 1, 2, 3, 4].map((d) => <i key={d} className={d < v.mastery ? "on" : ""} />)}</span>
                    <span className="sr-only">{t("vocab.mastery", { n: fmt.num(v.mastery) })}</span>
                    <span className="subtle">{t(`vocab.source.${v.source}` as Key)} · {fmt.dateShort(v.created_at)}</span>
                  </span>
                </div>
                <div className="vocab-detail">
                  {v.meaning && <p className="vocab-meaning" dir="auto">{v.meaning}</p>}
                  {v.example && <p className="ex en">“{v.example}”</p>}
                  {(v.usage_note || v.synonyms.length > 0 || v.common_mistakes) && (
                    <dl>
                      {v.usage_note && <><dt>{t("vocab.usage")}</dt><dd dir="auto">{v.usage_note}</dd></>}
                      {v.synonyms.length > 0 && <><dt>{t("vocab.synonyms")}</dt><dd className="en">{v.synonyms.join(", ")}</dd></>}
                      {v.common_mistakes && <><dt>{t("vocab.mistakes")}</dt><dd dir="auto">{v.common_mistakes}</dd></>}
                    </dl>
                  )}
                </div>
                <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setDeleting(v)} aria-label={`${t("action.remove")}: ${v.term}`}><Trash2 /></button>
              </li>
            ))}
          </ul>
          {items.length < total && (
            <div style={{ marginTop: 16 }}>
              <button type="button" className="btn btn-secondary" onClick={() => load(items.length)} disabled={loading}>
                {loading && <span className="spinner" aria-hidden="true" />}{t("action.loadMore")}
              </button>
            </div>
          )}
        </>
      )}
      </>}

      <Modal open={modal === "add"} onClose={() => setModal(null)}>
        {modal === "add" && <AddForm onCancel={() => setModal(null)} onSaved={(v) => { setItems((xs) => [v, ...xs]); setTotal((n) => n + 1); setDeckKey((k) => k + 1); setModal(null); toast(t("vocab.form.added")); }} />}
      </Modal>
      <Modal open={modal === "gen"} onClose={() => setModal(null)} wide>
        {modal === "gen" && <GenerateForm onCancel={() => setModal(null)} onDone={() => setTick((x) => x + 1)} />}
      </Modal>
      <ConfirmDialog open={!!deleting} title={t("vocab.deleteTitle", { term: deleting?.term ?? "" })} body={t("vocab.deleteBody")}
        confirmLabel={t("action.remove")} onCancel={() => setDeleting(null)} onConfirm={confirmDelete} />
    </>
  );
}
