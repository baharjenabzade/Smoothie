import { MessageSquareText, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useI18n, type Key } from "../lib/i18n";
import { useOwnKey } from "../lib/ownKey";
import type { TeacherNote } from "../lib/types";
import { ConfirmDialog, useToast } from "./ui";

export interface Quote { from: string; to: string }

/** What a comment is about: "Speaking", "Mock test", or nothing for a general one. */
function useAbout() {
  const { t } = useI18n();
  return (n: TeacherNote) => (n.kind === "general" ? t("teacher.general") : n.kind === "mock" ? t("mock.title")
    : n.kind === "test" ? n.title : t(`sim.skill.${n.kind}` as Key));
}

/** The teacher's comments. `about` adds which work each one is on; `onDelete` is for the teacher only. */
export function NoteList({ notes, about = false, onDelete }: { notes: TeacherNote[]; about?: boolean; onDelete?: (id: number) => void }) {
  const { t, fmt } = useI18n();
  const label = useAbout();
  if (!notes.length) return null;
  return (
    <ul className="tnotes">
      {notes.map((n) => (
        <li key={n.id} className="tnote">
          <div className="tnote-top">
            <MessageSquareText aria-hidden="true" />
            <b>{onDelete ? n.teacher || "—" : n.teacher ? t("teacher.from", { name: n.teacher }) : t("teacher.yours")}</b>
            <time className="subtle" dateTime={n.created_at}>{fmt.dateLong(n.created_at)}</time>
            {onDelete && <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => onDelete(n.id)} aria-label={t("teacher.delete")}><Trash2 /></button>}
          </div>
          {about && <p className="subtle">{label(n)}{n.kind !== "test" && n.title && <> · <bdi className="en">{n.title}</bdi></>}</p>}
          <p className="tnote-text" dir="auto">{n.text}</p>
          {about && !onDelete && n.link && <Link className="btn btn-secondary btn-sm" to={n.link}>{t("teacher.open")}</Link>}
        </li>
      ))}
    </ul>
  );
}

/** Teacher side: a box to write a comment on one piece of work (or a general one), then the comments so far.
 *  `quotes` are the student's mistakes; tapping one adds it to the comment. */
export function NoteEditor({ uid, kind = "general", itemId, notes, onChange, about, quotes = [] }: {
  uid: number; kind?: TeacherNote["kind"]; itemId?: number; notes: TeacherNote[]; onChange: () => void; about?: boolean; quotes?: Quote[];
}) {
  const { t, errorText } = useI18n();
  const toast = useToast();
  const id = useId();
  // an unsent comment waits in this browser until it is sent
  const draft = useOwnKey()(`smoothie:note:${uid}:${kind}:${itemId ?? ""}`);
  const [text, setText] = useState(() => { try { return localStorage.getItem(draft) ?? ""; } catch { return ""; } });
  useEffect(() => { try { if (text.trim()) localStorage.setItem(draft, text); else localStorage.removeItem(draft); } catch { /* storage off */ } }, [text, draft]);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const line = (q: Quote) => `"${q.from}" → "${q.to}"`;
  function quote(q: Quote) {
    setText((x) => `${x.trimEnd()}${x.trim() ? "\n" : ""}${line(q)}\n`.slice(0, 4000));
    box.current?.focus();
  }

  async function run(work: () => Promise<unknown>, done: Key, after: () => void) {
    setBusy(true);
    try { await work(); after(); toast(t(done)); onChange(); } catch (e) { toast(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <div className="stack" style={{ gap: 12 }}>
      <form className="stack" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); run(() => api.addNote(uid, { kind, item_id: itemId, text }), "teacher.sent", () => setText("")); }}>
        <label htmlFor={id}><b>{t(kind === "general" ? "teacher.writeGeneral" : "teacher.write")}</b></label>
        <textarea ref={box} id={id} className="input tnote-box" dir="auto" rows={5} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
        {quotes.length > 0 && (
          <div className="tquotes" role="group" aria-label={t("student.quotes")}>
            <span className="subtle">{t("student.quotes")}</span>
            {quotes.slice(0, 6).map((q, i) => (
              <button key={i} type="button" className="tquote" disabled={text.includes(line(q))} title={line(q)} onClick={() => quote(q)}>
                <Plus aria-hidden="true" /><span className="en" dir="ltr"><del>{q.from}</del> <ins>{q.to}</ins></span>
              </button>
            ))}
          </div>
        )}
        <button type="submit" className="btn btn-primary btn-sm" style={{ justifySelf: "start", alignSelf: "start" }} disabled={busy || !text.trim()}>{t("teacher.send")}</button>
      </form>
      <NoteList notes={all ? notes : notes.slice(0, 3)} about={about} onDelete={setDeleting} />
      {!all && notes.length > 3 && <button type="button" className="btn btn-quiet btn-sm" style={{ justifySelf: "start", alignSelf: "start" }} onClick={() => setAll(true)}>{t("student.showAll", { n: notes.length })}</button>}
      <ConfirmDialog open={deleting !== null} title={t("teacher.deleteTitle")} body={t("teacher.deleteBody")} confirmLabel={t("action.delete")} busy={busy}
        onCancel={() => setDeleting(null)} onConfirm={() => run(() => api.deleteNote(deleting!), "teacher.deleted", () => setDeleting(null))} />
    </div>
  );
}
