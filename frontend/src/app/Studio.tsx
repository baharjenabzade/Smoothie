import { AlertTriangle, Bell, Download, Eye, EyeOff, FileUp, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { Illo } from "../components/Illustrations";
import { Stars } from "../components/Reviews";
import { ConfirmDialog, ErrorState, Field, Modal, PageHeader, PartTag, Skeleton, useAct, useToast } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useDebounced, useDocumentTitle, useQuery, type QueryState } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { CuratedWord, ImportResult, PublicReview, SiteStats, StudioContent, StudioDoc, StudioMember, StudioQuestion } from "../lib/types";
import { BarList, OverviewTab, StudioNav, TABS, Visitors, type Tab } from "./StudioHome";
import { BookingsTab, needsTeacher } from "./StudioBookings";
import "../styles/studio.css";

const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const commas = (s: string) => s.split(/[,،]/).map((x) => x.trim()).filter(Boolean);

function readFile(f: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsText(f); });
}

/* ------------------------------------------------------------------ import panel (dry run -> confirm) */
function ImportPanel({ kind, templates, onDone }: { kind: "questions" | "words" | "content"; templates: { label: string; href: string }[]; onDone: () => void }) {
  const { t, errorText } = useI18n();
  const toast = useToast();
  const [format, setFormat] = useState<"csv" | "json">(kind === "content" ? "json" : "csv");
  const [data, setData] = useState("");
  const [source, setSource] = useState("");
  const [rights, setRights] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function run(dry: boolean) {
    setBusy(true); setErr(null);
    try {
      const r = await api.studio.import(kind, { format, data, source, dry_run: dry, rights_confirmed: rights });
      if (dry) setResult(r);
      else { toast(t("studio.imp.done", { n: r.valid + (r.updated ?? 0) })); setResult(null); setData(""); onDone(); }
    } catch (x) { setErr(x); } finally { setBusy(false); }
  }

  const total = result ? result.valid + (result.updated ?? 0) : 0;
  return (
    <div className="stack">
      <h2>{t("studio.imp.title", { what: t(`studio.imp.what.${kind}` as Key) })}</h2>
      <div className="alert alert-warning"><AlertTriangle aria-hidden="true" /><span>{t("studio.rights")}</span></div>
      <div className="row-between">
        <div className="seg" role="group" aria-label={t("studio.imp.format")}>
          {(kind === "content" ? ["json"] : ["csv", "json"]).map((f) => (
            <button key={f} type="button" aria-pressed={format === f} onClick={() => { setFormat(f as "csv" | "json"); setResult(null); }}>{f.toUpperCase()}</button>
          ))}
        </div>
        <div className="row" style={{ gap: 6 }}>
          {templates.map((tp) => <a key={tp.href} className="btn btn-quiet btn-sm" href={tp.href} download><Download />{t("studio.imp.template")} ({tp.label})</a>)}
        </div>
      </div>
      <div className="field">
        <label className="label" htmlFor="imp-data">{t("studio.imp.data")}</label>
        <textarea id="imp-data" className="textarea en mono" rows={10} value={data} dir="ltr" spellCheck={false}
          onChange={(e) => { setData(e.target.value); setResult(null); }} />
        <div className="row">
          <input ref={fileRef} type="file" accept=".csv,.json,.txt" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) { setData(await readFile(f)); setFormat(f.name.endsWith(".json") ? "json" : "csv"); setResult(null); }
            e.target.value = "";
          }} />
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}><FileUp />{t("studio.d.loadFile")}</button>
        </div>
      </div>
      <Field label={t("studio.source")}>
        {({ id }) => <input id={id} className="input" value={source} onChange={(e) => setSource(e.target.value)} placeholder={t("studio.sourcePlaceholder")} maxLength={120} />}
      </Field>
      {err !== null && <div className="alert alert-error" role="alert">{errorText(err)}{(err as ApiError).fields?.data && <div className="en">{(err as ApiError).fields.data}</div>}</div>}
      <div className="row">
        <button type="button" className="btn btn-secondary" onClick={() => run(true)} disabled={busy || !data.trim()}><Search />{t("studio.imp.preview")}</button>
      </div>

      {result && (
        <div className="imp-result" aria-live="polite">
          <div className="row" style={{ gap: 16 }}>
            <b className="ok">{t("studio.imp.result", { n: result.valid })}</b>
            {!!result.updated && <span>{t("studio.imp.updated", { n: result.updated })}</span>}
            {!!result.duplicates && <span className="subtle">{t("studio.imp.duplicates", { n: result.duplicates })}</span>}
            {result.errors.length > 0 && <span className="bad">{t("studio.imp.errors", { n: result.errors.length })}</span>}
          </div>
          {result.errors.length > 0 && (
            <ul className="imp-errors">
              {result.errors.map((e) => <li key={e.row}><b>{t("studio.imp.row", { n: e.row })}</b> <span className="en">{e.text}</span> — <span className="en">{e.message}</span></li>)}
            </ul>
          )}
          {result.preview.length > 0 && (
            <div className="imp-table-wrap">
              <table className="imp-table en">
                <thead><tr>{Object.keys(result.preview[0]).map((k) => <th key={k}>{k}</th>)}</tr></thead>
                <tbody>
                  {result.preview.slice(0, 50).map((r, i) => (
                    <tr key={i}>{Object.values(r).map((v, j) => <td key={j}>{Array.isArray(v) ? v.join(" | ") : String(v ?? "")}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {total > 0 && (
            <>
              <label className="check"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />{t("studio.imp.rights")}</label>
              <div><button type="button" className="btn btn-primary" disabled={!rights || busy} onClick={() => run(false)}><Upload />{t("studio.imp.save", { n: total })}</button></div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** One chip per value found in the list, with how many there are. Nothing to pick from: no chips. */
function FilterChips({ values, value, onPick, name }: { values: string[]; value: string; onPick: (v: string) => void; name: (v: string) => string }) {
  const { t, fmt } = useI18n();
  const kinds = [...new Set(values)].sort();
  if (kinds.length < 2) return null;
  return (
    <div className="sd-chips" role="group" aria-label={t("student.show")}>
      <button type="button" className="chip" aria-pressed={!value} onClick={() => onPick("")}>{t("studio.all")} <span className="num">{fmt.num(values.length)}</span></button>
      {kinds.map((k) => <button key={k} type="button" className="chip" aria-pressed={value === k} onClick={() => onPick(value === k ? "" : k)}>{name(k)} <span className="num">{fmt.num(values.filter((x) => x === k).length)}</span></button>)}
    </div>
  );
}

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  return <input type="search" className="input" style={{ maxWidth: 260 }} value={value} onChange={(e) => onChange(e.target.value)} placeholder={t("studio.search")} aria-label={t("studio.search")} />;
}

function Toolbar({ children, onAdd, onImport }: { children?: ReactNode; onAdd: () => void; onImport?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="studio-tools">
      {children}
      <span className="grow" />
      {onImport && <button type="button" className="btn btn-secondary" onClick={onImport}><Upload />{t("studio.import")}</button>}
      <button type="button" className="btn btn-primary" onClick={onAdd}><Plus />{t("studio.add")}</button>
    </div>
  );
}

/* ------------------------------------------------------------------ questions */
function QuestionForm({ initial, onSaved, onCancel }: { initial?: StudioQuestion; onSaved: () => void; onCancel: () => void }) {
  const { t, errorText } = useI18n();
  const [part, setPart] = useState(initial?.part ?? 1);
  const [text, setText] = useState(initial?.text ?? "");
  const [cue, setCue] = useState((initial?.cue_points ?? []).join("\n"));
  const [topics, setTopics] = useState((initial?.topics ?? []).map((x) => x.slug).join(", "));
  const [source, setSource] = useState(initial?.source ?? "");
  const [active, setActive] = useState(initial?.is_active ?? true);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api.studio.saveQuestion({ part, text, cue_points: lines(cue), topics: commas(topics), source, is_active: active }, initial?.id); onSaved(); }
    catch (x) { setErr(x); } finally { setBusy(false); }
  }
  return (
    <form className="stack" onSubmit={submit}>
      <h2>{initial ? t("studio.edit") : t("studio.add")}</h2>
      {err !== null && <div className="alert alert-error">{errorText(err)}</div>}
      <div className="seg" role="group" aria-label={t("studio.q.part")}>
        {[1, 2, 3].map((p) => <button key={p} type="button" aria-pressed={part === p} onClick={() => setPart(p as 1)}>{t("part.label", { n: p })}</button>)}
      </div>
      <Field label={t("studio.q.text")}>{({ id }) => <textarea id={id} className="textarea en" rows={2} value={text} onChange={(e) => setText(e.target.value)} required minLength={8} />}</Field>
      {part === 2 && <Field label={t("studio.q.cue")}>{({ id }) => <textarea id={id} className="textarea en" rows={4} value={cue} onChange={(e) => setCue(e.target.value)} />}</Field>}
      <Field label={t("studio.q.topics")}>{({ id }) => <input id={id} className="input en" value={topics} onChange={(e) => setTopics(e.target.value)} required />}</Field>
      <Field label={t("studio.source")}>{({ id }) => <input id={id} className="input" value={source} onChange={(e) => setSource(e.target.value)} placeholder={t("studio.sourcePlaceholder")} />}</Field>
      <label className="check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />{t("studio.active")}</label>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>{t("action.cancel")}</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>{t("action.save")}</button>
      </div>
    </form>
  );
}

function QuestionsTab({ add, from }: { add: boolean; from: string }) {
  const { t, topicName, errorText } = useI18n();
  const toast = useToast();
  const act = useAct();
  const [q, setQ] = useState("");
  const [part, setPart] = useState<number | "">("");
  const [source, setSource] = useState(from);
  const [limit, setLimit] = useState(100);
  const dq = useDebounced(q, 250);
  const list = useQuery(() => api.studio.questions({ q: dq, part: part || undefined, source: source || undefined, limit }), [dq, part, source, limit]);
  const ov = useQuery(() => api.studio.overview(), []);
  const [editing, setEditing] = useState<StudioQuestion | "new" | null>(add ? "new" : null);
  const [importing, setImporting] = useState(false);
  const [deleting, setDeleting] = useState<StudioQuestion | null>(null);
  async function toggle(x: StudioQuestion) {
    try { await api.studio.saveQuestion({ ...x, topics: x.topics.map((k) => k.slug), is_active: !x.is_active }, x.id); list.reload(); } catch (e) { toast(errorText(e)); }
  }
  return (
    <>
      <Toolbar onAdd={() => setEditing("new")} onImport={() => setImporting(true)}>
        <SearchBox value={q} onChange={setQ} />
        <div className="seg" role="group" aria-label={t("studio.q.part")}>
          {(["", 1, 2, 3] as const).map((p) => <button key={p} type="button" aria-pressed={part === p} onClick={() => setPart(p)}>{p ? t("part.short", { n: p }) : t("studio.all")}</button>)}
        </div>
        <select className="select" style={{ width: "auto" }} value={source} onChange={(e) => setSource(e.target.value)} aria-label={t("studio.source")}>
          <option value="">{t("studio.source")}: {t("studio.all")}</option>
          {ov.data?.question_sources.map((s) => <option key={s.source} value={s.source}>{s.source} ({s.count})</option>)}
        </select>
      </Toolbar>
      {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data ? <Skeleton h={200} r={14} /> : (
        <>
          <p className="subtle" style={{ margin: "8px 0" }}>{t("studio.count", { n: list.data.total })}</p>
          <ul className="studio-list">
            {list.data.items.map((x) => (
              <li key={x.id} className={x.is_active ? "" : "is-inactive"}>
                <PartTag part={x.part} />
                <div className="grow">
                  <b className="en">{x.text}</b>
                  <span className="subtle">{x.topics.map(topicName).join(", ")} · {x.source}{!x.is_active && ` · ${t("studio.hidden")}`}</span>
                </div>
                <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => toggle(x)} title={t(x.is_active ? "studio.hide" : "studio.show")} aria-label={t(x.is_active ? "studio.hide" : "studio.show")}>{x.is_active ? <Eye /> : <EyeOff />}</button>
                <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setEditing(x)} aria-label={t("studio.edit")}><Pencil /></button>
                <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setDeleting(x)} aria-label={t("studio.delete")}><Trash2 /></button>
              </li>
            ))}
          </ul>
          {list.data.total > list.data.items.length && limit < 1000 && <button type="button" className="btn btn-secondary sd-more" disabled={list.loading} onClick={() => setLimit(limit + 100)}>{t("action.loadMore")}</button>}
        </>
      )}
      <Modal open={editing !== null} onClose={() => setEditing(null)} wide>
        {editing !== null && <QuestionForm initial={editing === "new" ? undefined : editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); toast(t("studio.saved")); list.reload(); ov.reload(); }} />}
      </Modal>
      <Modal open={importing} onClose={() => setImporting(false)} wide>
        {importing && <ImportPanel kind="questions" templates={[{ label: "CSV", href: "/templates/questions.csv" }, { label: "JSON", href: "/templates/questions.json" }]}
          onDone={() => { setImporting(false); list.reload(); ov.reload(); }} />}
      </Modal>
      <ConfirmDialog open={!!deleting} title={t("studio.deleteTitle")} body={deleting?.text ?? ""} confirmLabel={t("studio.delete")} onCancel={() => setDeleting(null)}
        onConfirm={() => act(async () => { const d = deleting!; setDeleting(null); const r = await api.studio.deleteQuestion(d.id); toast(r.result === "deactivated" ? t("studio.deactivated") : t("studio.deleted")); list.reload(); ov.reload(); })} />
    </>
  );
}

/* ------------------------------------------------------------------ dictionary */
function WordForm({ initial, onSaved, onCancel }: { initial?: CuratedWord; onSaved: () => void; onCancel: () => void }) {
  const { t, errorText } = useI18n();
  const [f, setF] = useState({
    word: initial?.word ?? "", part_of_speech: initial?.part_of_speech ?? "", ipa: initial?.ipa ?? "", level: initial?.level ?? "",
    entry_type: initial?.entry_type ?? "word", meaning: initial?.meaning ?? "", meaning_fa: initial?.meaning_fa ?? "",
    examples: (initial?.examples ?? []).join("\n"), synonyms: (initial?.synonyms ?? []).join(", "), antonyms: (initial?.antonyms ?? []).join(", "),
    collocations: (initial?.collocations ?? []).join("\n"), notes: initial?.notes ?? "", source: initial?.source ?? "",
  });
  const [err, setErr] = useState<unknown>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null);
    try {
      await api.studio.saveWord({ ...f, entry_type: f.entry_type as CuratedWord["entry_type"], examples: lines(f.examples), synonyms: commas(f.synonyms),
        antonyms: commas(f.antonyms), collocations: lines(f.collocations) }, initial?.id);
      onSaved();
    } catch (x) { setErr(x); }
  }
  return (
    <form className="stack" onSubmit={submit}>
      <h2>{initial ? t("studio.edit") : t("studio.add")}</h2>
      {err !== null && <div className="alert alert-error">{errorText(err)}</div>}
      <div className="grid-2">
        <Field label={t("studio.w.word")}>{({ id }) => <input id={id} className="input en" value={f.word} onChange={set("word")} required />}</Field>
        <Field label={t("studio.w.ipa")}>{({ id }) => <input id={id} className="input en" value={f.ipa} onChange={set("ipa")} placeholder="/ˈwɜːd/" />}</Field>
      </div>
      <div className="grid-2" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
        <Field label={t("studio.w.pos")}>{({ id }) => <input id={id} className="input en" value={f.part_of_speech} onChange={set("part_of_speech")} placeholder="noun" />}</Field>
        <Field label={t("studio.w.level")}>{({ id }) => <select id={id} className="select" value={f.level} onChange={set("level")}><option value="">—</option>{["A1", "A2", "B1", "B2", "C1", "C2"].map((l) => <option key={l}>{l}</option>)}</select>}</Field>
        <Field label={t("studio.w.type")}>{({ id }) => <select id={id} className="select" value={f.entry_type} onChange={set("entry_type")}>{["word", "collocation", "idiom", "phrasal_verb", "expression"].map((x) => <option key={x} value={x}>{t(`vocab.type.${x}` as Key)}</option>)}</select>}</Field>
      </div>
      <Field label={t("studio.w.meaning")}>{({ id }) => <textarea id={id} className="textarea en" rows={2} value={f.meaning} onChange={set("meaning")} />}</Field>
      <Field label={t("studio.w.meaningFa")}>{({ id }) => <textarea id={id} className="textarea" dir="rtl" lang="fa" rows={2} value={f.meaning_fa} onChange={set("meaning_fa")} />}</Field>
      <Field label={t("studio.w.examples")}>{({ id }) => <textarea id={id} className="textarea en" rows={3} value={f.examples} onChange={set("examples")} />}</Field>
      <div className="grid-2">
        <Field label={t("studio.w.synonyms")}>{({ id }) => <input id={id} className="input en" value={f.synonyms} onChange={set("synonyms")} />}</Field>
        <Field label={t("studio.w.antonyms")}>{({ id }) => <input id={id} className="input en" value={f.antonyms} onChange={set("antonyms")} />}</Field>
      </div>
      <Field label={t("studio.w.collocations")}>{({ id }) => <textarea id={id} className="textarea en" rows={3} value={f.collocations} onChange={set("collocations")} />}</Field>
      <div className="grid-2">
        <Field label={t("studio.w.notes")}>{({ id }) => <input id={id} className="input" value={f.notes} onChange={set("notes")} dir="auto" />}</Field>
        <Field label={t("studio.source")}>{({ id }) => <input id={id} className="input" value={f.source} onChange={set("source")} placeholder={t("studio.sourcePlaceholder")} />}</Field>
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>{t("action.cancel")}</button>
        <button type="submit" className="btn btn-primary">{t("action.save")}</button>
      </div>
    </form>
  );
}

function WordsTab({ add }: { add: boolean }) {
  const { t } = useI18n();
  const toast = useToast();
  const act = useAct();
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 250);
  const list = useQuery(() => api.studio.words({ q: dq }), [dq]);
  const [editing, setEditing] = useState<CuratedWord | "new" | null>(add ? "new" : null);
  const [importing, setImporting] = useState(false);
  const [deleting, setDeleting] = useState<CuratedWord | null>(null);
  return (
    <>
      <Toolbar onAdd={() => setEditing("new")} onImport={() => setImporting(true)}>
        <SearchBox value={q} onChange={setQ} />
      </Toolbar>
      {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data ? <Skeleton h={200} r={14} /> : list.data.items.length === 0 ? (
        <div className="studio-empty"><Illo name="notebook" size={140} /><p className="muted">{t("studio.ov.how2")}</p></div>
      ) : (
        <ul className="studio-list">
          {list.data.items.map((w) => (
            <li key={w.id}>
              {w.level ? <span className="level-tag" data-level={w.level}><b>{w.level}</b></span> : <span className="part-tag">—</span>}
              <div className="grow"><b className="en">{w.word}</b><span className="subtle">{w.meaning || w.meaning_fa}{w.source && ` · ${w.source}`}</span></div>
              <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setEditing(w)} aria-label={t("studio.edit")}><Pencil /></button>
              <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setDeleting(w)} aria-label={t("studio.delete")}><Trash2 /></button>
            </li>
          ))}
        </ul>
      )}
      <Modal open={editing !== null} onClose={() => setEditing(null)} wide>
        {editing !== null && <WordForm initial={editing === "new" ? undefined : editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); toast(t("studio.saved")); list.reload(); }} />}
      </Modal>
      <Modal open={importing} onClose={() => setImporting(false)} wide>
        {importing && <ImportPanel kind="words" templates={[{ label: "CSV", href: "/templates/dictionary.csv" }]} onDone={() => { setImporting(false); list.reload(); }} />}
      </Modal>
      <ConfirmDialog open={!!deleting} title={t("studio.deleteTitle")} body={deleting?.word ?? ""} confirmLabel={t("studio.delete")} onCancel={() => setDeleting(null)}
        onConfirm={() => act(async () => { const d = deleting!; setDeleting(null); await api.studio.deleteWord(d.id); toast(t("studio.deleted")); list.reload(); })} />
    </>
  );
}

