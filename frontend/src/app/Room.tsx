import { ArrowLeft, Mic, Send, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Avatar, ReportButton } from "../components/Community";
import { VoiceRecorder, fmtClock } from "../components/VoiceRecorder";
import { ConfirmDialog, ErrorState, PageSkeleton, useAct, useToast } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import { speak, ttsSupported } from "../lib/speech";
import type { RoomMessage } from "../lib/types";

function useRoomSocket(roomId: number, enabled: boolean, onMessage: (m: RoomMessage) => void, onPresence: (ids: number[]) => void, onClosed: () => void) {
  const [live, setLive] = useState(false);
  const handlers = useRef({ onMessage, onPresence, onClosed });
  handlers.current = { onMessage, onPresence, onClosed };
  useEffect(() => {
    if (!enabled) return;
    let ws: WebSocket | null = null;
    let stopped = false;
    let retry = 0;
    let timer = 0;
    const connect = () => {
      const proto = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${proto}://${location.host}/api/ws/rooms/${roomId}`);
      ws.onopen = () => { retry = 0; setLive(true); };
      ws.onmessage = (e) => {
        try {
          const d = JSON.parse(e.data);
          if (d.type === "message") handlers.current.onMessage(d.message);
          else if (d.type === "presence") handlers.current.onPresence(d.online);
          else if (d.type === "closed") handlers.current.onClosed();
        } catch { /* ignore */ }
      };
      ws.onclose = (e) => {
        setLive(false);
        if (stopped || e.code === 4403) return;
        retry = Math.min(retry + 1, 6);
        timer = window.setTimeout(connect, 600 * 2 ** retry);
      };
    };
    connect();
    return () => { stopped = true; clearTimeout(timer); ws?.close(); };
  }, [roomId, enabled]);
  return live;
}

