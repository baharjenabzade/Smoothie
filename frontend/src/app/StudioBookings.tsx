import { CalendarPlus, Download, FileUp, Sparkles, Trash2 } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ConfirmDialog, ErrorState, Field, Modal, Skeleton, useAct, useToast } from "../components/ui";
import { api } from "../lib/api";
import type { QueryState } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { StudioMockSlot } from "../lib/types";
import { CRITS, useSlotTime } from "./MockBooking";

/* The teacher's side of the mock tests: open times, confirm payments, add the link, upload the evaluation, teach the AI. */

/** What still waits for the teacher. */
export const needsTeacher = (s: StudioMockSlot) =>
  (s.status === "held" && new Date(s.held_until!) > new Date()) || (s.status === "booked" && (!s.link || new Date(s.starts_at) < new Date()));

/** The AI drafts marking notes from the evaluation; nothing is saved until the teacher has read them. */
function TeachDialog({ slot, onClose, onSaved }: { slot: StudioMockSlot; onClose: () => void; onSaved: () => void }) {
  const { t, errorText } = useI18n();
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"draft" | "save" | null>(null);
  const [err, setErr] = useState<unknown>(null);
  async function run(what: "draft" | "save", work: () => Promise<void>) {
    setBusy(what); setErr(null);
    try { await work(); } catch (e) { setErr(e); }
    setBusy(null);
  }
  return (
    <Modal open onClose={onClose} labelledBy={id}>
      <h2 id={id}>{t("bookings.teach")}</h2>
      <p className="muted">{t("bookings.teachBody")}</p>
      {err !== null && <div className="alert alert-error" role="alert">{errorText(err)}</div>}
      <div><button type="button" className="btn btn-secondary btn-sm" disabled={!!busy} onClick={() => run("draft", async () => setText((await api.draftMockNotes(slot.id)).text))}>
        {busy === "draft" ? <span className="spinner" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}{t("bookings.draft")}
      </button></div>
      <Field label={t("bookings.notes")} hint={t("bookings.notesHint")}>
        {({ id: f, describedBy }) => <textarea id={f} aria-describedby={describedBy} className="textarea" dir="auto" rows={10} maxLength={20000} value={text} onChange={(e) => setText(e.target.value)} />}
      </Field>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>{t("action.cancel")}</button>
        <button type="button" className="btn btn-primary" disabled={!!busy || text.trim().length < 20} onClick={() => run("save", async () => { await api.saveMockNotes(slot.id, text); onSaved(); })}>
          {busy === "save" && <span className="spinner" aria-hidden="true" />}{t("bookings.saveNotes")}
        </button>
      </div>
    </Modal>
  );
}

const SCORES = Array.from({ length: 19 }, (_, i) => 9 - i / 2);

/** Band scores and the evaluation file. The overall band follows the four criteria until the teacher picks another one. */
function EvaluateDialog({ slot, onClose, onSaved }: { slot: StudioMockSlot; onClose: () => void; onSaved: () => void }) {
  const { t, fmt, errorText } = useI18n();
  const id = useId();
  const [bands, setBands] = useState<Record<string, number>>(slot.bands ?? {});
  const [own, setOwn] = useState(!!slot.bands);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const set = (k: string, v: number) => {
    const next = { ...bands, [k]: v };
    if (k === "overall") setOwn(true);
    else if (!own && CRITS.every((c) => c in next)) next.overall = Math.round((CRITS.reduce((a, c) => a + next[c], 0) / 4) * 2) / 2;
    setBands(next);
  };
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await api.evaluateMock(slot.id, bands, file); onSaved(); } catch (x) { setErr(x); setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} labelledBy={id}>
      <form className="stack" onSubmit={save}>
        <h2 id={id}>{t("bookings.evaluation")}</h2>
        {err !== null && <div className="alert alert-error" role="alert">{errorText(err)}</div>}
        <div className="bk-scores">
          {([...CRITS, "overall"] as const).map((k) => (
            <Field key={k} label={t(k === "overall" ? "mock.overall" : `crit.short.${k}` as Key)}>
              {({ id: f }) => (
                <select id={f} className="select" required value={bands[k] ?? ""} onChange={(e) => set(k, Number(e.target.value))}>
                  <option value="" disabled>–</option>
                  {SCORES.map((n) => <option key={n} value={n}>{fmt.band(n)}</option>)}
                </select>
              )}
            </Field>
          ))}
        </div>
        <Field label={t("bookings.file")} hint={t(slot.file_name ? "bookings.fileKeep" : "bookings.fileHint")}>
          {({ id: f, describedBy }) => <input id={f} aria-describedby={describedBy} className="input" type="file" accept=".pdf,.docx" required={!slot.file_name} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />}
        </Field>
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t("action.cancel")}</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" aria-hidden="true" />}{t("bookings.sendEvaluation")}</button>
        </div>
      </form>
    </Modal>
  );
}

