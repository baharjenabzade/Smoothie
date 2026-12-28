import { AvatarArt, AVATARS } from "./AvatarArt";
import { Flag, MoreHorizontal } from "lucide-react";
import { useState, type FormEvent, type ReactNode, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { PublicUser } from "../lib/types";
import { Field, Modal, useToast } from "./ui";

export function Avatar({ name, size = 36, avatar }: { name: string; size?: number; avatar?: string }) {
  if (avatar && AVATARS[avatar]) return <AvatarArt id={avatar} size={size} />;
  const initials = name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  // stable colour from the brand palette
  const hue = ["var(--violet)", "var(--coral)", "var(--peach)", "var(--violet-deep)"][[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 4];
  return <span className="avatar-c" style={{ width: size, height: size, background: hue }} aria-hidden="true">{initials}</span>;
}

/** The rarely used, hard-to-undo actions, kept out of the way behind three dots. */
function MoreMenu({ label, items }: { label: string; items: { label: string; onClick: () => void }[] }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => { if (ref.current) ref.current.open = false; };
  return (
    <details ref={ref} className="person-more" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }}
      onKeyDown={(e) => { if (e.key === "Escape") { close(); ref.current?.querySelector("summary")?.focus(); } }}>
      <summary aria-label={label}><MoreHorizontal aria-hidden="true" /></summary>
      <div>{items.map((i) => <button key={i.label} type="button" onClick={() => { close(); i.onClick(); }}>{i.label}</button>)}</div>
    </details>
  );
}

export function PersonCard({ u, tone, compact, message, more, children }: {
  u: PublicUser; tone?: "sun" | "lilac" | "peach"; compact?: boolean; message?: string; more?: { label: string; onClick: () => void }[]; children?: ReactNode;
}) {
  const { t, fmt } = useI18n();
  return (
    <article className={`person ${compact ? "is-compact" : ""}`} data-tone={tone}>
      <Avatar name={u.name} avatar={u.avatar} size={compact ? 56 : 72} />
      <div className="person-main">
        <h3><bdi>{u.name}</bdi></h3>
        <ul className="person-tags">
          <li>{t("partners.target", { band: fmt.band(u.target_band) })}</li>
          {u.band !== null && <li>{t("partners.band", { band: fmt.band(u.band) })}</li>}
          {u.shared_club && <li>{t("partners.sharedClub")}</li>}
        </ul>
        {u.bio && <p className="person-bio"><bdi>{u.bio}</bdi></p>}
        {message && <p className="person-msg"><bdi>{message}</bdi></p>}
      </div>
      {children && <div className="person-actions">{children}</div>}
      {more && <MoreMenu label={t("partners.more", { name: u.name })} items={more} />}
    </article>
  );
}

export function ReportButton({ type, id, className = "btn btn-quiet btn-sm" }: { type: "user" | "post" | "message" | "club"; id: number; className?: string }) {
  const { t, errorText } = useI18n();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (reason.trim().length < 3) return;
    setBusy(true);
    try { await api.report(type, id, reason.trim()); toast(t("clubs.reported")); setOpen(false); setReason(""); }
    catch (x) { toast(errorText(x)); } finally { setBusy(false); }
  }
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><Flag />{t("clubs.report")}</button>
      <Modal open={open} onClose={() => setOpen(false)}>
        <form className="stack" onSubmit={submit}>
          <h2>{t("clubs.reportTitle")}</h2>
          <Field label={t("clubs.reportReason")}>
            {({ id: fid }) => <textarea id={fid} className="textarea" rows={4} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} required autoFocus />}
          </Field>
          <div className="dialog-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>{t("action.cancel")}</button>
            <button type="submit" className="btn btn-danger" disabled={busy || reason.trim().length < 3}>{t("clubs.report")}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Create a speaking session for a club or for chosen partners. */
