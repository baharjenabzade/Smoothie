import { ArrowUpRight, Ban, Check, MessagesSquare, Plus, ShieldCheck, Users, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { NewSessionForm, PersonCard } from "../components/Community";
import { clubPhoto, Cover } from "../components/Illustrations";
import { ConfirmDialog, ErrorState, Field, Modal, PageSkeleton, Skeleton, StartCards, useToast } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { Club, PublicUser, RoomSummary } from "../lib/types";

const BANDS = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];

function ClubForm({ onSaved, onCancel }: { onSaved: (c: Club) => void; onCancel: () => void }) {
  const { t, fmt, lang, errorText } = useI18n();
  const topics = useQuery(() => api.topics(), []);
  const [f, setF] = useState({ name: "", description: "", focus: "general", band_min: 5, band_max: 7.5 });
  const [errors, setErrors] = useState<{ name?: string; description?: string }>({});
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const fe: typeof errors = {};
    if (f.name.trim().length < 3) fe.name = t("field.required");
    if (f.description.trim().length < 10) fe.description = t("field.required");
    setErrors(fe);
    if (Object.keys(fe).length || busy) return;
    setBusy(true); setErr(null);
    try { onSaved(await api.createClub({ ...f, band_max: Math.max(f.band_min, f.band_max) })); }
    catch (x) { setErr(x); } finally { setBusy(false); }
  }
  return (
    <form className="stack" onSubmit={submit} noValidate>
      <h2>{t("clubs.new")}</h2>
      {err !== null && <div className="alert alert-error" role="alert">{errorText(err)}</div>}
      <Field label={t("clubs.form.name")} error={errors.name}>
        {({ id, invalid, describedBy }) => <input id={id} className="input" value={f.name} maxLength={120} onChange={(e) => setF({ ...f, name: e.target.value })} aria-invalid={invalid} aria-describedby={describedBy} autoFocus />}
      </Field>
      <Field label={t("clubs.form.description")} error={errors.description}>
        {({ id, invalid, describedBy }) => <textarea id={id} className="textarea" rows={3} value={f.description} maxLength={1000} onChange={(e) => setF({ ...f, description: e.target.value })} aria-invalid={invalid} aria-describedby={describedBy} />}
      </Field>
      <div className="grid-2" style={{ gridTemplateColumns: "2fr 1fr 1fr" }}>
        <Field label={t("clubs.form.focus")}>
          {({ id }) => (
            <select id={id} className="select" value={f.focus} onChange={(e) => setF({ ...f, focus: e.target.value })}>
              <option value="general">{t("clubs.form.general")}</option>
              {topics.data?.map((c) => <option key={c.key} value={c.key}>{lang === "fa" ? c.name_fa : c.name_en}</option>)}
            </select>
          )}
        </Field>
        <Field label={t("clubs.form.bandMin")}>{({ id }) => <select id={id} className="select" value={f.band_min} onChange={(e) => setF({ ...f, band_min: Number(e.target.value) })}>{BANDS.map((b) => <option key={b} value={b}>{fmt.band(b)}</option>)}</select>}</Field>
        <Field label={t("clubs.form.bandMax")}>{({ id }) => <select id={id} className="select" value={f.band_max} onChange={(e) => setF({ ...f, band_max: Number(e.target.value) })}>{BANDS.map((b) => <option key={b} value={b}>{fmt.band(b)}</option>)}</select>}</Field>
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>{t("action.cancel")}</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>{t("action.create")}</button>
      </div>
    </form>
  );
}

function ClubsTab() {
  const { t, fmt } = useI18n();
  const toast = useToast();
  const { user } = useAuth();
  const clubs = useQuery(() => api.clubs(), []);
  const [creating, setCreating] = useState(false);
  if (clubs.error) return <ErrorState error={clubs.error} onRetry={clubs.reload} />;
  if (!clubs.data) return <div className="club-grid">{[0, 1, 2].map((i) => <Skeleton key={i} h={190} r={14} />)}</div>;
  async function join(c: Club) {
    try { await api.joinClub(c.id); clubs.setData((xs) => xs?.map((x) => (x.id === c.id ? { ...x, is_member: true, member_count: x.member_count + 1 } : x))); }
    catch { toast(t("error.generic")); }
  }
  return (
    <>
      {user?.is_admin && (
        <div className="row-between" style={{ marginBottom: 16 }}>
          <span />
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus />{t("clubs.new")}</button>
        </div>
      )}
      <div className="club-grid">
        {clubs.data.map((c) => (
          <article key={c.id} className="club">
            <div className="club-media">
              <Cover seed={c.slug} story={c.name} photo={clubPhoto(c.focus)} height={176} className="club-cover" />
              {c.is_official && <span className="club-badge"><ShieldCheck aria-hidden="true" />{t("clubs.official")}</span>}
              <span className="club-notch" aria-hidden="true" />
              <Link className="club-go" to={`/app/clubs/${c.id}`} aria-label={`${t("clubs.open")}: ${c.name}`}><ArrowUpRight aria-hidden="true" /></Link>
            </div>
            <h3><Link to={`/app/clubs/${c.id}`}>{c.name}</Link></h3>
            <p className="club-desc" dir="auto">{c.description}</p>
            <div className="club-foot">
              <ul className="club-tags">
                <li>{t("clubs.bands", { min: fmt.band(c.band_min), max: fmt.band(c.band_max) })}</li>
                <li><Users aria-hidden="true" />{t(c.member_count === 1 ? "clubs.member" : "clubs.members", { n: c.member_count })}</li>
              </ul>
              {c.is_member ? <Link className="btn btn-secondary btn-sm" to={`/app/clubs/${c.id}`}>{t("clubs.open")}</Link>
                : <button type="button" className="btn btn-primary btn-sm" onClick={() => join(c)}>{t("clubs.join")}</button>}
            </div>
          </article>
        ))}
      </div>
      <Modal open={creating} onClose={() => setCreating(false)} wide>
        {creating && <ClubForm onCancel={() => setCreating(false)} onSaved={(c) => { clubs.setData((xs) => [...(xs ?? []), c]); setCreating(false); toast(t("clubs.created")); }} />}
      </Modal>
    </>
  );
}

