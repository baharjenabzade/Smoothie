import { Lightbulb } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n, type Key } from "../lib/i18n";

/*
 * Part 2 idea prompts for the one-minute preparation: six questions that turn a cue card into a story
 * (who/what, when/where, a detail, a moment, a feeling, why it matters), plus a notes box kept on this device.
 * Practice only; the mock test leaves the learner alone, as the real exam does.
 */

const PROMPTS: Key[] = ["ideas.who", "ideas.when", "ideas.detail", "ideas.story", "ideas.feel", "ideas.why"];
const NOTES = (id: number) => `smoothie:p2notes:${id}`;

export function IdeaPrompts({ questionId }: { questionId: number }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("");
  useEffect(() => { setNotes(localStorage.getItem(NOTES(questionId)) ?? ""); }, [questionId]);
  useEffect(() => {
    const id = setTimeout(() => {
      if (notes.trim()) localStorage.setItem(NOTES(questionId), notes);
      else localStorage.removeItem(NOTES(questionId));
    }, 300);
    return () => clearTimeout(id);
  }, [notes, questionId]);

  return (
    <div className="ideas">
      <button type="button" className="btn btn-quiet btn-sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Lightbulb />{open ? t("ideas.close") : t("ideas.open")}
      </button>
      {open && (
        <div className="ideas-body">
          <p className="subtle">{t("ideas.sub")}</p>
          <ol className="ideas-list">
            {PROMPTS.map((k, i) => <li key={k} style={{ ["--i" as string]: i }}>{t(k)}</li>)}
          </ol>
          <label className="ideas-notes">
            <span className="subtle">{t("ideas.notes")}</span>
            <textarea className="textarea en" rows={4} lang="en" dir="ltr" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <p className="subtle ideas-frame">{t("ideas.open1")} · {t("ideas.close1")}</p>
        </div>
      )}
    </div>
  );
}