/* ------------------------------------------------------------------ library */
function ContentForm({ initial, onSaved, onCancel }: { initial?: StudioContent; onSaved: () => void; onCancel: () => void }) {
  const { t, errorText } = useI18n();
  const [f, setF] = useState({
    kind: initial?.kind ?? "story", level: initial?.level ?? "B1", title: initial?.title ?? "", summary: initial?.summary ?? "",
    body_text: initial?.body_text ?? "", expressions_text: initial?.expressions_text ?? "", topics: (initial?.topics ?? []).map((x) => x.slug).join(", "),
    minutes: initial?.minutes ?? 0, external_url: initial?.external_url ?? "", attribution: initial?.attribution ?? "",
  });
  const [err, setErr] = useState<unknown>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null);
    try { await api.studio.saveContent({ ...f, minutes: Number(f.minutes) || 0, topics: commas(f.topics) }, initial?.id); onSaved(); }
    catch (x) { setErr(x); }
  }
  return (
    <form className="stack" onSubmit={submit}>
      <h2>{initial ? t("studio.edit") : t("studio.add")}</h2>
      {err !== null && <div className="alert alert-error">{errorText(err)}{(err as ApiError).fields?.body_text && <div className="en">{(err as ApiError).fields.body_text}</div>}</div>}
      <div className="grid-2" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
        <Field label={t("studio.c.kind")}>{({ id }) => <select id={id} className="select" value={f.kind} onChange={set("kind")}>{["story", "audiobook", "podcast", "reader"].map((k) => <option key={k} value={k}>{t(`listen.kind1.${k}` as Key)}</option>)}</select>}</Field>
        <Field label={t("studio.w.level")}>{({ id }) => <select id={id} className="select" value={f.level} onChange={set("level")}>{["A1", "A2", "B1", "B2", "C1", "C2"].map((l) => <option key={l}>{l}</option>)}</select>}</Field>
        <Field label={t("studio.c.minutes")}>{({ id }) => <input id={id} type="number" min={0} max={180} className="input" value={f.minutes} onChange={set("minutes")} />}</Field>
      </div>
      <Field label={t("studio.c.title")}>{({ id }) => <input id={id} className="input en" value={f.title} onChange={set("title")} required />}</Field>
      <Field label={t("studio.c.summary")}>{({ id }) => <input id={id} className="input en" value={f.summary} onChange={set("summary")} />}</Field>
      <Field label={t("studio.c.body")} hint={t("studio.c.bodyHint")}>{({ id, describedBy }) => <textarea id={id} className="textarea en" rows={10} value={f.body_text} onChange={set("body_text")} aria-describedby={describedBy} />}</Field>
      <Field label={t("studio.c.expressions")}>{({ id }) => <textarea id={id} className="textarea en" rows={4} value={f.expressions_text} onChange={set("expressions_text")} />}</Field>
      <div className="grid-2">
        <Field label={t("studio.q.topics")}>{({ id }) => <input id={id} className="input en" value={f.topics} onChange={set("topics")} />}</Field>
        <Field label={t("studio.c.attribution")}>{({ id }) => <input id={id} className="input" value={f.attribution} onChange={set("attribution")} />}</Field>
      </div>
      <Field label={t("studio.c.url")}>{({ id }) => <input id={id} className="input en" type="url" value={f.external_url} onChange={set("external_url")} placeholder="https://" />}</Field>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>{t("action.cancel")}</button>
        <button type="submit" className="btn btn-primary">{t("action.save")}</button>
      </div>
    </form>
  );
}

