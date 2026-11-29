import { useEffect, useRef, useState } from "react";
import markUrl from "../assets/logo-mark-tight.webp";
import wordmarkUrl from "../assets/wordmark.png";

/*
 * First-visit intro ("the pour"), homepage only, once per browser tab session.
 * 1. A faint ghost of the cup sits on a blank page; the real logo fills it from the bottom behind a moving liquid line.
 * 2. The wordmark slides out from behind the cup, de-blurring as it arrives.
 * 3. Hand-off: the logo + name glide into the nav logo's exact spot (a shared element) while the page dissolves;
 *    the hero's own entrance animations are held until this moment so they play as the curtain lifts.
 * Click or any key skips straight to the hand-off. Reduced motion: a still logo, then a short cross-fade.
 */

const KEY = "smoothie:intro-seen";
const FILL_END = 1350, HANDOFF = 2250;

export function shouldPlayIntro() {
  try { return window.location.pathname === "/" && !sessionStorage.getItem(KEY); } catch { return false; }
}

export function Intro({ onDone }: { onDone: () => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<"pour" | "word" | "leave">("pour");
  const left = useRef(false);

  useEffect(() => {
    try { sessionStorage.setItem(KEY, "1"); } catch { /* private mode: plays again, harmless */ }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const html = document.documentElement;
    html.classList.add("intro-on");
    window.scrollTo(0, 0);

    const leave = () => {
      if (left.current) return;
      left.current = true;
      setPhase("leave");
      html.classList.remove("intro-on");      // hero animations start now, under the dissolving curtain
      const root = rootRef.current, stage = stageRef.current;
      const target = document.querySelector<HTMLElement>(".site-nav .logo");
      const finish = () => { target?.classList.remove("intro-target"); onDone(); };
      target?.classList.add("intro-target");
      if (reduced || !root || !stage || !target) {
        root?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced ? 300 : 500, easing: "ease", fill: "forwards" }).finished.then(finish, finish);
        if (!root) finish();
        return;
      }
      const a = stage.querySelector("img")!.getBoundingClientRect();
      const b = target.querySelector("img")!.getBoundingClientRect();
      const s = b.height / a.height;
      const dx = b.left - a.left, dy = b.top - a.top;   // origin top-left (stage is laid out LTR)
      const ease = "cubic-bezier(.65,0,.2,1)";
      stage.animate([{ transform: "none" }, { transform: `translate(${dx}px, ${dy}px) scale(${s})` }],
        { duration: 820, easing: ease, fill: "forwards" });
      root.animate([{ backgroundColor: "var(--bg)" }, { backgroundColor: "transparent" }],
        { duration: 620, delay: 180, easing: "ease-out", fill: "forwards" })
        .finished.then(() => { target.classList.remove("intro-target"); onDone(); }, finish);
    };

    const timers = reduced
      ? [window.setTimeout(() => setPhase("word"), 0), window.setTimeout(leave, 900)]
      : [window.setTimeout(() => setPhase("word"), FILL_END - 300), window.setTimeout(leave, HANDOFF)];
    const skip = () => leave();
    window.addEventListener("keydown", skip);
    window.addEventListener("pointerdown", skip);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("keydown", skip);
      window.removeEventListener("pointerdown", skip);
      html.classList.remove("intro-on");
    };
  }, [onDone]);

  return (
    <div ref={rootRef} className={`intro is-${phase}`} aria-hidden="true">
      <div ref={stageRef} className="intro-stage" dir="ltr">
        <span className="intro-inner">
        <span className="intro-mark">
          <img className="intro-ghost" src={markUrl} alt="" />
          <img className="intro-fill" src={markUrl} alt="" />
        </span>
        <span className="intro-word" style={{ WebkitMaskImage: `url(${wordmarkUrl})`, maskImage: `url(${wordmarkUrl})` }} />
        </span>
      </div>
    </div>
  );
}
