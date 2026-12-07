import { Check, Flag, Headphones, Highlighter, Mic, Search, UsersRound, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useCountUp, usePrefersReducedMotion } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";

/*
 * "Practise beyond the test questions" as a scroll-driven tour.
 * Desktop: the heading and a preview stage stay pinned while the list scrolls; the item nearest the
 * viewport centre becomes active and the stage cross-fades to its live mini-UI. A blend rail fills with progress.
 * Mobile: each item carries its own preview inline. Click / keyboard focus also activates an item.
 * Previews are decorative (aria-hidden); every animation is CSS, restarts on activation, and is removed for reduced motion.
 */

type Tone = "violet" | "coral" | "peach";
const ITEMS: { key: string; icon: LucideIcon; tone: Tone }[] = [
  { key: "dict", icon: Search, tone: "violet" },
  { key: "voice", icon: Mic, tone: "coral" },
  { key: "highlight", icon: Highlighter, tone: "peach" },
  { key: "listen", icon: Headphones, tone: "peach" },
  { key: "clubs", icon: UsersRound, tone: "violet" },
  { key: "missions", icon: Flag, tone: "coral" },
];

function Bars({ n, cls }: { n: number; cls: string }) {
  return (
    <span className={cls}>
      {Array.from({ length: n }, (_, i) => <i key={i} style={{ ["--i" as string]: i, ["--h" as string]: `${30 + ((i * 37) % 70)}%` }} />)}
    </span>
  );
}

function DictPreview() {
  return (
    <div className="ftp ftp-dict en">
      <div className="ftp-dict-search"><Search /><span className="ftp-type">resilient</span></div>
      <div className="ftp-dict-card">
        <div className="ftp-dict-head">
          <b>resilient</b><span className="ftp-chip is-c1">C1</span>
          <span className="ftp-speak"><span className="ftp-ring" /><span className="ftp-ring r2" /><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z" /></svg></span>
        </div>
        <span className="ftp-ipa">/rɪˈzɪl.i.ənt/ · adjective</span>
        <p>able to recover quickly from difficulties</p>
        <div className="ftp-syn">
          {["tough", "adaptable", "bounce back"].map((w, i) => <span key={w} style={{ ["--i" as string]: i }}>{w}</span>)}
        </div>
      </div>
      <span className="ftp-saved"><Check />Saved to your words</span>
    </div>
  );
}

function VoicePreview() {
  return (
    <div className="ftp ftp-voice en">
      <div className="ftp-q"><span className="ftp-ex">Examiner</span><p>Describe a place you enjoy visiting.</p><Bars n={14} cls="ftp-speakwave" /></div>
      <div className="ftp-rec">
        <span className="ftp-recbtn"><Mic /></span>
        <Bars n={22} cls="ftp-wave" />
        <span className="ftp-time">0:42</span>
      </div>
      <div className="ftp-crit">
        {[["FC", 6.5], ["LR", 6], ["GRA", 6.5], ["P", 7]].map(([k, v], i) => (
          <span key={k} style={{ ["--i" as string]: i, ["--w" as string]: `${(Number(v) / 9) * 100}%` }}><em>{k}</em><i /><b>{v}</b></span>
        ))}
      </div>
    </div>
  );
}

function HighlightPreview() {
  const { t } = useI18n();
  const kinds = [["grammar", "Grammar"], ["collocation", "Collocation"], ["linking", "Linking"], ["idiom", "Idiom"]] as const;
  const mark = (k: string, i: number, text: string) => <mark className={`ftp-mk ftp-mk-${k}`} style={{ ["--i" as string]: i }}>{text}</mark>;
  return (
    <div className="ftp ftp-hl en">
      <div className="ftp-pens">
        {kinds.map(([k, label], i) => <span key={k} className={`ftp-pen ftp-pen-${k}`} style={{ ["--i" as string]: i }}><i />{label}</span>)}
      </div>
      <div className="ftp-paper">
        <span className="ftp-paper-k">{t("landing.more.highlight.k")}</span>
        <p>{mark("grammar", 0, "If the lighting is warm")}, I can easily {mark("collocation", 1, "lose track of time")}. {mark("linking", 2, "On top of that")}, friendly staff {mark("idiom", 3, "make a huge difference")}.</p>
      </div>
      <div className="ftp-hl-saved"><Check />{t("landing.more.highlight.saved")}</div>
    </div>
  );
}

function ListenPreview() {
  const words = "The first time I tried to swim, the water felt like a wall.".split(" ");
  return (
    <div className="ftp ftp-listen en">
      <div className="ftp-levels">
        {["A1", "A2", "B1", "B2", "C1", "C2"].map((l) => <span key={l} className={l === "B2" ? "is-on" : ""}>{l}</span>)}
      </div>
      <div className="ftp-player">
        <span className="ftp-cover" />
        <div><b>Learning to swim at 25</b><span>Graded story · 6 min</span><span className="ftp-prog"><i /></span></div>
      </div>
      <p className="ftp-read">{words.map((w, i) => <span key={i} style={{ ["--i" as string]: i }}>{w} </span>)}</p>
    </div>
  );
}

