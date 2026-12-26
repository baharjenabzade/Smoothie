import { Link } from "../lib/navigation";
import { LangToggle, Logo, ThemeToggle } from "../components/ui";
import { useDocumentTitle } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import "../styles/auth.css";

const EN = [
  ["What we store", "Your name, email and a securely hashed password (never the password itself); your target band and optional exam date; your answers to the welcome questions (test type, weakest skill, how you heard about us) and your level test result; the answers you submit with their feedback; and the stories, topic groups and vocabulary you save."],
  ["AI processing", "To evaluate a spoken answer or an essay, adapt a story, generate vocabulary or write your weekly coach report (from your saved mistakes and scores), the relevant text is sent to Google's Gemini API. Google processes it under its API terms. We don't send your name or email with it. Don't include personal information in answers that you wouldn't want processed this way."],
  ["What stays in your browser", "Only non-sensitive preferences (theme and language), unsent answer drafts and your latest level test answers are kept in your browser's local storage. Your login is a secure, HTTP-only cookie that page scripts can't read."],
  ["Voice recordings", "When you record a spoken answer, the audio is sent to Google's Gemini API to be transcribed and evaluated. It is not stored by Smoothie; only the transcript and feedback are saved. Voice notes you send in a club session are stored so the other people in that session can play them, and are deleted with the session or your account."],
  ["Dictionary", "Words you look up are sent to the Free Dictionary API (dictionaryapi.dev) without any personal information. Results are cached and shared between learners because they aren't personal."],
  ["Community", "Partner discovery is off until you turn it on. Other learners only ever see your first name, last initial, short bio, target band and, if you choose, your estimated band. Never your email. Posts and session messages are visible to members of that club or session. You can block and report anyone."],
  ["What we don't do", "We don't sell your data, show ads, or use your answers for anything other than giving you feedback. We never record audio unless you press record."],
  ["Your control", "You can delete any practice session, story, group or vocabulary item, and you can permanently delete your whole account from the Account page."],
  ["Scores", "Band scores are AI estimates for practice. They aren't official IELTS results. Smoothie isn't affiliated with IELTS, the British Council, IDP or Cambridge."],
];
const FA = [
  ["چه چیزی ذخیره می‌کنیم", "نام، ایمیل و رمز عبورت به‌صورت هش امن (هرگز خود رمز عبور)؛ نمره هدف و تاریخ آزمون اختیاری؛ جواب‌هایت به سؤال‌های خوش‌آمد (نوع آزمون، ضعیف‌ترین مهارت، راه آشنایی با ما) و نتیجه آزمون تعیین سطح؛ پاسخ‌هایی که می‌فرستی همراه با بازخوردشان؛ و داستان‌ها، گروه‌های موضوعی و واژگانی که ذخیره می‌کنی."],
  ["پردازش با هوش مصنوعی", "برای ارزیابی پاسخ گفتاری یا نوشتاری، تطبیق داستان، ساخت واژگان یا نوشتن گزارش هفتگی مربی (از اشتباه‌ها و نمره‌های ذخیره‌شده‌ات)، متن مربوط به API هوش مصنوعی Gemini گوگل فرستاده می‌شود و گوگل آن را طبق شرایط API خود پردازش می‌کند. نام و ایمیلت همراه آن فرستاده نمی‌شود. اطلاعات شخصی‌ای را که نمی‌خواهی این‌طور پردازش شود در پاسخ‌هایت ننویس."],
  ["چه چیزی در مرورگرت می‌ماند", "فقط تنظیمات غیرحساس (پوسته و زبان)، پیش‌نویس پاسخ‌های ارسال‌نشده و جواب‌های آخرین آزمون تعیین سطحت در حافظه محلی مرورگرت نگه داشته می‌شوند. ورودت با یک کوکی امن HTTP-only انجام می‌شود که اسکریپت‌های صفحه نمی‌توانند آن را بخوانند."],
  ["صدای ضبط‌شده", "وقتی پاسخ گفتاری ضبط می‌کنی، صدا برای پیاده‌سازی و ارزیابی به API هوش مصنوعی Gemini گوگل فرستاده می‌شود و اسموتی آن را ذخیره نمی‌کند؛ فقط متن پیاده‌شده و بازخورد ذخیره می‌شوند. پیام‌های صوتی که در جلسه‌های باشگاه می‌فرستی ذخیره می‌شوند تا افراد همان جلسه بتوانند گوششان دهند، و با حذف جلسه یا حسابت پاک می‌شوند."],
  ["دیکشنری", "واژه‌هایی که جستجو می‌کنی بدون هیچ اطلاعات شخصی به Free Dictionary API فرستاده می‌شوند. نتیجه‌ها ذخیره و بین زبان‌آموزان مشترک می‌شوند چون شخصی نیستند."],
  ["جامعه", "قابلیت پیدا شدن به‌عنوان هم‌تمرین تا وقتی خودت روشنش نکنی خاموش است. زبان‌آموزان دیگر فقط نام کوچک، حرف اول نام خانوادگی، معرفی کوتاه، نمره هدف و در صورت تمایل نمره تخمینی‌ات را می‌بینند، هرگز ایمیلت را. پست‌ها و پیام‌های جلسه برای اعضای همان باشگاه یا جلسه قابل مشاهده‌اند. می‌توانی هر کسی را مسدود یا گزارش کنی."],
  ["چه کاری نمی‌کنیم", "داده‌هایت را نمی‌فروشیم، تبلیغ نشان نمی‌دهیم و از پاسخ‌هایت جز برای دادن بازخورد به خودت استفاده نمی‌کنیم. تا خودت دکمه ضبط را نزنی، هیچ صدایی ضبط نمی‌شود."],
  ["اختیار با توست", "می‌توانی هر جلسه تمرین، داستان، گروه یا واژه‌ای را حذف کنی و از صفحه حساب کاربری، کل حسابت را برای همیشه پاک کنی."],
  ["نمره‌ها", "نمره‌ها تخمین هوش مصنوعی برای تمرین‌اند و نتیجه رسمی آیلتس نیستند. اسموتی وابسته به آیلتس، بریتیش کانسیل، IDP یا کمبریج نیست."],
];

export default function Privacy() {
  const { t, lang } = useI18n();
  useDocumentTitle(t("privacy.title"));
  const items = lang === "fa" ? FA : EN;
  return (
    <div className="auth">
      <header className="auth-top">
        <Logo size={28} />
        <div className="row"><LangToggle compact /><ThemeToggle /></div>
      </header>
      <main style={{ width: "min(720px, 100% - 40px)", margin: "0 auto", padding: "24px 0 80px" }} className="stack">
        <h1>{t("privacy.title")}</h1>
        <p className="subtle">{t("privacy.updated")}</p>
        {items.map(([h, p]) => (
          <section key={h} className="stack" style={{ gap: 8, marginTop: 16 }}>
            <h2 style={{ fontSize: "var(--fs-xl)" }}>{h}</h2>
            <p className="muted" style={{ maxWidth: "68ch" }}>{p}</p>
          </section>
        ))}
        <p style={{ marginTop: 24 }}><Link to="/">{t("action.back")}</Link></p>
      </main>
    </div>
  );
}
