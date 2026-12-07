import { useEffect, useRef } from "react";

/*
 * A quiet crowd for the Clubs page, inspired by the "crowd canvas" idea (zadvorsky's CodePen / Skiper UI, Open Peeps),
 * rebuilt for Smoothie: no image sprite and no animation library, just simple figures drawn in the brand palette.
 * People stroll across the header band in both directions with a gentle bob; now and then two who meet stop,
 * turn to each other and take turns talking (speech bubbles), then walk on. That's what clubs are for.
 * Pauses off-screen and in hidden tabs, follows the theme, and shows one still frame for reduced motion.
 */

type Peep = {
  x: number; depth: number; dir: 1 | -1; speed: number; phase: number;
  tone: number; talkWith: Peep | null; talkUntil: number; cool: number; speaker: boolean;
};

const TONES = ["--coral", "--peach", "--violet", "--violet"];

export function ClubsCrowd() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const maybe = canvas?.getContext("2d");
    if (!canvas || !maybe) return;
    const ctx: CanvasRenderingContext2D = maybe;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, raf = 0, visible = true, last = performance.now(), t = 0;
    let colors: string[] = [], surface = "#fff", ink = "#231f42";
    const peeps: Peep[] = [];

    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      colors = TONES.map((v) => cs.getPropertyValue(v).trim() || "#7a6ff0");
      surface = cs.getPropertyValue(document.documentElement.dataset.theme === "dark" ? "--surface-3" : "--surface").trim() || "#fff";
      ink = cs.getPropertyValue("--ink-3").trim() || "#6d6890";
    };

    const spawn = (p: Partial<Peep> = {}): Peep => {
      const dir = (Math.random() > 0.5 ? 1 : -1) as 1 | -1;
      return {
        x: Math.random() * W, depth: Math.random(), dir, speed: 24 + Math.random() * 16, phase: Math.random() * 6.28,
        tone: (Math.random() * colors.length) | 0, talkWith: null, talkUntil: 0, cool: 1 + Math.random() * 3, speaker: false, ...p,
      };
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      W = r.width; H = r.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const want = Math.max(6, Math.min(14, Math.round(W / 70)));
      while (peeps.length < want) peeps.push(spawn());
      peeps.length = want;
    };

    const scaleOf = (p: Peep) => 0.55 + p.depth * 0.38;           // nearer = bigger
    const groundOf = (p: Peep) => H - 4 - (1 - p.depth) * 14;     // nearer = lower

    function drawPeep(p: Peep) {
      const k = scaleOf(p), gx = p.x, gy = groundOf(p);
      const walking = !p.talkWith;
      const swing = walking ? Math.sin(p.phase) : 0;
      const bob = walking ? Math.abs(Math.cos(p.phase)) * 2.2 * k : Math.sin(t * 2 + p.depth * 9) * 0.6;
      const c = colors[p.tone];
      ctx.globalAlpha = 0.5 + p.depth * 0.4;
      ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineCap = "round"; ctx.lineWidth = 3.2 * k;
      const hipY = gy - 17 * k - bob;
      // legs
      ctx.beginPath();
      ctx.moveTo(gx, hipY); ctx.lineTo(gx + swing * 6 * k, gy);
      ctx.moveTo(gx, hipY); ctx.lineTo(gx - swing * 6 * k, gy);
      ctx.stroke();
      // torso (a soft capsule leaning slightly forward when walking)
      const lean = walking ? p.dir * 1.5 * k : 0;
      ctx.beginPath();
      ctx.roundRect(gx - 8 * k + lean, hipY - 22 * k, 16 * k, 24 * k, 8 * k);
      ctx.fill();
      // arm swing
      ctx.lineWidth = 2.6 * k;
      ctx.beginPath();
      ctx.moveTo(gx + lean, hipY - 16 * k);
      ctx.lineTo(gx + lean - swing * 6 * k + (walking ? 0 : p.dir * 5 * k), hipY - 5 * k);
      ctx.stroke();
      // head, facing direction shown by a tiny offset
      ctx.beginPath();
      ctx.arc(gx + lean + p.dir * 1.2 * k, hipY - 30 * k, 7 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      return hipY - 30 * k;
    }

    function drawBubble(p: Peep, headY: number) {
      const k = scaleOf(p), bx = p.x + p.dir * 10 * k, by = headY - 20 * k;
      const w = 30 * k, h = 17 * k;
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = surface; ctx.strokeStyle = colors[p.tone]; ctx.lineWidth = 1.5;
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
        p.phase += dt * p.speed * 0.32;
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