function ClubsPreview() {
  return (
    <div className="ftp ftp-clubs en">
      <div className="ftp-room"><span className="ftp-live" />Band 6–7 · Travel club<span className="ftp-avs"><i /><i /><i /></span></div>
      <div className="ftp-msg them" style={{ ["--i" as string]: 0 }}>What's a trip you'd love to take again?</div>
      <div className="ftp-msg me" style={{ ["--i" as string]: 1 }}>Honestly, Isfahan. The bridges at night are stunning.</div>
      <div className="ftp-msg them ftp-vn" style={{ ["--i" as string]: 2 }}><span className="ftp-play" /><Bars n={16} cls="ftp-vnwave" /><span>0:18</span></div>
      <div className="ftp-typing" style={{ ["--i" as string]: 3 }}><i /><i /><i /></div>
    </div>
  );
}

function MissionsPreview({ on }: { on: boolean }) {
  const { fmt } = useI18n();
  const pts = useCountUp(on ? 240 : 0, 1400) ?? 0;
  return (
    <div className="ftp ftp-missions en">
      <div className="ftp-pts"><b>{fmt.num(Math.round(pts))}</b><span>points</span></div>
      <ul>
        {["Answer 3 Part 1 questions", "Save 5 new words", "Retell a graded story"].map((m, i) => (
          <li key={m} style={{ ["--i" as string]: i }}><span className="ftp-check" />{m}<em>+{[30, 20, 50][i]}</em></li>
        ))}
      </ul>
      <div className="ftp-coupon"><span>15% off Premium</span><b>SMOOTH15</b></div>
    </div>
  );
}

function Preview({ k, on }: { k: string; on: boolean }) {
  switch (k) {
    case "dict": return <DictPreview />;
    case "voice": return <VoicePreview />;
    case "highlight": return <HighlightPreview />;
    case "listen": return <ListenPreview />;
    case "clubs": return <ClubsPreview />;
    default: return <MissionsPreview on={on} />;
  }
}

export function FeatureTour() {
  const { t, fmt } = useI18n();
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLOListElement>(null);
  const railRef = useRef<HTMLSpanElement>(null);
  const reduced = usePrefersReducedMotion();
  const tone = ITEMS[active].tone;

  // active item = the one whose icon is nearest the viewport's middle, measured on every scroll frame (an IntersectionObserver
  // on a thin middle band missed items on fast scrolls and stuck when the middle fell in a gap between items),
  // plus the scroll-linked progress rail (transform only, rAF-throttled)
  useEffect(() => {
    const list = listRef.current, rail = railRef.current;
    if (!list || !rail) return;
    // the icon is what lights up, so the item whose icon is nearest the middle wins
    const icons = [...list.querySelectorAll<HTMLElement>(".ft-item .ft-icon")];
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = list.getBoundingClientRect(), mid = window.innerHeight / 2;
      const p = Math.min(1, Math.max(0, (mid - r.top) / r.height));
      rail.style.transform = `scaleY(${p.toFixed(4)})`;
      let best = 0, bestDist = Infinity;
      icons.forEach((el, i) => {
        const b = el.getBoundingClientRect(), dist = Math.abs((b.top + b.bottom) / 2 - mid);
        if (dist < bestDist) { bestDist = dist; best = i; }
      });
      setActive(best);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); cancelAnimationFrame(raf); };
  }, []);

  return (
    <div className={`ftour tone-${tone} ${reduced ? "is-still" : ""}`}>
      <div className="ft-side">
        <h2 className="section-title ft-title">{t("landing.more.title")}</h2>
        <div className="ft-stage" aria-hidden="true">
          <div className="ft-glow" />
          {ITEMS.map((it, i) => (
            <div key={it.key} className={`ft-slide ${i === active ? "is-active" : ""}`}><Preview k={it.key} on={i === active} /></div>
          ))}
          <div className="ft-dots">
            {ITEMS.map((it, i) => <i key={it.key} className={i === active ? "is-on" : ""} />)}
          </div>
        </div>
      </div>

      <ol ref={listRef} className="ft-list">
        <span className="ft-rail" aria-hidden="true"><span ref={railRef} /></span>
        {ITEMS.map(({ key, icon: Icon, tone: tn }, i) => {
          const on = i === active;
          return (
            <li key={key} data-i={i} className={`ft-item tone-${tn} ${on ? "is-active" : ""}`} onClick={() => setActive(i)}>
              <span className="ft-num" aria-hidden="true">{fmt.num(i + 1).padStart(2, fmt.num(0))}</span>
              <span className="ft-icon" aria-hidden="true"><Icon /></span>
              <div className="ft-copy">
                <h3><button type="button" className="ft-btn" aria-current={on ? "true" : undefined} onFocus={() => setActive(i)}>{t(`landing.more.${key}.title` as Key)}</button></h3>
                <p>{t(`landing.more.${key}.body` as Key)}</p>
              </div>
              <div className="ft-inline" aria-hidden="true"><div className={`ft-slide ${on ? "is-active" : ""}`}><Preview k={key} on={on} /></div></div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
