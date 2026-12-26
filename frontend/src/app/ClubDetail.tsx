import { ArrowLeft, Lock, MessageCircle, Plus, ShieldCheck, ThumbsDown, ThumbsUp, Trash2, Users } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Avatar, NewSessionForm, ReportButton } from "../components/Community";
import { clubPhoto, Cover } from "../components/Illustrations";
import { ConfirmDialog, ErrorState, Modal, PageSkeleton, PartTag, useAct, useToast } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import type { ClubPost, Reactions } from "../lib/types";
import { RoomList } from "./Clubs";

export default function ClubDetail() {
  const { id } = useParams();
  const cid = Number(id);
  const { t, fmt, errorText } = useI18n();
  const toast = useToast();
  const act = useAct();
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
    act(() => api.posts(cid).then((r) => { setPosts(r.items); setHasMore(r.has_more); }));
  }, [cid, club.data?.is_member, act]);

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
      <header className="club-hero">
        <Cover seed={c.slug} story={c.name} photo={clubPhoto(c.focus)} height={280} className="club-hero-art" />
        <div className="club-hero-plate">
          <div className="club-hero-text">
            <h1>{c.name}</h1>
            <p className="muted" dir="auto">{c.description}</p>
            <ul className="club-hero-meta">
              {c.is_official && <li className="is-official"><ShieldCheck aria-hidden="true" />{t("clubs.official")}</li>}
              <li>{t("clubs.bands", { min: fmt.band(c.band_min), max: fmt.band(c.band_max) })}</li>
              <li><Users aria-hidden="true" />{t(c.member_count === 1 ? "clubs.member" : "clubs.members", { n: c.member_count })}</li>
            </ul>
          </div>
          <div className="club-hero-actions">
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
        </div>
      </header>

      <div className="club-layout">
        <section aria-labelledby="feed-h">
          <h2 className="h-sec" id="feed-h">{t("clubs.feed")}</h2>
          {!c.is_member ? (
            <div className="club-locked">
              <span className="club-locked-icon"><Lock aria-hidden="true" /></span>
              <p>{t("clubs.joinToRead")}</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={join}>{t("clubs.join")}</button>
            </div>
          ) : (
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
                    <PostItem key={p.id} p={p} clubId={c.id} onDelete={setDelPost}
                      onChange={(np) => setPosts((xs) => xs.map((x) => (x.id === np.id ? np : x)))} />
                  ))}
                </ul>
              )}
              {hasMore && <button type="button" className="btn btn-secondary" onClick={() => act(older)} style={{ marginTop: 12 }}>{t("clubs.loadMore")}</button>}
            </>
          )}
        </section>

        <aside className="club-side">
          <section className="club-panel">
            <h2 className="h-sec">{t("clubs.sessions")}</h2>
            {c.rooms.length === 0 ? <p className="subtle">{t("clubs.sessionsEmpty")}</p> : <RoomList rooms={c.rooms} />}
          </section>
          <section className="club-panel">
            <h2 className="h-sec">{t("clubs.membersTitle")}</h2>
            <ul className="member-list">
              {c.members.map((m) => (
                <li key={m.id}><Avatar name={m.name} avatar={m.avatar} size={28} /><span>{m.name}</span>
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
        onCancel={() => setDeleting(false)} onConfirm={() => act(async () => { setDeleting(false); await api.deleteClub(c.id); toast(t("clubs.deleted")); nav("/app/clubs", { replace: true }); })} />
      <ConfirmDialog open={!!delPost} title={t("clubs.deletePost")} body={delPost?.body.slice(0, 120) ?? ""} confirmLabel={t("action.delete")}
        onCancel={() => setDelPost(null)} onConfirm={() => act(async () => { const p = delPost!; setDelPost(null); await api.deletePost(p.id);
          setPosts((xs) => xs.filter((x) => x.id !== p.id).map((x) => (x.id === p.parent_id ? { ...x, replies: (x.replies ?? []).filter((r) => r.id !== p.id) } : x))); })} />
    </>
  );
}

/** One post with its like/dislike buttons, replies and a reply box. Replies use the same row, one level deep. */
function PostItem({ p, clubId, onChange, onDelete }: {
  p: ClubPost; clubId: number; onChange: (p: ClubPost) => void; onDelete: (p: ClubPost) => void;
}) {
  const { t, fmt, errorText } = useI18n();
  const toast = useToast();
  const [replying, setReplying] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const replies = p.replies ?? [];

  async function react(target: ClubPost, value: 1 | -1) {
    const next = target.my_reaction === value ? 0 : value;
    const apply = (r: Reactions) => {
      const upd = { ...target, ...r };
      onChange(target.id === p.id ? { ...p, ...r } : { ...p, replies: replies.map((x) => (x.id === target.id ? upd : x)) });
    };
    // optimistic: move the counts now, settle with the server's numbers
    apply({
      likes: target.likes + (next === 1 ? 1 : 0) - (target.my_reaction === 1 ? 1 : 0),
      dislikes: target.dislikes + (next === -1 ? 1 : 0) - (target.my_reaction === -1 ? 1 : 0),
      my_reaction: next,
    });
    try { apply(await api.reactToPost(target.id, next)); }
    catch (e) { apply(target); toast(errorText(e)); }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      const r = await api.createPost(clubId, text.trim(), null, p.id);
      onChange({ ...p, replies: [...replies, r] });
      setText(""); setReplying(false);
    } catch (x) { toast(errorText(x)); } finally { setSending(false); }
  }

  const actions = (x: ClubPost, isReply: boolean) => (
    <div className="post-actions">
      <button type="button" className="react-btn" aria-pressed={x.my_reaction === 1} disabled={x.mine}
        aria-label={`${t("clubs.like")} (${t("clubs.likes", { n: x.likes })})`} onClick={() => react(x, 1)}>
        <ThumbsUp aria-hidden="true" /><span>{fmt.num(x.likes)}</span>
      </button>
      <button type="button" className="react-btn is-down" aria-pressed={x.my_reaction === -1} disabled={x.mine}
        aria-label={`${t("clubs.dislike")} (${t("clubs.dislikes", { n: x.dislikes })})`} onClick={() => react(x, -1)}>
        <ThumbsDown aria-hidden="true" /><span>{fmt.num(x.dislikes)}</span>
      </button>
      {!isReply && (
        <button type="button" className="react-btn" aria-expanded={replying} onClick={() => setReplying((v) => !v)}>
          <MessageCircle aria-hidden="true" />
          <span>{replies.length === 0 ? t("clubs.reply") : replies.length === 1 ? t("clubs.oneReply") : t("clubs.replies", { n: fmt.num(replies.length) })}</span>
        </button>
      )}
    </div>
  );

  const head = (x: ClubPost, size: number) => (
    <div className="post-head">
      {x.author && <Avatar name={x.author.name} avatar={x.author.avatar} size={size} />}
      <b>{x.author?.name}</b>
      <span className="subtle">{fmt.relative(x.created_at)}</span>
      <span className="grow" />
      {x.mine ? <button type="button" className="btn btn-quiet btn-icon btn-sm" onClick={() => onDelete(x)} aria-label={t("clubs.deletePost")}><Trash2 /></button>
        : <ReportButton type="post" id={x.id} className="btn btn-quiet btn-sm" />}
    </div>
  );

  return (
    <li className="post">
      {head(p, 32)}
      <p className="post-body" dir="auto">{p.body}</p>
      {p.shared && (
        <div className="post-shared">
          <span className="subtle"><PartTag part={p.shared.part} /> {t("clubs.shared", { part: p.shared.part, band: fmt.band(p.shared.band) })}</span>
          <p className="en" style={{ fontFamily: "Young Serif, Georgia, serif" }}>{p.shared.question}</p>
          <p className="en subtle">{p.shared.text}</p>
        </div>
      )}
      {actions(p, false)}
      {(replies.length > 0 || replying) && (
        <div className="post-thread">
          {replies.length > 0 && (
            <ul className="replies">
              {replies.map((r) => (
                <li key={r.id} className="reply">
                  {head(r, 26)}
                  <p className="post-body" dir="auto">{r.body}</p>
                  {actions(r, true)}
                </li>
              ))}
            </ul>
          )}
          {replying && (
            <form className="reply-form" onSubmit={send}>
              <textarea className="textarea" rows={2} maxLength={2000} value={text} autoFocus dir="auto"
                onChange={(e) => setText(e.target.value)} placeholder={t("clubs.replyPlaceholder")} aria-label={t("clubs.replyPlaceholder")}
                onKeyDown={(e) => { if (e.key === "Escape") setReplying(false); }} />
              <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setReplying(false)}>{t("clubs.cancel")}</button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={!text.trim() || sending}>{t("clubs.send")}</button>
              </div>
            </form>
          )}
        </div>
      )}
    </li>
  );
}
