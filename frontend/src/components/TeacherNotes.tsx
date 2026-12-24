import { MessageSquareText, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useI18n, type Key } from "../lib/i18n";
import type { TeacherNote } from "../lib/types";
import { ConfirmDialog, useToast } from "./ui";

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

/** Teacher side: the comments on one piece of work (or general ones) and a box to add another. */
export function NoteEditor({ uid, kind = "general", itemId, notes, onChange, about }: {
  uid: number; kind?: TeacherNote["kind"]; itemId?: number; notes: TeacherNote[]; onChange: () => void; about?: boolean;
}) {
  const { t, errorText } = useI18n();
  const toast = useToast();
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);

  async function run(work: () => Promise<unknown>, done: Key, after: () => void) {
    setBusy(true);
    try { await work(); after(); toast(t(done)); onChange(); } catch (e) { toast(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <div className="stack" style={{ gap: 12 }}>
      <NoteList notes={notes} about={about} onDelete={setDeleting} />
      <form className="stack" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); run(() => api.addNote(uid, { kind, item_id: itemId, text }), "teacher.sent", () => setText("")); }}>
        <label htmlFor={id}><b>{t(kind === "general" ? "teacher.writeGeneral" : "teacher.write")}</b></label>
        <textarea id={id} className="input" dir="auto" rows={4} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn btn-primary btn-sm" style={{ justifySelf: "start", alignSelf: "start" }} disabled={busy || !text.trim()}>{t("teacher.send")}</button>
      </form>
      <ConfirmDialog open={deleting !== null} title={t("teacher.deleteTitle")} body={t("teacher.deleteBody")} confirmLabel={t("action.delete")} busy={busy}
        onCancel={() => setDeleting(null)} onConfirm={() => run(() => api.deleteNote(deleting!), "teacher.deleted", () => setDeleting(null))} />
    </div>
  );
}