export default function Room() {
  const { id } = useParams();
  const rid = Number(id);
  const { t, fmt, errorText } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const act = useAct();
  const nav = useNavigate();
  const room = useQuery(() => api.room(rid), [rid]);
  useDocumentTitle(room.data?.title ?? t("clubs.tabs.sessions"));
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [online, setOnline] = useState<number[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  const [closed, setClosed] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const isMember = !!room.data?.is_member;

  const add = useCallback((m: RoomMessage) => {
    setMessages((xs) => (xs.some((x) => x.id === m.id) ? xs : [...xs, { ...m, mine: m.author?.id === user?.id }]));
  }, [user?.id]);

  useEffect(() => {
    if (!isMember) return;
    act(() => api.messages(rid).then(setMessages));
  }, [rid, isMember, act]);
  useEffect(() => { if (room.data) { setOnline(room.data.online_ids); setClosed(room.data.status === "closed"); } }, [room.data]);

  const live = useRoomSocket(rid, isMember, add, setOnline, () => setClosed(true));

  // fallback polling while the socket is down
  useEffect(() => {
    if (!isMember || live) return;
    const iv = setInterval(() => {
      const last = messages[messages.length - 1]?.id;
      api.messages(rid, last).then((ms) => ms.forEach(add)).catch(() => {});
    }, 8000);
    return () => clearInterval(iv);
  }, [isMember, live, rid, messages, add]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  if (room.loading && !room.data) return <PageSkeleton />;
  if (room.error) return <ErrorState error={room.error} onRetry={room.reload} />;
  const r = room.data!;

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    try { add(await api.sendMessage(rid, text.trim())); setText(""); }
    catch (x) { toast(errorText(x)); } finally { setSending(false); }
  }
  async function sendVoice(blob: Blob, seconds: number) {
    setSending(true);
    const f = new FormData();
    f.append("duration", String(Math.round(seconds * 10) / 10));
    f.append("audio", blob, `note.${blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "m4a" : "webm"}`);
    try { add(await api.sendVoice(rid, f)); setVoiceOpen(false); }
    catch (x) { toast(errorText(x)); } finally { setSending(false); }
  }
  async function join() {
    try { await api.joinRoom(rid); room.reload(); } catch (x) { toast(errorText(x)); }
  }

  const sysText = (m: RoomMessage) => t(`room.sys.${m.body}` as Key, { name: m.author?.name ?? "" });

  return (
    <>
      <Link to="/app/clubs?tab=sessions" className="btn btn-quiet btn-sm" style={{ marginBottom: 16, marginInlineStart: -12 }}><ArrowLeft className="flip" />{t("clubs.tabs.sessions")}</Link>
      <header className="page-head" style={{ marginBottom: 20 }}>
        <div className="page-head-text">
          <div className="row" style={{ gap: 10 }}>
            <span className={`room-status ${closed ? "closed" : "open"}`}>{closed ? t("sessions.closed") : t("sessions.open")}</span>
            {isMember && !closed && <span className={`live-pill ${live ? "is-live" : ""}`}>{live ? t("room.live") : t("room.reconnecting")}</span>}
            {r.host && <span className="subtle">{t("sessions.host", { name: r.host.name })}</span>}
            {r.scheduled_at && <span className="subtle">{fmt.dateTime(r.scheduled_at)}</span>}
          </div>
          <h1>{r.title}</h1>
        </div>
        <div className="page-head-actions">
          {isMember && r.is_host && !closed && <button type="button" className="btn btn-secondary" onClick={() => setEnding(true)}>{t("room.end")}</button>}
          {isMember && !r.is_host && <button type="button" className="btn btn-quiet" onClick={() => act(async () => { await api.leaveRoom(rid); nav("/app/clubs?tab=sessions"); })}>{t("room.leave")}</button>}
        </div>
      </header>

      {!isMember ? (
        <div className="panel stack" style={{ maxWidth: 560 }}>
          <p className="muted">{t("room.tips")}</p>
          {!closed && <div><button type="button" className="btn btn-primary" onClick={join}>{t("room.join")}</button></div>}
        </div>
      ) : (
        <div className="room">
          <section className="chat" aria-label={r.title}>
            <div className="chat-list" ref={listRef} aria-live="polite">
              {messages.length <= 1 && <p className="subtle chat-empty">{t("room.empty")}</p>}
              {messages.map((m) => m.kind === "system" ? (
                <p key={m.id} className="msg-sys">{sysText(m)} · {fmt.dateTime(m.created_at)}</p>
              ) : (
                <div key={m.id} className={`msg ${m.mine ? "is-mine" : ""}`}>
                  {!m.mine && m.author && <Avatar name={m.author.name} avatar={m.author.avatar} size={30} />}
                  <div className="msg-bubble">
                    {!m.mine && <b className="msg-author">{m.author?.name}</b>}
                    {m.kind === "voice" ? (
                      <div className="msg-voice">
                        <Mic aria-hidden="true" /><span className="sr-only">{t("room.voiceNote")}</span>
                        <audio controls preload="none" src={m.audio_url ?? undefined} />
                        <span className="subtle num">{fmtClock(m.duration, fmt.num)}</span>
                      </div>
                    ) : <p dir="auto">{m.body}</p>}
                    <span className="msg-time">{fmt.dateTime(m.created_at)}</span>
                  </div>
                  {!m.mine && m.author && <ReportButton type="message" id={m.id} className="btn btn-quiet btn-icon btn-sm msg-report" />}
                </div>
              ))}
            </div>
            {closed ? <p className="alert alert-info">{t("room.ended")}</p> : voiceOpen ? (
              <VoiceRecorder maxSeconds={120} wav={false} compact busy={sending} submitLabel={t("room.voiceStop")} onSubmit={sendVoice} onCancel={() => setVoiceOpen(false)} />
            ) : (
              <form className="chat-compose" onSubmit={send}>
                <button type="button" className="btn btn-secondary btn-icon" onClick={() => setVoiceOpen(true)} aria-label={t("room.voice")} title={t("room.voice")}><Mic /></button>
                <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("room.placeholder")} aria-label={t("room.placeholder")} maxLength={2000} dir="auto" />
                <button type="submit" className="btn btn-primary btn-icon" disabled={!text.trim() || sending} aria-label={t("room.send")}><Send className="flip" /></button>
              </form>
            )}
          </section>

          <aside className="stack" style={{ gap: 24 }}>
            {r.question && (
              <section className="room-cue lookup-scope">
                <h2 className="h-sec" style={{ fontSize: "var(--fs-lg)", marginBottom: 8 }}>{t("room.cue")}</h2>
                <p className="en" style={{ fontFamily: "Young Serif, Georgia, serif", fontSize: "1.15rem", lineHeight: 1.35 }}>{r.question.text}</p>
                <ul className="en subtle" style={{ listStyle: "none", display: "grid", gap: 2, marginTop: 8 }}>{r.question.cue_points.map((c) => <li key={c}>– {c}</li>)}</ul>
                {ttsSupported() && <button type="button" className="btn btn-quiet btn-sm" style={{ marginTop: 8 }}
                  onClick={() => speak(`${r.question!.text} You should say: ${r.question!.cue_points.join(". ")}.`)}><Volume2 />{t("practice.listen")}</button>}
              </section>
            )}
            <p className="subtle" style={{ fontSize: 13 }}>{t("room.tips")}</p>
            <section>
              <h2 className="h-sec" style={{ fontSize: "var(--fs-lg)" }}>{t("room.people")}</h2>
              <ul className="member-list">
                {r.members.map((m) => (
                  <li key={m.id}>
                    <span className="presence-wrap"><Avatar name={m.name} avatar={m.avatar} size={28} />{online.includes(m.id) && <i className="presence" aria-label="online" />}</span>
                    <span>{m.name}</span>
                    <span className="subtle">{t("partners.target", { band: fmt.band(m.target_band) })}</span>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      )}
      <ConfirmDialog open={ending} title={t("room.endTitle")} body={t("room.endBody")} confirmLabel={t("room.end")}
        onCancel={() => setEnding(false)} onConfirm={() => act(async () => { setEnding(false); await api.closeRoom(rid); setClosed(true); })} />
    </>
  );
}
