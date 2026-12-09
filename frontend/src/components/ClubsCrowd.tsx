import { useEffect, useRef } from "react";

/*
 * A quiet crowd for the Clubs page, inspired by the "crowd canvas" idea (zadvorsky's CodePen / Skiper UI, Open Peeps),
 * rebuilt for Smoothie: no image sprite and no animation library. Original flat figures (varied builds, hair, coats,
 * bags; no faces) are drawn in code in the brand palette, layered by depth so the band reads as a real crowd.
 * People stroll across the header band in both directions with a gentle bob; now and then two who meet stop,
 * turn to each other and take turns talking (speech bubbles), then walk on. That's what clubs are for.
 * Pauses off-screen and in hidden tabs, follows the theme, and shows one still frame for reduced motion.
 */

type Look = {
  build: number; height: number; top: number; hair: number; hairTone: number; bottom: 0 | 1 | 2; bag: number; skin: number;
};
type Peep = {
  x: number; depth: number; dir: 1 | -1; speed: number; phase: number; look: Look;
  talkWith: Peep | null; talkUntil: number; cool: number; speaker: boolean;
};

const TONES = ["--coral", "--peach", "--violet", "--violet-deep", "--ink-3"];
const SKINS = ["#f2c7a5", "#d9a074", "#a8704a", "#7a4a2e", "#e8b48f"];
const HAIRS = ["#2b2137", "#4a2f24", "#1c1a26", "#8a5a3b", "#c99a63"];

const pick = (n: number) => (Math.random() * n) | 0;
const newLook = (tones: number): Look => ({
  build: 0.85 + Math.random() * 0.35, height: 0.9 + Math.random() * 0.22, top: pick(tones), hair: pick(6),
  hairTone: pick(HAIRS.length), bottom: pick(3) as 0 | 1 | 2, bag: Math.random() < 0.3 ? 1 + pick(2) : 0, skin: pick(SKINS.length),
});

