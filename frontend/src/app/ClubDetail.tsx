import { ArrowLeft, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Avatar, NewSessionForm, ReportButton } from "../components/Community";
import { ConfirmDialog, ErrorState, Modal, PageSkeleton, PartTag, useToast } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { ClubPost } from "../lib/types";
import { RoomList } from "./Clubs";

export default function ClubDetail() {
  const { id } = useParams();
  const cid = Number(id);
  const { t, fmt, errorText } = useI18n();
  const toast = useToast();
  const nav = useNavigate();
  const club = useQuery(() => api.club(cid), [cid]);
  useDocumentTitle(club.data?.name ?? t("clubs.title"));
  const [posts, setPosts] = useState<ClubPost[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [body, setBody] = useState("");
  const [shareId, setShareId] = useState<number | "">("");
  const [posting, setPosting] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [delPost, setDelPost] = useState<ClubPost | null>(null);
  const answers = useQuery(() => (club.data?.is_member ? api.myAnswers() : Promise.resolve([])), [club.data?.is_member]);

  useEffect(() => {
    if (!club.data?.is_member) return;
    api.posts(cid).then((r) => { setPosts(r.items); setHasMore(r.has_more); }).catch(() => {});
  }, [cid, club.data?.is_member]);

  if (club.loading && !club.data) return <PageSkeleton />;
  if (club.error) return <ErrorState error={club.error} onRetry={club.reload} />;
  const c = club.data!;

  async function join() {
    try { await api.joinClub(c.id); club.reload(); } catch (e) { toast(errorText(e)); }
  }
  async function leave() {
    try { await api.leaveClub(c.id); club.reload(); setPosts([]); } catch (e) { toast(errorText(e)); }
  }
  async function post(e: FormEvent) {
    e.preventDefault();
    if (!body.trim() || posting) return;
    setPosting(true);
    try { const p = await api.createPost(c.id, body.trim(), shareId || null); setPosts((xs) => [p, ...xs]); setBody(""); setShareId(""); }
    catch (x) { toast(errorText(x)); } finally { setPosting(false); }
  }
  async function older() {
    const r = await api.posts(c.id, posts[posts.length - 1]?.id);
    setPosts((xs) => [...xs, ...r.items]); setHasMore(r.has_more);
  }

  return (
    <>
      <Link to="/app/clubs" className="btn btn-quiet btn-sm" style={{ marginBottom: 16, marginInlineStart: -12 }}><ArrowLeft className="flip" />{t("clubs.title")}</Link>
      <header className="page-head">
        <div className="page-head-text">
          <div className="row" style={{ gap: 10 }}>
            {c.is_official && <span className="club-official"><ShieldCheck aria-hidden="true" />{t("clubs.official")}</span>}
            <span className="subtle">{t("clubs.bands", { min: fmt.band(c.band_min), max: fmt.band(c.band_max) })}</span>
            <span className="subtle"><Users size={14} style={{ display: "inline", verticalAlign: "-2px" }} aria-hidden="true" /> {t("clubs.members", { n: c.member_count })}</span>
          </div>
          <h1>{c.name}</h1>
          <p className="muted" dir="auto">{c.description}</p>
        </div>
        <div className="page-head-actions">
          {c.is_member ? (
            <>
              <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus />{t("clubs.newSession")}</button>
              {c.role === "owner" && !c.is_official
                ? <button type="button" className="btn btn-quiet" onClick={() => setDeleting(true)}><Trash2 />{t("clubs.deleteClub")}</button>
                : c.role !== "owner" && <button type="button" className="btn btn-quiet" onClick={leave}>{t("clubs.leave")}</button>}
            </>
          ) : <button type="button" className="btn btn-primary" onClick={join}>{t("clubs.join")}</button>}
          {!c.is_official && <ReportButton type="club" id={c.id} />}
        </div>
      </header>

      <div className="club-layout">
        <section aria-labelledby="feed-h">
          <h2 className="h-sec" id="feed-h">{t("clubs.feed")}</h2>
          {!c.is_member ? <p className="muted">{t("clubs.joinToRead")}</p> : (
            <>
              <form className="composer" onSubmit={post}>
                <textarea className="textarea" rows={3} value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000}
                  placeholder={t("clubs.postPlaceholder")} aria-label={t("clubs.postPlaceholder")} dir="auto" />
                <div className="row-between">
                  {answers.data && answers.data.length > 0 ? (
                    <select className="select" style={{ width: "auto", maxWidth: "100%" }} value={shareId} onChange={(e) => setShareId(e.target.value ? Number(e.target.value) : "")} aria-label={t("clubs.shareAnswer")}>
                      <option value="">{t("clubs.shareAnswer")}</option>
                      {answers.data.map((a) => <option key={a.id} value={a.id}>{`P${a.part} · ${fmt.band(a.band)} · ${a.question.slice(0, 60)}`}</option>)}
                    </select>
                  ) : <span />}
                  <button type="submit" className="btn btn-primary" disabled={!body.trim() || posting}>{t("clubs.post")}</button>
                </div>
              </form>
              {posts.length === 0 ? <p className="muted" style={{ marginTop: 16 }}>{t("clubs.feedEmpty")}</p> : (
                <ul className="posts">
                  {posts.map((p) => (
                    <li key={p.id} className="post">
                      <div className="post-head">
                        {p.author && <Avatar name={p.author.name} size={32} />}
                        <b>{p.author?.name}</b>
                        <span className="subtle">{fmt.relative(p.created_at)}</span>
                        <span className="grow" />
                        {p.mine ? <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => setDelPost(p)} aria-label={t("clubs.deletePost")}><Trash2 /></button>
                          : <ReportButton type="post" id={p.id} className="btn btn-quiet btn-sm" />}
                      </div>
                      <p className="post-body" dir="auto">{p.body}</p>
                      {p.shared && (
                        <div className="post-shared">
                          <span className="subtle"><PartTag part={p.shared.part} /> {t("clubs.shared", { part: p.shared.part, band: fmt.band(p.shared.band) })}</span>
                          <p className="en" style={{ fontFamily: "Young Serif, Georgia, serif" }}>{p.shared.question}</p>
                          <p className="en subtle">{p.shared.text}</p>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {hasMore && <button type="button" className="btn btn-secondary" onClick={older} style={{ marginTop: 12 }}>{t("clubs.loadMore")}</button>}
            </>
          )}
        </section>

        <aside className="stack" style={{ gap: 32 }}>
          <section>
            <h2 className="h-sec">{t("clubs.sessions")}</h2>
            {c.rooms.length === 0 ? <p className="subtle">{t("clubs.sessionsEmpty")}</p> : <RoomList rooms={c.rooms} />}
          </section>
          <section>
            <h2 className="h-sec">{t("clubs.membersTitle")}</h2>
            <ul className="member-list">
              {c.members.map((m) => (
                <li key={m.id}><Avatar name={m.name} size={28} /><span>{m.name}</span>
                  <span className="subtle">{t("partners.target", { band: fmt.band(m.target_band) })}</span></li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      <Modal open={creating} onClose={() => setCreating(false)} wide>
        {creating && <NewSessionForm clubId={c.id} onCancel={() => setCreating(false)} />}
      </Modal>
      <ConfirmDialog open={deleting} title={t("clubs.deleteTitle", { name: c.name })} body={t("clubs.deleteBody")} confirmLabel={t("action.delete")}
        onCancel={() => setDeleting(false)} onConfirm={async () => { await api.deleteClub(c.id); toast(t("clubs.deleted")); nav("/app/clubs", { replace: true }); }} />
      <ConfirmDialog open={!!delPost} title={t("clubs.deletePost")} body={delPost?.body.slice(0, 120) ?? ""} confirmLabel={t("action.delete")}
        onCancel={() => setDelPost(null)} onConfirm={async () => { const p = delPost!; setDelPost(null); await api.deletePost(p.id); setPosts((xs) => xs.filter((x) => x.id !== p.id)); }} />
    </>
  );
}