export function NewSessionForm({ clubId, partnerIds, onCancel }: { clubId?: number; partnerIds?: number[]; onCancel: () => void }) {
  const { t, errorText } = useI18n();
  const nav = useNavigate();
  const clubs = useQuery(() => api.clubs(), []);
  const partners = useQuery(() => api.partners(), []);
  const [title, setTitle] = useState("");
  const [where, setWhere] = useState<"club" | "partners">(clubId ? "club" : partnerIds?.length ? "partners" : "club");
  const [club, setClub] = useState<number | "">(clubId ?? "");
  const [invites, setInvites] = useState<number[]>(partnerIds ?? []);
  const [cue, setCue] = useState<"none" | "random">("random");
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [titleErr, setTitleErr] = useState<string | null>(null);
  const myClubs = clubs.data?.filter((c) => c.is_member) ?? [];
  const myPartners = partners.data?.partners ?? [];

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (title.trim().length < 3) { setTitleErr(t("field.required")); return; }
    setBusy(true); setErr(null);
    try {
      const question = cue === "random" ? await api.randomQuestion({ part: 2 }) : null;
      const room = await api.createRoom({
        title: title.trim(), club_id: where === "club" && club ? Number(club) : null, question_id: question?.id ?? null,
        scheduled_at: when ? new Date(when).toISOString() : null, invite_user_ids: where === "partners" ? invites : [],
      });
      nav(`/app/sessions/${room.id}`);
    } catch (x) { setErr(x); setBusy(false); }
  }

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <h2>{t("sessions.new")}</h2>
      {err !== null && <div className="alert alert-error" role="alert">{errorText(err)}</div>}
      <Field label={t("sessions.form.title")} error={titleErr ?? undefined}>
        {({ id, invalid, describedBy }) => <input id={id} className="input" value={title} onChange={(e) => { setTitle(e.target.value); setTitleErr(null); }}
          placeholder={t("sessions.form.titlePlaceholder")} maxLength={160} aria-invalid={invalid} aria-describedby={describedBy} autoFocus />}
      </Field>
      {!clubId && (
        <div className="field">
          <span className="label" id="where-l">{t("sessions.form.where")}</span>
          <div className="seg" role="group" aria-labelledby="where-l">
            <button type="button" aria-pressed={where === "club"} onClick={() => setWhere("club")}>{t("sessions.form.club")}</button>
            <button type="button" aria-pressed={where === "partners"} onClick={() => setWhere("partners")}>{t("sessions.form.partners")}</button>
          </div>
        </div>
      )}
      {where === "club" && !clubId && (myClubs.length ? (
        <select className="select" value={club} onChange={(e) => setClub(e.target.value ? Number(e.target.value) : "")} aria-label={t("sessions.form.club")}>
          <option value="">—</option>
          {myClubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      ) : <p className="subtle">{t("sessions.form.noClubs")}</p>)}
      {where === "partners" && (myPartners.length ? (
        <div className="picker-list" style={{ maxHeight: 180 }}>
          {myPartners.map((p) => (
            <button key={p.user.id} type="button" className="chip" aria-pressed={invites.includes(p.user.id)}
              onClick={() => setInvites((xs) => (xs.includes(p.user.id) ? xs.filter((x) => x !== p.user.id) : [...xs, p.user.id]))}>{p.user.name}</button>
          ))}
        </div>
      ) : <p className="subtle">{t("sessions.form.noPartners")}</p>)}
      <div className="grid-2">
        <Field label={t("sessions.form.cue")}>
          {({ id }) => (
            <select id={id} className="select" value={cue} onChange={(e) => setCue(e.target.value as "none" | "random")}>
              <option value="random">{t("sessions.form.cueRandom")}</option>
              <option value="none">{t("sessions.form.cueNone")}</option>
            </select>
          )}
        </Field>
        <Field label={t("sessions.form.when")}>
          {({ id }) => <input id={id} type="datetime-local" className="input" value={when} onChange={(e) => setWhen(e.target.value)} />}
        </Field>
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>{t("action.cancel")}</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy && <span className="spinner" aria-hidden="true" />}{t("sessions.form.create")}</button>
      </div>
    </form>
  );
}
