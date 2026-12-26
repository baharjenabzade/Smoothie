import { HeartHandshake, MessageSquareQuote, ShieldCheck } from "lucide-react";
import { Link } from "../lib/navigation";
import { IdCardLanyard } from "../components/IdCardLanyard";
import { SiteNav } from "../components/SiteNav";
import { useDocumentTitle } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import "../styles/about.css";

const COPY = {
  en: {
    title: "About Smoothie",
    lead: "Smoothie is an IELTS practice space built by a teacher, for learners who want honest feedback without waiting a week for it.",
    whyH: "Why we built it",
    why: [
      "Good IELTS preparation needs two things that are hard to find together: lots of practice, and someone who tells you clearly what to fix. Classes are expensive, a teacher's time is limited, and many learners practise alone and never hear what an examiner would notice.",
      "Smoothie closes that gap. You speak or write, and within seconds you see your answer marked on the four official criteria, with the exact sentences to improve and a better version to learn from. Then you practise again.",
    ],
    believeH: "What we believe",
    believe: [
      ["Honest feedback, kindly", "Scores are estimates, so we say so. Feedback points at your real words and gives you one clear next step instead of a long list."],
      ["Practice is social", "Clubs, partners and live sessions let learners speak with each other, because a real conversation teaches what a screen can't."],
      ["Your data is yours", "Recordings aren't stored, your stories stay private, and you can delete everything. We don't sell data or show ads."],
    ] as [string, string][],
    whoH: "Who's behind it",
    who: "I'm Bahar, an IELTS teacher based in Iran. I built Smoothie for my learners, and for every learner who has finished a Part 2 answer and wondered, \"was that good?\". It's in open beta, everything is unlocked, and your feedback shapes what comes next.",
    cta: "Start practising", rate: "Tell us what you think",
    hint: "Drag to swing · tap to flip",
    labels: { id: "ID", location: "Location", since: "Since", visit: "Visit the app", connect: "Connect", signature: "Founder", flip: "Bahar's ID card. Press Enter to flip it." },
    pillars: ["Speak", "Write", "Grow"] as [string, string, string],
  },
  fa: {
    title: "درباره اسموتی",
    lead: "اسموتی فضایی برای تمرین آیلتس است که یک معلم ساخته، برای زبان‌آموزانی که بازخورد صادقانه می‌خواهند، بدون یک هفته انتظار.",
    whyH: "چرا ساختیمش",
    why: [
      "آمادگی خوب برای آیلتس دو چیز می‌خواهد که کمتر با هم پیدا می‌شوند: تمرین زیاد، و کسی که واضح بگوید چه چیزی را باید درست کنی. کلاس‌ها گران‌اند، وقت معلم محدود است و خیلی از زبان‌آموزان تنها تمرین می‌کنند و هیچ‌وقت نمی‌شنوند که ممتحن به چه چیزی توجه می‌کند.",
      "اسموتی این فاصله را پر می‌کند. صحبت می‌کنی یا می‌نویسی و در چند ثانیه می‌بینی پاسخت بر اساس چهار معیار رسمی چطور ارزیابی شده، دقیقاً کدام جمله‌ها را باید بهتر کنی و نسخه بهتری برای یادگرفتن. بعد دوباره تمرین می‌کنی.",
    ],
    believeH: "به چه چیزی باور داریم",
    believe: [
      ["بازخورد صادقانه، با مهربانی", "نمره‌ها تخمین‌اند و همین را صادقانه می‌گوییم. بازخورد به جمله‌های خودت اشاره می‌کند و به‌جای فهرستی طولانی، یک قدم بعدی روشن می‌دهد."],
      ["تمرین، کاری جمعی است", "باشگاه‌ها، هم‌تمرین‌ها و جلسه‌های زنده به زبان‌آموزان امکان می‌دهند با هم صحبت کنند، چون یک گفتگوی واقعی چیزی یاد می‌دهد که صفحه نمایش نمی‌تواند."],
      ["داده‌هایت مال خودت است", "صدای ضبط‌شده ذخیره نمی‌شود، داستان‌هایت خصوصی می‌مانند و می‌توانی همه‌چیز را پاک کنی. داده نمی‌فروشیم و تبلیغ نشان نمی‌دهیم."],
    ] as [string, string][],
    whoH: "چه کسی پشت آن است",
    who: "من بهار هستم، معلم آیلتس در ایران. اسموتی را برای زبان‌آموزانم ساختم، و برای هر زبان‌آموزی که پاسخ بخش ۲ را تمام کرده و از خودش پرسیده «خوب بود؟». اسموتی در نسخه آزمایشی عمومی است، همه امکاناتش باز است و بازخورد تو مسیر بعدی‌اش را می‌سازد.",
    cta: "شروع تمرین", rate: "نظرت را به ما بگو",
    hint: "بکش تا تاب بخورد · بزن تا برگردد",
    labels: { id: "شناسه", location: "محل", since: "از", visit: "ورود به اسموتی", connect: "ارتباط", signature: "بنیان‌گذار", flip: "کارت شناسایی بهار. برای برگرداندن Enter بزن." },
    pillars: ["Speak", "Write", "Grow"] as [string, string, string],
  },
};
const ICONS = [MessageSquareQuote, HeartHandshake, ShieldCheck];

export default function About() {
  const { lang } = useI18n();
  const c = COPY[lang === "fa" ? "fa" : "en"];
  useDocumentTitle(c.title);
  return (
    <div className="about">
      <SiteNav />
      <main className="about-main">
        <section className="about-hero">
          <div className="about-hero-text">
            <h1>{c.title}</h1>
            <p className="about-lead">{c.lead}</p>
            <div className="row" style={{ gap: 10 }}>
              <Link className="btn btn-primary" to="/app/practice">{c.cta}</Link>
              <Link className="btn btn-secondary" to="/app/account#review">{c.rate}</Link>
            </div>
          </div>
          <div className="about-lanyard">
            <IdCardLanyard name="Bahar" role="IELTS teacher & founder" location="Iran" idNumber="SM-0001" since="11 / 2026"
              site={{ label: "baharjbz-smoothie.hf.space", href: "/app" }} githubUrl="https://github.com/baharjenabzade"
              pillars={c.pillars} hint={c.hint} labels={c.labels} />
          </div>
        </section>

        <section className="about-sec">
          <h2>{c.whyH}</h2>
          {c.why.map((p) => <p key={p} className="about-p">{p}</p>)}
        </section>

        <section className="about-sec">
          <h2>{c.believeH}</h2>
          <ul className="about-beliefs">
            {c.believe.map(([h, p], i) => {
              const Icon = ICONS[i];
              return <li key={h}><span className="about-icon"><Icon aria-hidden="true" /></span><h3>{h}</h3><p>{p}</p></li>;
            })}
          </ul>
        </section>

        <section className="about-sec about-who">
          <h2>{c.whoH}</h2>
          <p className="about-p">{c.who}</p>
        </section>
      </main>
    </div>
  );
}