function PartnersTab() {
  const { t, errorText } = useI18n();
  const toast = useToast();
  const { user, setUser } = useAuth();
  const sug = useQuery(() => api.suggestions(), [user?.discoverable]);
  const ps = useQuery(() => api.partners(), []);
  const [reqTo, setReqTo] = useState<PublicUser | null>(null);
  const [msg, setMsg] = useState("");
  const [blocking, setBlocking] = useState<PublicUser | null>(null);
  const [session, setSession] = useState<number[] | null>(null);
  const [showBand, setShowBand] = useState(true);

  async function optIn() {
    try { setUser(await api.updateAccount({ discoverable: true, show_band: showBand })); } catch (e) { toast(errorText(e)); }
  }
  async function send() {
    if (!reqTo) return;
    try { await api.requestPartner(reqTo.id, msg); toast(t("partners.sent")); setReqTo(null); setMsg(""); sug.reload(); ps.reload(); }
    catch (e) { toast(errorText(e)); }
  }
  async function act(fn: () => Promise<void>, toastKey?: "partners.accepted") {
    try { await fn(); if (toastKey) toast(t(toastKey)); ps.reload(); sug.reload(); } catch (e) { toast(errorText(e)); }
  }

  return (
    <div className="stack" style={{ gap: 40 }}>
      {ps.data && ps.data.incoming.length > 0 && (
        <section>
          <h2 className="h-sec">{t("partners.incoming")}</h2>
          <div className="people">
            {ps.data.incoming.map((r) => (
              <PersonCard key={r.request_id} u={r.user}>
                {r.message && <p className="person-msg" dir="auto">“{r.message}”</p>}
                <button type="button" className="btn btn-primary btn-sm" onClick={() => act(() => api.respondPartner(r.request_id, "accept"), "partners.accepted")}><Check />{t("partners.accept")}</button>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => act(() => api.respondPartner(r.request_id, "decline"))}><X />{t("partners.decline")}</button>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setBlocking(r.user)}><Ban />{t("partners.block")}</button>
              </PersonCard>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="h-sec">{t("partners.mine")}</h2>
        {!ps.data ? <Skeleton h={120} r={14} /> : ps.data.partners.length === 0 ? <p className="muted">{t("partners.mineEmpty")}</p> : (
          <div className="people">
            {ps.data.partners.map((r) => (
              <PersonCard key={r.request_id} u={r.user}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setSession([r.user.id])}><MessagesSquare />{t("partners.practise")}</button>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => act(() => api.removePartner(r.user.id))}>{t("partners.remove")}</button>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setBlocking(r.user)}><Ban />{t("partners.block")}</button>
              </PersonCard>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="h-sec" style={{ marginBottom: 4 }}>{t("partners.suggestions")}</h2>
        <p className="subtle" style={{ marginBottom: 16 }}>{t("partners.suggestionsSub")}</p>
        {sug.error ? <ErrorState error={sug.error} onRetry={sug.reload} /> : !sug.data ? <Skeleton h={140} r={14} /> : sug.data.needs_opt_in ? (
          <div className="optin">
            <h3>{t("partners.optIn.title")}</h3>
            <p className="muted">{t("partners.optIn.body")}</p>
            <label className="check"><input type="checkbox" checked={showBand} onChange={(e) => setShowBand(e.target.checked)} />{t("account.showBand")}</label>
            <div><button type="button" className="btn btn-primary" onClick={optIn}>{t("partners.optIn.cta")}</button></div>
          </div>
        ) : sug.data.items.length === 0 ? <p className="muted">{t("partners.suggestionsEmpty")}</p> : (
          <div className="people">
            {sug.data.items.map((u) => (
              <PersonCard key={u.id} u={u}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setReqTo(u)}>{t("partners.request")}</button>
              </PersonCard>
            ))}
          </div>
        )}
      </section>

      {ps.data && ps.data.sent.length > 0 && (
        <section>
          <h2 className="h-sec">{t("partners.outgoing")}</h2>
          <div className="people">
            {ps.data.sent.map((r) => (
              <PersonCard key={r.request_id} u={r.user}>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => act(() => api.respondPartner(r.request_id, "withdraw"))}>{t("partners.withdraw")}</button>
              </PersonCard>
            ))}
          </div>
        </section>
      )}

      <Modal open={!!reqTo} onClose={() => setReqTo(null)}>
        {reqTo && (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <h2>{t("partners.requestTitle", { name: reqTo.name })}</h2>
            <Field label={t("partners.message")}>
              {({ id }) => <textarea id={id} className="textarea" rows={3} maxLength={300} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={t("partners.messagePlaceholder")} autoFocus />}
            </Field>
            <div className="dialog-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setReqTo(null)}>{t("action.cancel")}</button>
              <button type="submit" className="btn btn-primary">{t("partners.request")}</button>
            </div>
          </form>
        )}
      </Modal>
      <ConfirmDialog open={!!blocking} title={t("partners.blockTitle", { name: blocking?.name ?? "" })} body={t("partners.blockBody")}
        confirmLabel={t("partners.block")} onCancel={() => setBlocking(null)}
        onConfirm={() => { const u = blocking!; setBlocking(null); act(() => api.block(u.id)).then(() => toast(t("partners.blocked"))); }} />
      <Modal open={session !== null} onClose={() => setSession(null)} wide>
        {session && <NewSessionForm partnerIds={session} onCancel={() => setSession(null)} />}
      </Modal>
    </div>
  );
}

export function RoomList({ rooms }: { rooms: RoomSummary[] }) {
  const { t, fmt } = useI18n();
  return (
    <ul className="room-list">
      {rooms.map((r) => (
        <li key={r.id}>
          <Link to={`/app/sessions/${r.id}`} className="room-row">
            <span className={`room-status ${r.status}`}>{r.status === "open" ? t("sessions.open") : t("sessions.closed")}</span>
            <span className="grow">
              <b>{r.title}</b>
              <span className="subtle">
                {r.host && t("sessions.host", { name: r.host.name })}
                {r.scheduled_at && <> · {fmt.dateTime(r.scheduled_at)}</>}
              </span>
            </span>
            {r.online > 0 && <span className="online-dot">{t("sessions.online", { n: r.online })}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function SessionsTab() {
  const { t } = useI18n();
  const rooms = useQuery(() => api.rooms(), []);
  const [creating, setCreating] = useState(false);
  return (
    <>
      {!!rooms.data?.length && (
        <div className="row-between" style={{ marginBottom: 16 }}>
          <span />
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus />{t("sessions.new")}</button>
        </div>
      )}
      {rooms.error ? <ErrorState error={rooms.error} onRetry={rooms.reload} /> : !rooms.data ? <Skeleton h={160} r={14} /> :
        rooms.data.length === 0 ? (
          <StartCards title={t("sessions.empty")} body={t("sessions.emptyBody")} items={[
            { tone: "sun", label: t("sessions.new"), sub: t("sessions.start.new"), onClick: () => setCreating(true) },
            { tone: "peach", label: t("partners.optIn.title"), sub: t("sessions.start.partner"), to: "/app/clubs?tab=partners" },
            { tone: "lilac", label: t("sessions.start.club"), sub: t("sessions.start.clubSub"), to: "/app/clubs" },
          ]} />
        ) : <RoomList rooms={rooms.data} />}
      <Modal open={creating} onClose={() => setCreating(false)} wide>
        {creating && <NewSessionForm onCancel={() => setCreating(false)} />}
      </Modal>
    </>
  );
}

export default function Clubs() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as "clubs" | "partners" | "sessions") || "clubs";
  useDocumentTitle(t("clubs.title"));
  const tabs = ["clubs", "partners", "sessions"] as const;
  if (!tabs.includes(tab)) return <PageSkeleton />;
  return (
    <>
      <header className="pic-hero">
        <div className="pic-hero-text">
          <h1>{t("clubs.title")}</h1>
          <p>{t("clubs.sub")}</p>
        </div>
        <img src="/hero/clubs.webp?v=2" width={1152} height={764} alt="" decoding="async" />
      </header>
      <div className="seg" role="tablist" aria-label={t("clubs.title")} style={{ marginBottom: 24 }}>
        {tabs.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setParams(k === "clubs" ? {} : { tab: k }, { replace: true })}>
            {t(`clubs.tabs.${k}`)}
          </button>
        ))}
      </div>
      {tab === "clubs" ? <ClubsTab /> : tab === "partners" ? <PartnersTab /> : <SessionsTab />}
    </>
  );
}
