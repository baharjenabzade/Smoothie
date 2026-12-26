import { useEffect, useRef } from "react";

/*
 * A quiet crowd for the Clubs page, drawn in code as original one-ink figures: tall, long-limbed people with small
 * profile heads, solid coats or outlined clothes, scribbled hair and a few line props (coffee, phone, laptop, book).
 * One ink on the page colour, so it reads as a sketchbook in light mode and chalk on slate in dark mode.
 * People stroll in both directions; now and then two who meet slow down, turn to each other and take turns talking:
 * the speaker gestures and an outlined bubble pops up with a small doodle. That's what clubs are for.
 * Pauses off-screen and in hidden tabs, follows the theme, and shows one still frame for reduced motion.
 */

type Look = {
  height: number; build: number; coat: 0 | 1 | 2; legs: 0 | 1; hair: number; prop: number; glasses: boolean;
};
type Peep = {
  x: number; depth: number; dir: 1 | -1; speed: number; v: number; phase: number; look: Look;
  talkWith: Peep | null; talkUntil: number; cool: number; speaker: boolean;
};

const ICONS = 5;  // dots, scribble, heart, star, note
const pick = (n: number) => (Math.random() * n) | 0;
const newLook = (): Look => ({
  height: 0.92 + Math.random() * 0.16, build: 0.9 + Math.random() * 0.2,
  coat: pick(3) as 0 | 1 | 2,          // 0 short solid top, 1 long solid coat, 2 outlined jumper
  legs: (Math.random() < 0.55 ? 0 : 1) as 0 | 1,  // 0 solid trousers, 1 outlined trousers
  hair: pick(6), prop: pick(5), glasses: Math.random() < 0.25,
});
const easeOutBack = (p: number) => { const c = 1.6; p = Math.min(1, Math.max(0, p)) - 1; return 1 + (c + 1) * p ** 3 + c * p ** 2; };

