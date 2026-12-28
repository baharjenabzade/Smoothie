import { SiteFooter } from "../components/SiteFooter";
import { GraduationCap, HeartHandshake, Hourglass, ListChecks, MessageSquareQuote, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Band } from "../components/Band";
import { IdCardLanyard } from "../components/IdCardLanyard";
import { OnlineClasses } from "../components/OnlineClasses";
import { SiteNav } from "../components/SiteNav";
import { useDocumentTitle } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import "../styles/landing.css";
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
    labels: { location: "Location", overall: "IELTS", speaking: "Speaking", writing: "Writing", visit: "Visit the app", connect: "Connect", signature: "Founder", flip: "Bahar's ID card. Press Enter to flip it." },
    pillars: ["Speak", "Write", "Grow"] as [string, string, string],
  },
  fa: {
    title: "درباره اسموتی",
    lead: "اسموتی را یک معلم آیلتس ساخته، برای کسانی که می‌خواهند بدون یک هفته انتظار بفهمند پاسخشان چقدر خوب است و کجایش ایراد دارد.",
    whyH: "چرا اسموتی؟",
    why: [
      "برای آیلتس دو چیز لازم داری که کمتر کنار هم پیدا می‌شوند: تمرین زیاد، و کسی که رک بگوید کجای کارت ایراد دارد. کلاس گران است، وقت معلم کم است و خیلی‌ها تنهایی تمرین می‌کنند، بی‌آنکه بدانند ممتحن دنبال چه می‌گردد.",
      "اسموتی برای همین ساخته شده. حرف می‌زنی یا می‌نویسی و چند ثانیه بعد نمره‌ات را در چهار معیار رسمی می‌بینی، می‌فهمی کدام جمله‌ها را باید درست کنی و یک نسخه بهتر هم برای یادگرفتن داری. بعد دوباره امتحان می‌کنی.",
    ],
    believeH: "چیزهایی که برایمان مهم است",
    believe: [
      ["بازخورد رک، ولی مهربان", "نمره‌ها تخمین‌اند و این را پنهان نمی‌کنیم. بازخورد مستقیم سراغ جمله‌های خودت می‌رود و به‌جای یک فهرست بلند، یک کار مشخص برای قدم بعدی می‌گوید."],
      ["تمرین با بقیه بهتر جواب می‌دهد", "در باشگاه‌ها، با هم‌تمرینی و در جلسه‌های زنده می‌توانی با زبان‌آموزهای دیگر حرف بزنی. یک گفت‌وگوی واقعی چیزهایی یادت می‌دهد که هیچ صفحه‌ای نمی‌دهد."],
      ["اطلاعاتت مال خودت است", "صدایت ذخیره نمی‌شود، داستان‌هایت فقط دست خودت است و هر وقت بخواهی می‌توانی همه‌چیز را پاک کنی. اطلاعات کسی را نمی‌فروشیم و تبلیغ هم نداریم."],
    ] as [string, string][],
    whoH: "چه کسی اسموتی را ساخته؟",
    who: "من بهار هستم، معلم آیلتس در ایران. اسموتی را اول برای شاگردهای خودم ساختم؛ برای همان لحظه‌ای که پارت ۲ را تمام می‌کنی و از خودت می‌پرسی «خوب بود؟». الان نسخه آزمایشی است و همه امکاناتش رایگان باز است. هر نظری بدهی، در قدم بعدی اسموتی اثر دارد.",
    cta: "شروع تمرین", rate: "نظرت را به ما بگو",
    hint: "بکش تا تاب بخورد · بزن تا برگردد",
    labels: { location: "محل", overall: "آیلتس", speaking: "اسپیکینگ", writing: "رایتینگ", visit: "ورود به اسموتی", connect: "ارتباط", signature: "بنیان‌گذار", flip: "کارت شناسایی بهار. برای برگرداندن Enter بزن." },
    pillars: ["Speak", "Write", "Grow"] as [string, string, string],
  },
};
const WHY_ICONS = [Hourglass, ListChecks];
const BELIEVE_ICONS = [MessageSquareQuote, HeartHandshake, ShieldCheck];

export default function About() {
  const { lang } = useI18n();
  const c = COPY[lang === "fa" ? "fa" : "en"];
  useDocumentTitle(c.title);
  return (
    <div className="landing about">
      <SiteNav />
      <main>
        <section className="about-hero">
          <div className="wrap about-hero-in">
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
                pillars={c.pillars} scores={{ overall: "8", speaking: "8.5", writing: "7.5" }} hint={c.hint} labels={c.labels} />
            </div>
          </div>
        </section>

        <Band tone="plain">
          <section className="wrap about-sec">
            <h2>{c.whyH}</h2>
            <div className="about-why">
              {c.why.map((p, i) => {
                const Icon = WHY_ICONS[i];
                return <div key={p}><span className="about-icon"><Icon aria-hidden="true" /></span><p>{p}</p></div>;
              })}
            </div>
          </section>
        </Band>

        <Band tone="violet">
          <section className="wrap about-sec">
            <h2>{c.believeH}</h2>
            <ul className="about-beliefs">
              {c.believe.map(([h, p], i) => {
                const Icon = BELIEVE_ICONS[i];
                return <li key={h}><span className="about-icon"><Icon aria-hidden="true" /></span><h3>{h}</h3><p>{p}</p></li>;
              })}
            </ul>
          </section>
        </Band>

        <Band tone="plain">
          <div className="wrap about-sec oc-pair is-even">
            <section className="about-who">
              <span className="about-icon"><GraduationCap aria-hidden="true" /></span>
              <h2>{c.whoH}</h2>
              <p>{c.who}</p>
            </section>
            <OnlineClasses open />
          </div>
        </Band>
      </main>
      <SiteFooter />
    </div>
  );
}