function ContentTab({ add }: { add: boolean }) {
  const { t } = useI18n();
  const toast = useToast();
  const act = useAct();
  const list = useQuery(() => api.studio.content(), []);
  const [q, setQ] = useState("");
  const [level, setLevel] = useState("");
  const shown = list.data?.filter((c) => (!level || c.level === level) && c.title.toLowerCase().includes(q.trim().toLowerCase()));
  const [editing, setEditing] = useState<StudioContent | "new" | null>(add ? "new" : null);
  const [importing, setImporting] = useState(false);
  const [deleting, setDeleting] = useState<StudioContent | null>(null);
  return (
    <>
      <Toolbar onAdd={() => setEditing("new")} onImport={() => setImporting(true)}><SearchBox value={q} onChange={setQ} /></Toolbar>
      <FilterChips values={list.data?.map((c) => c.level) ?? []} value={level} onPick={setLevel} name={(l) => l} />
      {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !shown ? <Skeleton h={200} r={14} /> : !shown.length ? <p className="muted">{t("studio.noMatch")}</p> : (
        <ul className="studio-list" key={level}>
          {shown.map((c) => (
            <li key={c.id}>
              <span className="level-tag" data-level={c.level}><b>{c.level}</b></span>
              <div className="grow"><b className="en">{c.title}</b><span className="subtle">{t(`listen.kind1.${c.kind}` as Key)} · {t("listen.minutes", { n: c.minutes })}{c.attribution && ` · ${c.attribution}`}</span></div>
              <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setEditing(c)} aria-label={t("studio.edit")}><Pencil /></button>
              <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setDeleting(c)} aria-label={t("studio.delete")}><Trash2 /></button>
            </li>
          ))}
        </ul>
      )}
      <Modal open={editing !== null} onClose={() => setEditing(null)} wide>
        {editing !== null && <ContentForm initial={editing === "new" ? undefined : editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); toast(t("studio.saved")); list.reload(); }} />}
      </Modal>
      <Modal open={importing} onClose={() => setImporting(false)} wide>
        {importing && <ImportPanel kind="content" templates={[{ label: "JSON", href: "/templates/library.json" }]} onDone={() => { setImporting(false); list.reload(); }} />}
      </Modal>
      <ConfirmDialog open={!!deleting} title={t("studio.deleteTitle")} body={deleting?.title ?? ""} confirmLabel={t("studio.delete")} onCancel={() => setDeleting(null)}
        onConfirm={() => act(async () => { const d = deleting!; setDeleting(null); await api.studio.deleteContent(d.id); toast(t("studio.deleted")); list.reload(); })} />
    </>
  );
}