export function ClubsCrowd() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const maybe = canvas?.getContext("2d");
    if (!canvas || !maybe) return;
    const ctx: CanvasRenderingContext2D = maybe;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, raf = 0, visible = true, last = performance.now(), t = 0;
    let ink = "#231f42", paper = "#fff";
    const peeps: Peep[] = [];

    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      ink = cs.getPropertyValue("--ink").trim() || "#231f42";
      paper = cs.getPropertyValue("--bg").trim() || "#fff";  // the token, not body's computed colour, which is mid-transition on a theme switch
    };

    const spawn = (p: Partial<Peep> = {}): Peep => {
      const dir = (Math.random() > 0.5 ? 1 : -1) as 1 | -1, speed = 24 + Math.random() * 14;
      return {
        x: Math.random() * W, depth: Math.random(), dir, speed, v: speed, phase: Math.random() * 6.28,
        look: newLook(), talkWith: null, talkUntil: 0, cool: 1 + Math.random() * 4, speaker: false, ...p,
      };
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      W = r.width; H = r.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const want = Math.max(6, Math.min(15, Math.round(W / 60)));
      while (peeps.length < want) peeps.push(spawn());
      peeps.length = want;
    };

    const scaleOf = (p: Peep) => (0.6 + p.depth * 0.22) * (H / 150);    // nearer = a little bigger
    const groundOf = (p: Peep) => H - 7 - (1 - p.depth) * H * 0.07;     // nearer = a little lower

    // One figure ~128 units tall, y up from the ground (negative), facing +x before the mirror.
    function drawPeep(p: Peep) {
      const L = p.look, k = scaleOf(p), gy = groundOf(p);
      const pace = Math.min(1, p.v / p.speed);
      const s = Math.sin(p.phase) * pace, c = Math.cos(p.phase);
      const bob = Math.abs(c) * 1.8 * pace;
      const h = L.height, w = L.build;
      const lw = 1.7 / k;                                        // hairline that stays ~1.7px on screen

      ctx.save();
      ctx.translate(p.x, gy);
      ctx.scale(k * p.dir, k);
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      const hip = -62 * h - bob, shoulder = hip - 40 * h, headY = shoulder - 15;
      ctx.rotate(0.035 * pace);

      // a limb: solid ink, or an ink outline filled with the page so it hides what is behind it
      const limb = (pts: number[], width: number, solid: boolean) => {
        const path = () => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); };
        ctx.strokeStyle = ink; ctx.lineWidth = width + (solid ? 0 : lw * 2); path(); ctx.stroke();
        if (!solid) { ctx.strokeStyle = paper; ctx.lineWidth = width; path(); ctx.stroke(); }
      };
      const leg = (swing: number, lift: number) => {
        const T = 31 * h, S = 31 * h, a = swing * 0.42, bend = Math.max(0, lift) * 0.7;
        const kx = Math.sin(a) * T, ky = hip + Math.cos(a) * T;
        const fx = kx + Math.sin(a - bend) * S, fy = ky + Math.cos(a - bend) * S;
        limb([0, hip, kx, ky, fx, fy - 2], L.legs === 0 ? 7 * w : 8 * w, L.legs === 0);
        ctx.fillStyle = ink;                                     // shoe
        ctx.beginPath(); ctx.ellipse(fx + 4, fy - 1, 7, 2.8, 0, 0, Math.PI * 2); ctx.fill();
      };
      const solidTop = L.coat !== 2;
      let hand = { x: 0, y: 0 };
      const arm = (swing: number, raise = 0) => {
        const a = -swing * 0.5 - raise, U = 21 * h, F = 19 * h;
        const ex = Math.sin(a) * U, ey = shoulder + 5 + Math.cos(a) * U;
        const b = a - 0.3 - raise * 0.7;
        const hx = ex + Math.sin(b) * F, hy = ey + Math.cos(b) * F;
        limb([0, shoulder + 4, ex, ey, hx, hy], 6 * w, solidTop);
        ctx.fillStyle = paper; ctx.strokeStyle = ink; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.arc(hx, hy + 1, 2.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        hand = { x: hx, y: hy };
      };

      const talking = !!p.talkWith && p.v < 1;
      const myTurn = talking && ((Math.floor(t / 1.8) % 2 === 0) === p.speaker);
      const gesture = myTurn ? 1.15 + Math.sin(t * 5) * 0.25 : 0;

      leg(-s, -c);                                               // far leg
      arm(-s);                                                   // far arm
      leg(s, c);                                                 // near leg

      // torso: a long tapered shape; the long coat flares and swings a little
      const hem = L.coat === 1 ? hip + 30 * h : hip + 4;
      const flare = L.coat === 1 ? 4 + s * 2 : 1;
      ctx.beginPath();
      ctx.moveTo(-9 * w, shoulder + 3);
      ctx.quadraticCurveTo(-9 * w, shoulder - 2, -2, shoulder - 2);
      ctx.lineTo(5, shoulder - 2);
      ctx.quadraticCurveTo(10 * w, shoulder - 1, 9 * w, shoulder + 6);
      ctx.lineTo(8 * w + flare, hem);
      ctx.lineTo(-9 * w - flare, hem);
      ctx.closePath();
      ctx.fillStyle = solidTop ? ink : paper; ctx.strokeStyle = ink; ctx.lineWidth = lw;
      ctx.fill(); ctx.stroke();
      if (!solidTop) {                                           // jumper ribbing
        ctx.beginPath(); ctx.moveTo(-8 * w, hem - 4); ctx.lineTo(8 * w, hem - 4); ctx.stroke();
      }

      // neck + head in profile: page-filled, inked outline, a nose and a dot of an eye
      ctx.fillStyle = paper; ctx.strokeStyle = ink; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(-1.5, shoulder - 1); ctx.lineTo(-1, shoulder - 9); ctx.moveTo(3, shoulder - 1); ctx.lineTo(3.5, shoulder - 9); ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(1, headY, 7, 8.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7.6, headY - 2); ctx.lineTo(10.5, headY + 2.5); ctx.lineTo(7.4, headY + 3); ctx.stroke();  // nose
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(4.6, headY - 1.5, 0.9, 0, Math.PI * 2); ctx.fill();
      if (L.glasses) { ctx.beginPath(); ctx.arc(4.8, headY - 1.5, 2.6, 0, Math.PI * 2); ctx.moveTo(2.2, headY - 2); ctx.lineTo(-3, headY - 3); ctx.stroke(); }
      // hair
      ctx.fillStyle = ink; ctx.beginPath();
      switch (L.hair) {
        case 0: ctx.ellipse(-1, headY - 5, 7.6, 4.6, -0.2, Math.PI * 0.9, Math.PI * 2.05); ctx.fill(); break;           // short
        case 1: ctx.ellipse(0, headY - 6, 7.4, 4, -0.1, Math.PI, 0); ctx.fill();                                       // quiff
                ctx.beginPath(); ctx.ellipse(5, headY - 10, 5, 3, -0.5, 0, Math.PI * 2); ctx.fill(); break;
        case 2: ctx.ellipse(0, headY - 5, 7.4, 4.4, 0, Math.PI, 0); ctx.fill();                                        // bun
                ctx.beginPath(); ctx.arc(-3, headY - 12, 3.6, 0, Math.PI * 2); ctx.fill(); break;
        case 3: ctx.ellipse(-1, headY - 3, 7.8, 6, 0, Math.PI * 0.75, Math.PI * 2.05); ctx.fill();                    // bob
                ctx.beginPath(); ctx.roundRect(-8, headY - 3, 6, 11, 3); ctx.fill(); break;
        case 4: ctx.strokeStyle = ink; ctx.lineWidth = lw * 1.2;                                                    // curls
                for (let i = 0; i < 6; i++) { ctx.moveTo(-6 + i * 2.6 + 2.6, headY - 7 - (i % 2) * 2.2); ctx.arc(-6 + i * 2.6, headY - 7 - (i % 2) * 2.2, 2.6, 0, Math.PI * 2); }
                ctx.stroke(); break;
        default: ctx.ellipse(-2, headY - 2, 7, 7.5, 0, Math.PI * 0.55, Math.PI * 1.95); ctx.fill();                  // long
                ctx.beginPath(); ctx.roundRect(-9, headY - 3, 5.5, 18, 3); ctx.fill();
      }
      arm(s, gesture);                                           // near arm, raised when speaking

      // a line prop held in the near hand (not while gesturing)
      if (!gesture && L.prop) {
        ctx.strokeStyle = ink; ctx.fillStyle = paper; ctx.lineWidth = lw;
        const { x, y } = hand;
        if (L.prop === 1) {                                      // coffee with steam
          ctx.beginPath(); ctx.roundRect(x - 1, y - 9, 6, 8, 1.5); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x + 2, y - 11); ctx.bezierCurveTo(x, y - 14, x + 4, y - 16, x + 2, y - 20); ctx.stroke();
        } else if (L.prop === 2) {                               // phone
          ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(x - 1, y - 8, 4.5, 8, 1); ctx.fill();
        } else if (L.prop === 3) {                               // laptop under the arm
          ctx.beginPath(); ctx.roundRect(x - 12, y - 6, 18, 3.4, 1); ctx.fill(); ctx.stroke();
        } else {                                                 // book
          ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(x - 3, y - 10, 7, 10, 1); ctx.fill();
        }
      }
      ctx.restore();
      return { headTop: gy + (headY - 14) * k, k };
    }

    function drawIcon(kind: number, x: number, y: number, k: number) {
      ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (kind === 1) {                                          // a thinking scribble
        for (let i = 0; i <= 40; i++) {
          const a = i / 40 * Math.PI * 4, r = (3 + Math.sin(i * 0.7) * 1.4) * k;
          const px = x + Math.cos(a) * r + (i / 40 - 0.5) * 6 * k, py = y + Math.sin(a) * r * 0.8;
          i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.stroke();
      } else if (kind === 2) {                                   // heart
        ctx.moveTo(x, y + 4 * k);
        ctx.bezierCurveTo(x - 7 * k, y - 1 * k, x - 4 * k, y - 7 * k, x, y - 3 * k);
        ctx.bezierCurveTo(x + 4 * k, y - 7 * k, x + 7 * k, y - 1 * k, x, y + 4 * k); ctx.stroke();
      } else if (kind === 3) {                                   // star
        for (let i = 0; i < 10; i++) { const r = (i % 2 ? 2.2 : 5.4) * k, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
        ctx.closePath(); ctx.stroke();
      } else if (kind === 4) {                                   // music note
        ctx.arc(x - 2 * k, y + 3 * k, 2.3 * k, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x + 0.3 * k, y + 3 * k); ctx.lineTo(x + 0.3 * k, y - 5 * k); ctx.lineTo(x + 4.5 * k, y - 3.5 * k); ctx.stroke();
      } else {                                                   // typing dots
        for (let i = 0; i < 3; i++) {
          const lift = reduced ? 0 : Math.max(0, Math.sin(t * 6 - i * 0.9)) * 1.8 * k;
          ctx.moveTo(x + (i - 1) * 5.5 * k + 1.6 * k, y - lift); ctx.arc(x + (i - 1) * 5.5 * k, y - lift, 1.6 * k, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }

    function drawBubble(p: Peep, head: { headTop: number; k: number }) {
      const pop = reduced ? 1 : easeOutBack((t % 1.8) / 0.32);   // pop in over ~0.3s at the start of each turn
      const k = head.k, bx = p.x + p.dir * 8 * k, by = head.headTop - 14 * k;
      const icon = (Math.floor(t / 1.8) + (p.speaker ? 0 : 2) + p.look.hair) % ICONS;
      ctx.save();
      ctx.translate(bx, by + 10 * k); ctx.scale(pop, pop); ctx.translate(-bx, -(by + 10 * k));
      const w = 26 * k, h = 18 * k;
      ctx.fillStyle = paper; ctx.strokeStyle = ink; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx - w / 2, by - h / 2, w, h, 9 * k);
      ctx.moveTo(bx - p.dir * 2 * k, by + h / 2 - 0.5);
      ctx.lineTo(bx - p.dir * 7 * k, by + h / 2 + 6 * k);
      ctx.lineTo(bx + p.dir * 4 * k, by + h / 2 - 0.5);
      ctx.fill(); ctx.stroke();
      drawIcon(icon, bx, by, k);
      ctx.restore();
    }

    function step(dt: number) {
      t += dt;
      for (const p of peeps) {
        p.cool -= dt;
        if (p.talkWith && t > p.talkUntil) { p.talkWith.talkWith = null; p.talkWith = null; p.cool = 7 + Math.random() * 6; }
        const target = p.talkWith ? 0 : p.speed;
        p.v += (target - p.v) * Math.min(1, dt * (p.talkWith ? 3.5 : 1.6));   // ease into and out of a stop
        p.x += p.dir * p.v * dt * scaleOf(p);
        p.phase += dt * p.v * 0.16;
        if (p.x < -50 || p.x > W + 50) Object.assign(p, spawn({ dir: p.x < 0 ? 1 : -1, x: p.x < 0 ? -40 : W + 40 }));
      }
      // two people walking towards each other at a similar depth may stop for a chat (at most two chats at once)
      if (peeps.filter((p) => p.talkWith).length / 2 >= 2) return;
      for (let i = 0; i < peeps.length; i++) for (let j = i + 1; j < peeps.length; j++) {
        const a = peeps[i], b = peeps[j];
        if (a.talkWith || b.talkWith || a.cool > 0 || b.cool > 0 || a.dir === b.dir) continue;
        const gap = (b.x - a.x) * a.dir;
        if (gap > 46 * scaleOf(a) && gap < 62 * scaleOf(a) && Math.abs(a.depth - b.depth) < 0.35) {
          const until = t + 4.5 + Math.random() * 3;
          a.talkWith = b; b.talkWith = a; a.talkUntil = b.talkUntil = until; a.speaker = Math.random() < 0.5; b.speaker = !a.speaker;
          return;
        }
      }
    }

    function render() {
      ctx.clearRect(0, 0, W, H);
      const sorted = [...peeps].sort((a, b) => a.depth - b.depth);
      const heads = new Map<Peep, { headTop: number; k: number }>();
      for (const p of sorted) heads.set(p, drawPeep(p));
      for (const p of sorted) {
        if (!p.talkWith || p.v > 1) continue;
        if ((Math.floor(t / 1.8) % 2 === 0) === p.speaker) drawBubble(p, heads.get(p)!);
      }
    }

    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      step(dt); render();
      raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
    };
    const start = () => { if (!raf && !reduced) { last = performance.now(); raf = requestAnimationFrame(loop); } };

    readColors(); resize();
    if (process.env.NODE_ENV !== "production") (canvas as unknown as { __peeps: Peep[] }).__peeps = peeps;
    if (reduced) {
      // a still frame: a pair mid-conversation plus a few passers-by
      peeps.forEach((p, i) => { p.x = ((i + 0.5) / peeps.length) * W; });
      if (peeps.length > 2) {
        const [a, b] = peeps;
        Object.assign(a, { x: W * 0.6, dir: 1, depth: 0.9, v: 0, talkWith: b, talkUntil: 1e9, speaker: true });
        Object.assign(b, { x: W * 0.6 + 56, dir: -1, depth: 0.9, v: 0, talkWith: a, talkUntil: 1e9, speaker: false });
      }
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