export function ClubsCrowd() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const maybe = canvas?.getContext("2d");
    if (!canvas || !maybe) return;
    const ctx: CanvasRenderingContext2D = maybe;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, raf = 0, visible = true, last = performance.now(), t = 0;
    let colors: string[] = [], surface = "#fff", ink = "#231f42", outline = "#231f42", legs = "#3b3560";
    const peeps: Peep[] = [];

    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      colors = TONES.map((v) => cs.getPropertyValue(v).trim() || "#7a6ff0");
      surface = cs.getPropertyValue(document.documentElement.dataset.theme === "dark" ? "--surface-3" : "--surface").trim() || "#fff";
      ink = cs.getPropertyValue("--ink-3").trim() || "#6d6890";
      const dark = document.documentElement.dataset.theme === "dark";
      // light: inked outlines like a sketchbook; dark: outlines in the page colour so overlapping people read as cut-outs
      outline = dark ? (cs.getPropertyValue("--surface").trim() || "#16132a") : (cs.getPropertyValue("--ink").trim() || "#231f42");
      legs = dark ? (cs.getPropertyValue("--ink-3").trim() || "#8a84b0") : (cs.getPropertyValue("--ink-2").trim() || "#3b3560");
    };

    const spawn = (p: Partial<Peep> = {}): Peep => {
      const dir = (Math.random() > 0.5 ? 1 : -1) as 1 | -1;
      return {
        x: Math.random() * W, depth: Math.random() ** 0.8, dir, speed: 22 + Math.random() * 18, phase: Math.random() * 6.28,
        look: newLook(colors.length), talkWith: null, talkUntil: 0, cool: 1 + Math.random() * 3, speaker: false, ...p,
      };
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      W = r.width; H = r.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const want = Math.max(10, Math.min(30, Math.round(W / 34)));
      while (peeps.length < want) peeps.push(spawn());
      peeps.length = want;
    };

    const scaleOf = (p: Peep) => (0.62 + p.depth * 0.48) * (H / 130);  // nearer = bigger
    const groundOf = (p: Peep) => H - 3 - (1 - p.depth) * H * 0.22;    // nearer = lower

    // One original flat figure: outlined shapes, no faces. Coordinates in "figure units" (~70 tall), y up from the ground.
    function drawPeep(p: Peep) {
      const L = p.look, k = scaleOf(p) * 0.95, gx = p.x, gy = groundOf(p);
      const walking = !p.talkWith;
      const s = walking ? Math.sin(p.phase) : 0;
      const bob = walking ? Math.abs(Math.cos(p.phase)) * 1.6 : Math.sin(t * 2 + p.depth * 9) * 0.4;
      const w = L.build, h = L.height, d = p.dir;
      const top = colors[L.top];
      ctx.save();
      ctx.translate(gx, gy);
      ctx.scale(k * d, k);
      ctx.globalAlpha = 0.45 + p.depth * 0.55;
      ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.strokeStyle = outline;
      const hip = -26 * h - bob, shoulder = hip - 22 * h, headY = shoulder - 9;
      // legs: two strides, the far leg drawn darker first
      const leg = (sw: number, shade: string) => {
        const footX = sw * 9, kneeX = sw * 5 + 2, kneeY = hip * 0.5 + Math.max(0, -sw) * 2;
        ctx.strokeStyle = shade; ctx.lineWidth = 6.5 * w;
        ctx.beginPath(); ctx.moveTo(0, hip); ctx.lineTo(kneeX, kneeY); ctx.lineTo(footX, -1); ctx.stroke();
        ctx.strokeStyle = outline; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(footX - 1, -1); ctx.lineTo(footX + 5, -1); ctx.stroke();  // shoe
      };
      if (L.bottom === 2) {  // long skirt / coat hem
        ctx.fillStyle = legs;
        ctx.beginPath(); ctx.moveTo(-6 * w, hip - 2); ctx.lineTo(6 * w, hip - 2); ctx.lineTo(9 * w + s * 2, -6); ctx.lineTo(-9 * w + s * 2, -6); ctx.closePath();
        ctx.fill(); ctx.strokeStyle = outline; ctx.lineWidth = 1.6; ctx.stroke();
        leg(s * 0.4, legs); leg(-s * 0.4, legs);
      } else {
        leg(-s, outline); leg(s, legs);
      }
      // back arm
      const arm = (sw: number) => {
        ctx.strokeStyle = outline; ctx.lineWidth = 6 * w + 2.4;
        ctx.beginPath(); ctx.moveTo(0, shoulder + 3); ctx.lineTo(sw * 7, shoulder + 13); ctx.lineTo(sw * 9 + 2, hip + 2); ctx.stroke();
        ctx.strokeStyle = top; ctx.lineWidth = 6 * w;
        ctx.beginPath(); ctx.moveTo(0, shoulder + 3); ctx.lineTo(sw * 7, shoulder + 13); ctx.lineTo(sw * 9 + 2, hip + 2); ctx.stroke();
      };
      arm(walking ? s : -0.2);
      // torso: a soft trapezoid, longer for coats
      const hem = L.bottom === 1 ? hip + 8 : hip + 2;
      ctx.fillStyle = top; ctx.strokeStyle = outline; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-7 * w, shoulder + 2);
      ctx.quadraticCurveTo(-8 * w, shoulder - 2, -3, shoulder - 1);
      ctx.lineTo(4, shoulder - 1);
      ctx.quadraticCurveTo(9 * w, shoulder - 1, 8 * w, shoulder + 4);
      ctx.lineTo(9 * w, hem); ctx.lineTo(-8.5 * w, hem); ctx.closePath();
      ctx.fill(); ctx.stroke();
      // bag strap + bag
      if (L.bag) {
        ctx.strokeStyle = outline; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(-5 * w, shoulder); ctx.lineTo(7 * w, hip - 3); ctx.stroke();
        ctx.fillStyle = L.bag === 1 ? legs : colors[(L.top + 2) % colors.length];
        ctx.beginPath(); ctx.roundRect(L.bag === 1 ? -14 * w : 6 * w, hip - 9, 8, 9, 2); ctx.fill(); ctx.stroke();
      }
      // neck + head
      ctx.fillStyle = SKINS[L.skin]; ctx.strokeStyle = outline; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect(-2, shoulder - 5, 4.5, 6, 1); ctx.fill();
      ctx.beginPath(); ctx.ellipse(1, headY, 6.2, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // hair styles
      ctx.fillStyle = HAIRS[L.hairTone];
      ctx.beginPath();
      switch (L.hair) {
        case 0: ctx.ellipse(-0.5, headY - 3, 6.6, 4.6, -0.15, Math.PI * 0.95, Math.PI * 2.1); break;                 // short
        case 1: ctx.ellipse(-1, headY - 2, 7, 5.5, 0, Math.PI, 0); ctx.rect(-7.6, headY - 2, 5, 11); break;         // long
        case 2: ctx.ellipse(0, headY - 3, 6.8, 5, 0, Math.PI, 0); ctx.arc(-6.5, headY - 4, 3.6, 0, Math.PI * 2); break; // bun
        case 3: ctx.ellipse(1, headY - 4.5, 7.4, 3.6, 0, Math.PI, 0); ctx.rect(1, headY - 5.2, 9, 2.2); break;     // cap
        case 4: ctx.arc(0, headY - 2, 7.6, Math.PI * 0.9, Math.PI * 2.05); ctx.arc(-6, headY + 2, 3, 0, Math.PI * 2); break; // curls
        default: ctx.ellipse(-1, headY - 3, 6.6, 4.2, 0, Math.PI, Math.PI * 2); ctx.rect(-7.4, headY - 3, 3, 6);   // side part
      }
      ctx.fill(); ctx.stroke();
      // front arm (over the torso)
      arm(walking ? -s : 0.5);
      ctx.restore();
      ctx.globalAlpha = 1;
      return gy + (headY - 8) * k;
    }

    function drawBubble(p: Peep, headY: number) {
      const k = scaleOf(p), bx = p.x + p.dir * 10 * k, by = headY - 20 * k;
      const w = 30 * k, h = 17 * k;
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = surface; ctx.strokeStyle = colors[p.look.top]; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx - w / 2, by - h / 2, w, h, 8 * k);
      ctx.moveTo(bx - p.dir * 4 * k, by + h / 2);
      ctx.lineTo(bx - p.dir * 9 * k, by + h / 2 + 6 * k);
      ctx.lineTo(bx + p.dir * 2 * k, by + h / 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = ink;
      for (let i = 0; i < 3; i++) {
        const lift = reduced ? 0 : Math.max(0, Math.sin(t * 6 - i * 0.9)) * 2 * k;
        ctx.beginPath(); ctx.arc(bx + (i - 1) * 6.5 * k, by - lift, 1.8 * k, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function step(dt: number) {
      t += dt;
      for (const p of peeps) {
        p.cool -= dt;
        if (p.talkWith) {
          if (t > p.talkUntil) { p.talkWith.talkWith = null; p.talkWith = null; p.cool = 6 + Math.random() * 6; }
          continue;
        }
        p.x += p.dir * p.speed * dt * scaleOf(p);
        p.phase += dt * p.speed * 0.26;
        if (p.x < -40 || p.x > W + 40) Object.assign(p, spawn({ dir: p.x < 0 ? 1 : -1, x: p.x < 0 ? -30 : W + 30 }));
      }
      // two people walking towards each other at a similar depth may stop for a chat
      for (let i = 0; i < peeps.length; i++) for (let j = i + 1; j < peeps.length; j++) {
        const a = peeps[i], b = peeps[j];
        if (a.talkWith || b.talkWith || a.cool > 0 || b.cool > 0 || a.dir === b.dir) continue;
        const gap = (b.x - a.x) * a.dir;            // > 0 when b is ahead of a
        if (gap > 22 && gap < 40 && Math.abs(a.depth - b.depth) < 0.5 && Math.random() < 0.7) {
          const until = t + 3.5 + Math.random() * 2.5;
          a.talkWith = b; b.talkWith = a; a.talkUntil = b.talkUntil = until; a.speaker = true; b.speaker = false;
        }
      }
    }

    function render() {
      ctx.clearRect(0, 0, W, H);
      const sorted = [...peeps].sort((a, b) => a.depth - b.depth);
      const heads = new Map<Peep, number>();
      for (const p of sorted) heads.set(p, drawPeep(p));
      for (const p of sorted) {
        if (!p.talkWith) continue;
        const myTurn = (Math.floor(t / 1.4) % 2 === 0) === p.speaker;
        if (myTurn) drawBubble(p, heads.get(p)!);
      }
    }

    const loop = (now: number) => {
      const dt = Math.min(0.2, (now - last) / 1000); last = now;
      step(dt); render();
      raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
    };
    const start = () => { if (!raf && !reduced) { last = performance.now(); raf = requestAnimationFrame(loop); } };

    readColors(); resize();
    if (import.meta.env.DEV) (canvas as unknown as { __peeps: Peep[] }).__peeps = peeps;
    if (reduced) {
      // a still frame: a pair mid-conversation plus a few passers-by
      peeps.forEach((p, i) => { p.x = ((i + 0.5) / peeps.length) * W; });
      if (peeps.length > 2) { const [a, b] = peeps; a.x = W * 0.62; b.x = W * 0.62 + 30; a.dir = 1; b.dir = -1; a.depth = b.depth = 0.8; a.talkWith = b; b.talkWith = a; a.speaker = true; a.talkUntil = b.talkUntil = 1e9; }
      render();
    } else start();

    const ro = new ResizeObserver(() => { resize(); if (reduced) render(); });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); });
    io.observe(canvas);
    const onVis = () => {
      if (document.hidden) return;
      const r = canvas.getBoundingClientRect();       // IO can report stale "not visible" for tabs loaded in the background
      visible = r.bottom > 0 && r.top < window.innerHeight;
      start();
    };
    document.addEventListener("visibilitychange", onVis);
    const mo = new MutationObserver(() => { readColors(); if (reduced) render(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); mo.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  return <canvas ref={ref} className="clubs-crowd" aria-hidden="true" />;
}