/* ------------------------------------------------------------------ reference library (RAG) */
function DocForm({ initial, onSaved, onCancel }: { initial?: StudioDoc; onSaved: () => void; onCancel: () => void }) {
  const { t, errorText } = useI18n();
  const [f, setF] = useState({ title: initial?.title ?? "", kind: initial?.kind ?? "notes", source: initial?.source ?? "", part: initial?.part ?? "", text: initial?.text ?? "" });
  const [rights, setRights] = useState(!!initial);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api.studio.saveDoc({ ...f, part: f.part ? Number(f.part) : null, rights_confirmed: rights }, initial?.id); onSaved(); }
    catch (x) { setErr(x); } finally { setBusy(false); }
  }
  return (
    <form className="stack" onSubmit={submit}>
      <h2>{initial ? t("studio.edit") : t("studio.add")}</h2>
      <div className="alert alert-warning"><AlertTriangle aria-hidden="true" /><span>{t("studio.rights")}</span></div>
      {err !== null && <div className="alert alert-error">{errorText(err)}</div>}
      <Field label={t("studio.d.title")}>{({ id }) => <input id={id} className="input" value={f.title} onChange={set("title")} required dir="auto" />}</Field>
      <div className="grid-2" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
        <Field label={t("studio.d.kind")}>{({ id }) => <select id={id} className="select" value={f.kind} onChange={set("kind")}>{["sample_answer", "band_notes", "vocabulary", "tips", "notes", "writing_task1", "writing_task2", "teacher_evaluation"].map((k) => <option key={k} value={k}>{t(`studio.d.kind.${k}` as Key)}</option>)}</select>}</Field>
        <Field label={t("studio.d.part")}>{({ id }) => <select id={id} className="select" value={f.part} onChange={set("part")}><option value="">{t("studio.d.anyPart")}</option>{[1, 2, 3].map((p) => <option key={p} value={p}>{t("part.label", { n: p })}</option>)}</select>}</Field>
        <Field label={t("studio.source")}>{({ id }) => <input id={id} className="input" value={f.source} onChange={set("source")} placeholder={t("studio.sourcePlaceholder")} />}</Field>
      </div>
      <Field label={t("studio.d.text")} hint={t("studio.d.textHint")}>{({ id, describedBy }) => <textarea id={id} className="textarea" rows={12} value={f.text} onChange={set("text")} aria-describedby={describedBy} dir="auto" required minLength={20} />}</Field>
      <div className="row">
        <input ref={fileRef} type="file" accept=".txt,.md" hidden onChange={async (e) => { const fl = e.target.files?.[0]; if (fl) setF({ ...f, text: await readFile(fl), title: f.title || fl.name.replace(/\.(txt|md)$/, "") }); e.target.value = ""; }} />
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}><FileUp />{t("studio.d.loadFile")}</button>
        <a className="btn btn-quiet btn-sm" href="/templates/reference-notes.md" download><Download />{t("studio.imp.template")}</a>
      </div>
      <label className="check"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />{t("studio.imp.rights")}</label>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>{t("action.cancel")}</button>
        <button type="submit" className="btn btn-primary" disabled={busy || !rights}>{t("action.save")}</button>
      </div>
    </form>
  );
}

