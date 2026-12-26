import { Bell, CalendarCheck2, CalendarClock, Copy, Gift, Megaphone, MessageCircle, MessageSquareText, Sparkles, UserCheck, UserPlus, UsersRound } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { reviewTitle } from "../components/ExamReview";
import { Illo } from "../components/Illustrations";
import { EmptyState, ErrorState, PageHeader, PageSkeleton, useToast } from "../components/ui";
import { api } from "../lib/api";
import { useDocumentTitle, useQuery } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { AppNotification, NotificationKind } from "../lib/types";

const ICONS: Record<NotificationKind, typeof Bell> = {
  partner_request: UserPlus, partner_accepted: UserCheck, room_invite: UsersRound, room_message: MessageCircle, club_reply: MessageCircle,
  discount: Gift, premium: Sparkles, referral_joined: UserPlus, news: Megaphone, teacher_note: MessageSquareText, exam_reminder: CalendarClock, mock_booking: CalendarCheck2,
};

function Item({ n }: { n: AppNotification }) {
  const { t, fmt } = useI18n();
  const toast = useToast();
  const d = n.data ?? {};
  const s = (k: string) => String(d[k] ?? "");
  const Icon = ICONS[n.kind] ?? Bell;

  let title = n.title;
  let body = n.body;
  let extra: ReactNode = null;
  switch (n.kind) {
    case "partner_request":
      title = t("notif.partnerRequest", { name: s("name") });
      body = s("message") ? `“${s("message")}”` : "";
      break;
    case "partner_accepted": title = t("notif.partnerAccepted", { name: s("name") }); break;
    case "room_invite": title = t("notif.roomInvite", { name: s("name"), title: s("title") }); break;
    case "club_reply": title = t("notif.clubReply", { name: s("name"), club: s("club") }); break;
    case "room_message": title = t("notif.roomMessage", { name: s("name"), title: s("title") }); break;
    case "premium": title = t("notif.premium", { date: d.until ? fmt.dateShort(s("until")) : "—" }); break;
    case "teacher_note": title = t(`notif.teacher.${s("work") || "general"}` as Key, { name: s("name") }); break;
    case "mock_booking":
      title = t(`notif.mock.${s("event")}` as Key, { name: s("name"), time: d.starts_at ? fmt.dateTime(s("starts_at")) : "" });
      break;
    case "referral_joined": title = t("notif.referral", { name: s("name") }); break;
    case "exam_reminder":
      title = t("notif.exam", { date: fmt.dateShort(s("exam_date")) });
      body = d.items?.length ? [t("notif.examReview"), ...d.items.map((i) => `• ${reviewTitle(i, t)}${i.kind === "spelling" ? `: ${i.words.map((w) => w.answer).join(", ")}` : ""}`)].join("\n") : t("review.empty");
      break;
    case "discount":
      title = t("notif.discount", { pct: s("percent") });
      body = d.expires_at ? t("notif.discountUntil", { date: fmt.dateShort(s("expires_at")) }) : "";
      extra = (
        <button type="button" className="btn btn-secondary btn-sm notif-code" aria-label={t("notif.copyCode", { code: s("code") })}
          onClick={() => navigator.clipboard?.writeText(s("code")).then(() => toast(t("notif.codeCopied")))}>
          <Copy aria-hidden="true" /><code>{s("code")}</code>
        </button>
      );
      break;
  }

  const external = /^https:\/\//.test(n.link);
  const open = n.link && (external
    ? <a className="btn btn-quiet btn-sm" href={n.link} target="_blank" rel="noopener noreferrer">{t("notif.open")}</a>
    : <Link className="btn btn-quiet btn-sm" to={n.link}>{t("notif.open")}</Link>);

  return (
    <li className={`notif ${n.read ? "" : "is-unread"}`}>
      <span className={`notif-mark kind-${n.kind}`} aria-hidden="true"><Icon /></span>
      <div className="notif-text">
        <p className="notif-title" dir="auto">
          {!n.read && <span className="sr-only">{t("notif.new")} </span>}{title}
        </p>
        {body && <p className="notif-body" dir="auto">{body}</p>}
        {(extra || open) && <div className="row notif-actions">{extra}{open}</div>}
      </div>
      <time className="subtle notif-time" dateTime={n.created_at} title={fmt.dateTime(n.created_at)}>{fmt.relative(n.created_at)}</time>
    </li>
  );
}

export default function Notifications() {
  const { t } = useI18n();
  useDocumentTitle(t("nav.notifications"));
  const q = useQuery(() => api.notifications(), []);
  const marked = useRef(false);

  // unread items keep their highlight for this visit; the server marks them read as soon as they are shown
  useEffect(() => {
    if (!q.data || marked.current) return;
    marked.current = true;
    if (q.data.unread) api.readNotifications().then(() => window.dispatchEvent(new Event("smoothie:notifications-read"))).catch(() => {});
  }, [q.data]);

  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <PageSkeleton />;
  const items = q.data.items;
  return (
    <>
      <PageHeader art="plane" title={t("nav.notifications")} sub={t("notif.sub")} />
      {items.length ? (
        <ul className="notif-list">{items.map((n) => <Item key={n.id} n={n} />)}</ul>
      ) : (
        <EmptyState art={<Illo name="bored" size={260} />} title={t("notif.emptyTitle")} body={t("notif.emptyBody")} />
      )}
    </>
  );
}