function Slot({ s, reload, onCancel, onTeach, onEvaluate }: { s: StudioMockSlot; reload: () => void; onCancel: () => void; onTeach: () => void; onEvaluate: () => void }) {
  const { t, fmt } = useI18n();
  const time = useSlotTime();
  const toast = useToast();
  const act = useAct();
  const [link, setLink] = useState(s.link);
  const [busy, setBusy] = useState(false);
  const save = (work: () => Promise<unknown>, done: Key) => act(async () => {
    setBusy(true);
    try { await work(); toast(t(done)); reload(); } finally { setBusy(false); }
  });
  return (
    <li className="bk-row">
      <div className="bk-row-who">
        <b>{time.full(s.starts_at)}</b>
        {s.student && <span className="subtle"><Link to={`/app/studio/student/${s.student.id}`}><bdi>{s.student.name}</bdi></Link> · <bdi>{s.student.email}</bdi></span>}
        {s.status === "held" && <span className="subtle">{t("bookings.heldUntil", { time: time.full(s.held_until!) })}</span>}
        {s.bands && <span>{t("mock.overall")}: <b className="num">{fmt.band(s.bands.overall)}</b></span>}
        {s.file_name && <a className="bk-file" href={api.mockEvaluationUrl(s.id)} download><Download aria-hidden="true" /><bdi>{s.file_name}</bdi></a>}
      </div>
      {s.status === "booked" && (
        <form className="bk-link" onSubmit={(e) => { e.preventDefault(); save(() => api.linkMockSlot(s.id, link), "bookings.linkSent"); }}>
          <input className="input" type="url" required dir="ltr" pattern="https://.+" maxLength={500} placeholder="https://meet.google.com/…" aria-label={t("bookings.link")}
            value={link} onChange={(e) => setLink(e.target.value)} />
          <button type="submit" className="btn btn-secondary" disabled={busy || link.trim() === s.link}>{t("bookings.sendLink")}</button>
        </form>
      )}
      <div className="row">
        {s.status === "held" && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => save(() => api.markMockPaid(s.id, s.student!.id), "bookings.paidDone")}>{t("bookings.markPaid")}</button>}
        {(s.status === "booked" || s.status === "done") && (
          <button type="button" className={`btn btn-sm ${s.status === "done" ? "btn-quiet" : "btn-primary"}`} disabled={busy} onClick={onEvaluate}>
            <FileUp aria-hidden="true" />{t(s.status === "done" ? "bookings.edit" : "bookings.evaluate")}
          </button>
        )}
        {s.status === "done" && (s.learned
          ? <Link className="btn btn-quiet btn-sm" to="/app/studio?tab=docs">{t("bookings.learned")}</Link>
          : <button type="button" className="btn btn-secondary btn-sm" onClick={onTeach}><Sparkles aria-hidden="true" />{t("bookings.teach")}</button>)}
        {s.status !== "done" && <button type="button" className="btn btn-quiet btn-icon btn-sm" disabled={busy} onClick={onCancel} aria-label={t("bookings.cancel")}><Trash2 aria-hidden="true" /></button>}
      </div>
    </li>
  );
}

export function BookingsTab({ q }: { q: QueryState<StudioMockSlot[]> }) {
  const { t, fmt, errorText } = useI18n();
  const time = useSlotTime();
  const toast = useToast();
  const act = useAct();
  const [at, setAt] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [cancel, setCancel] = useState<StudioMockSlot | null>(null);
  const [score, setScore] = useState<StudioMockSlot | null>(null);
  const [teach, setTeach] = useState<StudioMockSlot | null>(null);

  async function open(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    try { await api.openMockSlot(new Date(at).toISOString()); toast(t("bookings.opened")); q.reload(); }
    catch (x) { setErr(errorText(x)); }
  }
  const all = q.data ?? [];
  const soonest = [...all].reverse();
  const groups: [Key, StudioMockSlot[], ReactNode?][] = [
    ["bookings.g.held", soonest.filter((s) => s.status === "held")],
    ["bookings.g.booked", soonest.filter((s) => s.status === "booked")],
    ["bookings.g.open", soonest.filter((s) => s.status === "open")],
    ["bookings.g.done", all.filter((s) => s.status === "done")],
  ];
  return (
    <div className="stack bk-studio">
      <p className="muted">{t("bookings.intro")}</p>
      <form className="bk-new" onSubmit={open}>
        <Field label={t("bookings.when")} error={err ?? undefined} hint={at ? time.full(at) : t("bookings.whenHint")}>
          {({ id, describedBy }) => <input id={id} aria-describedby={describedBy} className="input" type="datetime-local" dir="ltr" required value={at} onChange={(e) => { setAt(e.target.value); setErr(null); }} />}
        </Field>
        <button type="submit" className="btn btn-primary" disabled={!at}><CalendarPlus aria-hidden="true" />{t("bookings.openTime")}</button>
      </form>
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : !q.data ? <Skeleton h={160} /> : all.length === 0 ? <p className="muted">{t("bookings.none")}</p>
        : groups.filter(([, rows]) => rows.length).map(([title, rows]) => (
          <section key={title}>
            <h2 className="h-sec">{t(title)} <span className="subtle num">{fmt.num(rows.length)}</span></h2>
            <ul className="bk-list">{rows.map((s) => <Slot key={`${s.id}${s.status}`} s={s} reload={q.reload} onCancel={() => setCancel(s)} onTeach={() => setTeach(s)} onEvaluate={() => setScore(s)} />)}</ul>
          </section>
        ))}
      <ConfirmDialog open={cancel !== null} title={t("bookings.cancelTitle")} confirmLabel={t("bookings.cancel")} cancelLabel={t("bookings.keep")}
        body={t(cancel?.status === "booked" ? "bookings.cancelPaid" : cancel?.status === "held" ? "bookings.cancelHeld" : "bookings.cancelOpen")}
        onCancel={() => setCancel(null)} onConfirm={() => { const s = cancel!; setCancel(null); act(async () => { await api.cancelMockSlot(s.id); q.reload(); }); }} />
      {score && <EvaluateDialog slot={score} onClose={() => setScore(null)} onSaved={() => { setScore(null); toast(t("bookings.uploaded")); q.reload(); }} />}
      {teach && <TeachDialog slot={teach} onClose={() => setTeach(null)} onSaved={() => { setTeach(null); toast(t("bookings.taught")); q.reload(); }} />}
    </div>
  );
}