function DocsTab({ add }: { add: boolean }) {
  const { t, fmt } = useI18n();
  const toast = useToast();
  const act = useAct();
  const list = useQuery(() => api.studio.docs(), []);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const shown = list.data?.filter((d) => (!kind || d.kind === kind) && `${d.title} ${d.source}`.toLowerCase().includes(q.trim().toLowerCase())) ?? [];
  const [editing, setEditing] = useState<StudioDoc | "new" | null>(add ? "new" : null);
  const [deleting, setDeleting] = useState<StudioDoc | null>(null);
  const [probe, setProbe] = useState("");
  const dp = useDebounced(probe, 350);
  const hits = useQuery(() => (dp.trim().length > 2 ? api.studio.searchDocs(dp) : Promise.resolve(null)), [dp]);
  return (
    <>
      <Toolbar onAdd={() => setEditing("new")}><SearchBox value={q} onChange={setQ} /></Toolbar>
      <FilterChips values={list.data?.map((d) => d.kind) ?? []} value={kind} onPick={setKind} name={(k) => t(`studio.d.kind.${k}` as Key)} />
      <div className="studio-cols">
        <section>
          {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data ? <Skeleton h={200} r={14} /> : list.data.length === 0 ? (
            <div className="studio-empty"><Illo name="books" size={150} /><p className="muted">{t("studio.ov.how4")}</p></div>
          ) : !shown.length ? <p className="muted">{t("studio.noMatch")}</p> : (
            <ul className="studio-list" key={kind}>
              {shown.map((d) => (
                <li key={d.id}>
                  <span className="chip">{t(`studio.d.kind.${d.kind}` as Key)}</span>
                  <div className="grow"><b dir="auto">{d.title}</b><span className="subtle">{t("studio.d.passages", { n: d.chunks })}{d.part ? ` · ${t("part.label", { n: d.part })}` : ""}{d.source && ` · ${d.source}`} · {fmt.dateShort(d.updated_at)}</span></div>
                  <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => act(async () => setEditing(await api.studio.doc(d.id)))} aria-label={t("studio.edit")}><Pencil /></button>
                  <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setDeleting(d)} aria-label={t("studio.delete")}><Trash2 /></button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rag-probe">
          <h3>{t("studio.d.test")}</h3>
          <input type="search" className="input en" value={probe} onChange={(e) => setProbe(e.target.value)} placeholder={t("studio.d.testPlaceholder")} aria-label={t("studio.d.test")} />
          {hits.data === null || hits.data === undefined ? null : hits.data.length === 0 ? <p className="subtle">{t("studio.d.noHits")}</p> : (
            <ol className="rag-hits">
              {hits.data.map((h) => (
                <li key={h.chunk_id}><div className="row-between"><b dir="auto">{h.title}</b><span className="subtle">{t("studio.d.score", { n: h.score })}</span></div><p dir="auto">{h.text.slice(0, 320)}{h.text.length > 320 && "…"}</p></li>
              ))}
            </ol>
          )}
        </section>
      </div>
      <Modal open={editing !== null} onClose={() => setEditing(null)} wide>
        {editing !== null && <DocForm initial={editing === "new" ? undefined : editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); toast(t("studio.saved")); list.reload(); }} />}
      </Modal>
      <ConfirmDialog open={!!deleting} title={t("studio.deleteTitle")} body={deleting?.title ?? ""} confirmLabel={t("studio.delete")} onCancel={() => setDeleting(null)}
        onConfirm={() => act(async () => { const d = deleting!; setDeleting(null); await api.studio.deleteDoc(d.id); toast(t("studio.deleted")); list.reload(); })} />
    </>
  );
}

/* ------------------------------------------------------------------ overview */
function ReviewsTab() {
  const { t, fmt } = useI18n();
  const act = useAct();
  const { data: rows, error, reload, setData } = useQuery(() => api.studioReviews(), []);
  const toggle = (r: PublicReview) => act(async () => {
    const u = await api.moderateReview(r.id, !r.hidden);
    setData((xs) => xs && xs.map((x) => (x.id === r.id ? u : x)));
  });
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!rows) return <p className="muted">…</p>;
  if (!rows.length) return <p className="muted">{t("reviews.studioEmpty")}</p>;
  return (
    <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
      {rows.map((r) => (
        <li key={r.id} className={`rv-mod ${r.hidden ? "is-hidden" : ""}`}>
          <div className="rv-mod-top"><b>{r.name}</b><Stars value={r.rating} /><span className="subtle">{fmt.dateShort(r.updated_at)}</span>
            {r.hidden && <span className="chip">{t("reviews.hiddenChip")}</span>}</div>
          <p dir="auto">{r.text}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggle(r)}>{r.hidden ? t("reviews.show") : t("reviews.hide")}</button>
        </li>
      ))}
    </ul>
  );
}

function MembersTab() {
  const { t, fmt, errorText } = useI18n();
  const toast = useToast();
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 300);
  const list = useQuery(() => api.studioMembers(dq), [dq]);
  const rows = list.loading ? undefined : list.data;
  const [days, setDays] = useState(365);
  async function set(m: StudioMember, d: number | null) {
    try {
      const u = await api.setMember(m.id, d);
      list.setData((xs) => xs && xs.map((x) => (x.id === u.id ? { ...x, ...u } : x)));
      toast(d === null ? t("studio.members.removed", { name: u.name }) : t("studio.members.granted", { name: u.name }));
    } catch (e) { toast(errorText(e)); }
  }
  return (
    <div className="stack">
      <p className="muted">{t("studio.members.intro")}</p>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <input className="input" style={{ flex: "1 1 260px" }} type="search" dir="ltr" placeholder={t("studio.members.search")}
          aria-label={t("studio.members.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" style={{ width: "auto" }} aria-label={t("studio.members.length")} value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={30}>{t("studio.members.d30")}</option>
          <option value={90}>{t("studio.members.d90")}</option>
          <option value={365}>{t("studio.members.d365")}</option>
          <option value={0}>{t("studio.members.d0")}</option>
        </select>
      </div>
      {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !rows ? <p className="muted">…</p> : !rows.length ? <p className="muted">{dq.trim() ? t("studio.members.none") : t("studio.members.empty")}</p> : (
        <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
          {rows.map((m) => (
            <li key={m.id} className="rv-mod">
              <div className="rv-mod-top"><span className="sd-face" aria-hidden="true">{m.name.trim().charAt(0)}</span><b>{m.name}</b><span className="subtle" dir="ltr">{m.email}</span>
                {!!m.waiting && <span className="chip chip-waiting">{t("student.left", { n: fmt.num(m.waiting) })}</span>}
                {m.premium && <span className="chip">{m.premium_until ? t("studio.members.until", { date: fmt.dateShort(m.premium_until) }) : t("studio.members.forever")}</span>}</div>
              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                <Link className="btn btn-primary btn-sm" to={`/app/studio/student/${m.id}`}>{t("student.open")}</Link>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => set(m, days)}>{m.premium ? t("studio.members.extend") : t("studio.members.grant")}</button>
                {m.premium && <button type="button" className="btn btn-secondary btn-sm" onClick={() => set(m, null)}>{t("studio.members.remove")}</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** How the AI's marks hold up against the teacher's own bands, and with the students who read the feedback. */
function MarkingCheck() {
  const { t, fmt } = useI18n();
  const q = useQuery(() => api.marking(), []);
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <Skeleton h={120} r={14} />;
  return (
    <section>
      <h2 className="h-sec">{t("marking.title")}</h2>
      <p className="muted" style={{ marginBottom: 12 }}>{t("marking.sub")}</p>
      <table className="stats-table">
        <thead><tr><th scope="col">{t("marking.skill")}</th><th scope="col">{t("marking.gap")}</th><th scope="col">{t("marking.helpful")}</th></tr></thead>
        <tbody>
          {(["speaking", "writing"] as const).map((k) => {
            const m = q.data![k], gap = m.gap, votes = m.helpful + m.not_helpful;
            return (
              <tr key={k}>
                <th scope="row">{t(`sim.skill.${k}` as Key)}</th>
                <td>{gap === null ? t("marking.none") : <>
                  {gap === 0 ? t("marking.equal") : t(gap > 0 ? "marking.higher" : "marking.lower", { n: fmt.num(Math.abs(gap)) })}
                  <span className="subtle"> · {t("marking.answers", { n: fmt.num(m.compared) })}</span></>}</td>
                <td>{votes ? t("marking.votes", { n: fmt.num(m.helpful), total: fmt.num(votes) }) : t("marking.none")}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function StatsTab({ q }: { q: QueryState<SiteStats> }) {
  const { t, fmt, errorText } = useI18n();
  const toast = useToast();
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <Skeleton h={200} r={14} />;
  const d = q.data;
  async function fixed(id: number) {
    try { await api.errorFixed(id); q.reload(); } catch (e) { toast(errorText(e)); }
  }
  return (
    <div className="stack" style={{ gap: 32 }}>
      <div><Visitors d={d} /><p className="subtle" style={{ marginTop: 8 }}>{t("studio.stats.note")}</p></div>
      <MarkingCheck />
      <section>
        <h2 className="h-sec">{t("studio.stats.errors")}</h2>
        <p className="muted" style={{ marginBottom: 12 }}>{t(d.alerts_on ? "studio.stats.alertsOn" : "studio.stats.alertsOff")}</p>
        {!d.errors.length ? <p>{t("studio.stats.noErrors")}</p> : (
          <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
            {d.errors.map((e) => (
              <li key={e.id} className="rv-mod">
                <div className="rv-mod-top"><span className="chip">{t(e.source === "server" ? "studio.stats.server" : "studio.stats.browser")}</span>
                  <span className="subtle">{t("studio.stats.times", { n: e.count })} · {t("studio.stats.last", { date: fmt.dateTime(e.last_seen) })}</span></div>
                <b dir="ltr" style={{ overflowWrap: "anywhere" }}>{e.title}</b>
                <span className="mono subtle" dir="ltr">{e.path}</span>
                {e.detail && <details><summary>{t("studio.stats.details")}</summary><pre className="mono" dir="ltr" style={{ overflowX: "auto", maxHeight: 320 }}>{e.detail}</pre></details>}
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => fixed(e.id)}>{t("studio.stats.fixed")}</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="studio-cols">
        {([["studio.stats.pages", d.pages], ["studio.stats.from", d.referrers]] as const).map(([title, rows]) => <section key={title}><h2 className="h-sec">{t(title)}</h2><BarList rows={rows} /></section>)}
      </div>
      <details>
        <summary>{t("studio.stats.days")}</summary>
        <table className="stats-table">
          <thead><tr><th scope="col">{t("studio.stats.day")}</th><th scope="col">{t("studio.stats.people")}</th><th scope="col">{t("studio.stats.views")}</th></tr></thead>
          <tbody>{d.days.map((x) => <tr key={x.day}><th scope="row">{fmt.dateShort(`${x.day}T12:00`)}</th><td>{fmt.num(x.visitors)}</td><td>{fmt.num(x.views)}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}

function NewsTab() {
  const { t, errorText } = useI18n();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try {
      const r = await api.sendNews({ title: title.trim(), body: body.trim(), link: link.trim() });
      toast(t("studio.news.sent", { n: r.sent }));
      setTitle(""); setBody(""); setLink("");
    } catch (e) { toast(errorText(e)); }
    finally { setBusy(false); setConfirm(false); }
  }
  return (
    <div className="sd-news">
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (title.trim()) setConfirm(true); }}>
      <p className="muted">{t("studio.news.intro")}</p>
      <Field label={t("studio.news.title")}>
        {({ id }) => <input id={id} className="input" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />}
      </Field>
      <Field label={t("studio.news.body")}>
        {({ id }) => <textarea id={id} className="input" rows={5} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />}
      </Field>
      <Field label={t("studio.news.link")} hint={t("studio.news.linkHint")}>
        {({ id, describedBy }) => <input id={id} aria-describedby={describedBy} className="input" maxLength={300} dir="ltr" placeholder="/app/plans" value={link} onChange={(e) => setLink(e.target.value)} />}
      </Field>
      <div><button type="submit" className="btn btn-primary" disabled={!title.trim()}>{t("studio.news.send")}</button></div>
      <ConfirmDialog open={confirm} danger={false} busy={busy} title={t("studio.news.confirmTitle")} body={t("studio.news.confirmBody")}
        confirmLabel={t("studio.news.send")} onCancel={() => setConfirm(false)} onConfirm={send} />
    </form>
    <section className="sd-news-look">
      <h2 className="h-sec">{t("studio.news.look")}</h2>
      <div className="notif is-unread">
        <span className="notif-mark" aria-hidden="true"><Bell /></span>
        <div className="notif-text">
          <p className="notif-title" dir="auto">{title.trim() || t("studio.news.title")}</p>
          <p className="notif-body" dir="auto">{body.trim() || t("studio.news.body")}</p>
          {link.trim() && <div className="row notif-actions"><span className="btn btn-quiet btn-sm">{t("notif.open")}</span></div>}
        </div>
      </div>
    </section>
    </div>
  );
}

export default function Studio() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.includes(params.get("tab") as Tab) ? params.get("tab") : "overview") as Tab;
  const [add, setAdd] = useState<Tab | null>(null);  // "Add" on the overview opens that tab with its form
  const members = useQuery(() => (user?.is_admin ? api.studioMembers("") : Promise.resolve([])), [tab === "overview"]);
  const stats = useQuery(() => (user?.is_admin ? api.siteStats() : Promise.reject(new Error())), []);
  const slots = useQuery(() => (user?.is_admin ? api.studioMockSlots() : Promise.resolve([])), [tab === "bookings"]);
  useDocumentTitle(t("studio.title"));
  if (!user?.is_admin) return <Navigate to="/app" replace />;
  return (
    <>
      <PageHeader title={t("studio.title")} sub={t("studio.sub")} />
      <StudioNav tab={tab} onGo={() => setAdd(null)} badges={{ bookings: slots.data?.filter(needsTeacher).length, members: members.data?.filter((m) => m.waiting).length, stats: stats.data?.errors.length }} />
      <div className="sd-panel" key={tab + (params.get("source") ?? "")}>
        {tab === "overview" ? <OverviewTab members={members} stats={stats} onAdd={(k) => { setAdd(k); setParams({ tab: k }); }} />
          : tab === "questions" ? <QuestionsTab add={add === tab} from={params.get("source") ?? ""} /> : tab === "words" ? <WordsTab add={add === tab} />
          : tab === "content" ? <ContentTab add={add === tab} /> : tab === "docs" ? <DocsTab add={add === tab} /> : tab === "reviews" ? <ReviewsTab />
          : tab === "bookings" ? <BookingsTab q={slots} /> : tab === "members" ? <MembersTab /> : tab === "stats" ? <StatsTab q={stats} /> : <NewsTab />}
      </div>
    </>
  );
}
