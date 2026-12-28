import "@fontsource/caveat/latin-600.css";
import { useEffect, useRef, useState } from "react";
import photoUrl from "../assets/founder.webp";
import "../styles/lanyard.css";

/*
 * A staff ID card hanging from a lanyard: the rope is a small verlet simulation drawn on a canvas, the card follows
 * its end, tilts towards the pointer and flips when tapped. Adapted from an open-source "ID card lanyard" component:
 * kept inside its own box (not a page overlay), in Smoothie's palette, with no web fonts loaded from Google and no
 * fake QR code. The simulation only runs while the card is on screen.
 */

export interface IdCardProps {
  name: string; role: string; location: string; idNumber: string; since: string;
  site: { label: string; href: string };
  githubUrl?: string;
  pillars: [string, string, string];
  /** the owner's own IELTS bands */
  scores: { overall: string; speaking: string; writing: string };
  hint: string;
  /** visible labels on the card, so they can follow the page language */
  labels: { location: string; overall: string; speaking: string; writing: string; visit: string; connect: string; signature: string; flip: string };
}

export function IdCardLanyard({ name, role, location, idNumber, since, site, githubUrl, pillars, scores, hint, labels }: IdCardProps) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const flipperRef = useRef<HTMLDivElement>(null);
  const [interacted, setInteracted] = useState(false);
  const [flippedLabel, setFlippedLabel] = useState(false);

  useEffect(() => {
    const scene = sceneRef.current, canvas = canvasRef.current, card = cardRef.current, flipper = flipperRef.current;
    const ctx = canvas?.getContext("2d");
    if (!scene || !canvas || !card || !flipper || !ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const N = 13, SEG = 105 / (N - 1), GRAVITY = 0.55, FRICTION = 0.97, ITER = 6, TAP = 6, TILT = 9;
    const anchor = { x: 0, y: 8 };
    let W = 0, H = 0;
    const resize = () => {
      const r = scene.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      anchor.x = Math.max(W, 260) / 2;
    };
    resize();

    type Pt = { x: number; y: number; ox: number; oy: number };
    const pts: Pt[] = Array.from({ length: N }, (_, i) => ({ x: anchor.x, y: anchor.y + i * SEG, ox: anchor.x, oy: anchor.y + i * SEG }));
    // start with a little swing so the card visibly hangs and settles
    if (!reduced) pts[N - 1].ox -= 1;

    let dragging = false, flipped = false, flip = 0, raf = 0, visible = true;
    let down = { x: 0, y: 0 }, pointer = { x: 0, y: 0 }, last = { x: 0, y: 0 }, vel = { x: 0, y: 0 }, mouse = { x: -1e4, y: -1e4 };
    const tilt = { x: 0, y: 0 };
    const pos = (e: PointerEvent) => { const r = scene.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const clampP = (p: { x: number; y: number }) => {
      // before layout the box can report 0×0; never clamp the rope into that, or the card starts sideways and swings for seconds
      p.x = Math.max(18, Math.min(Math.max(W, 260) - 18, p.x)); p.y = Math.max(anchor.y + 20, Math.min(Math.max(H, 560) - 30, p.y)); return p;
    };

    function step() {
      for (let i = 1; i < N; i++) {
        if (dragging && i === N - 1) continue;
        const p = pts[i], vx = (p.x - p.ox) * FRICTION, vy = (p.y - p.oy) * FRICTION;
        p.ox = p.x; p.oy = p.y; p.x += vx; p.y += vy + GRAVITY;
      }
      pts[0].x = anchor.x; pts[0].y = anchor.y;
      if (dragging) { pts[N - 1].x = pointer.x; pts[N - 1].y = pointer.y; }
      for (let k = 0; k < ITER; k++) {
        for (let i = 0; i < N - 1; i++) {
          const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-4;
          const f = (SEG - d) / d * 0.5;
          if (i > 0) { a.x -= dx * f; a.y -= dy * f; }
          if (!(dragging && i + 1 === N - 1)) { b.x += dx * f; b.y += dy * f; }
        }
      }
      for (let i = 1; i < N; i++) clampP(pts[i]);
    }

    function draw() {
      ctx!.clearRect(0, 0, W, H);
      const ribbon = (style: string, width: number, dx = 0, dy = 0) => {
        ctx!.beginPath(); ctx!.moveTo(pts[0].x + dx, pts[0].y + dy);
        for (let i = 1; i < N - 1; i++) ctx!.quadraticCurveTo(pts[i].x + dx, pts[i].y + dy, (pts[i].x + pts[i + 1].x) / 2 + dx, (pts[i].y + pts[i + 1].y) / 2 + dy);
        ctx!.lineTo(pts[N - 1].x + dx, pts[N - 1].y + dy);
        ctx!.strokeStyle = style; ctx!.lineWidth = width; ctx!.lineCap = "round"; ctx!.lineJoin = "round"; ctx!.stroke();
      };
      ribbon("rgba(10,8,30,.28)", 16, 2, 4);
      ribbon("#4b36b0", 15);                 // deep violet strap
      ribbon("#f26d5b", 3);                  // coral centre stripe
      // metal clip at the top
      ctx!.save(); ctx!.translate(anchor.x, anchor.y - 2);
      const g = ctx!.createLinearGradient(-11, -9, 11, 9);
      g.addColorStop(0, "#eceef2"); g.addColorStop(.5, "#a9adb6"); g.addColorStop(1, "#5d6169");
      ctx!.fillStyle = g; ctx!.beginPath(); ctx!.roundRect(-11, -9, 22, 16, 4); ctx!.fill();
      ctx!.fillStyle = "#3a3d42"; ctx!.beginPath(); ctx!.arc(0, 0, 2.2, 0, Math.PI * 2); ctx!.fill();
      ctx!.restore();
    }

    function place() {
      const a = pts[N - 1], b = pts[N - 2];
      card!.style.left = a.x - card!.offsetWidth / 2 + "px";
      card!.style.top = a.y + "px";
      card!.style.transform = `rotate(${Math.atan2(a.y - b.y, a.x - b.x) - Math.PI / 2}rad)`;
      flip += ((flipped ? 180 : 0) - flip) * (reduced ? 1 : 0.16);
      let tx = 0, ty = 0;
      if (!dragging && mouse.x > -1000) {
        const cx = card!.offsetLeft + card!.offsetWidth / 2, cy = card!.offsetTop + card!.offsetHeight / 2;
        ty = Math.max(-1, Math.min(1, (mouse.x - cx) / (card!.offsetWidth / 2))) * TILT;
        tx = -Math.max(-1, Math.min(1, (mouse.y - cy) / (card!.offsetHeight / 2))) * TILT;
        card!.style.setProperty("--mx", Math.max(0, Math.min(100, (mouse.x - card!.offsetLeft) / card!.offsetWidth * 100)) + "%");
        card!.style.setProperty("--my", Math.max(0, Math.min(100, (mouse.y - card!.offsetTop) / card!.offsetHeight * 100)) + "%");
        card!.classList.add("is-hover");
      } else card!.classList.remove("is-hover");
      tilt.x += (tx - tilt.x) * 0.12; tilt.y += (ty - tilt.y) * 0.12;
      flipper!.style.transform = `rotateY(${flip + tilt.y}deg) rotateX(${tilt.x}deg)`;
    }

    const loop = () => { step(); draw(); place(); raf = visible ? requestAnimationFrame(loop) : 0; };
    const start = () => { if (!raf) raf = requestAnimationFrame(loop); };

    const toggle = () => { flipped = !flipped; setFlippedLabel(flipped); };
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("a")) return;   // links on the back stay links
      e.preventDefault();
      dragging = true; setInteracted(true);
      card.setPointerCapture(e.pointerId);
      pointer = last = down = clampP(pos(e));
      start();
    };
    const onMove = (e: PointerEvent) => {
      mouse = pos(e);
      if (!dragging) return;
      const p = clampP({ ...mouse });
      vel = { x: p.x - last.x, y: p.y - last.y }; last = p; pointer = p;
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      const p = pos(e), end = pts[N - 1];
      if (Math.hypot(p.x - down.x, p.y - down.y) < TAP) { toggle(); end.ox = end.x; end.oy = end.y; return; }
      end.ox = end.x - vel.x; end.oy = end.y - vel.y;
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setInteracted(true); toggle(); } };
    const onLeave = () => { mouse = { x: -1e4, y: -1e4 }; };

    card.addEventListener("pointerdown", onDown);
    card.addEventListener("keydown", onKey);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    scene.addEventListener("pointerleave", onLeave);
    const ro = new ResizeObserver(resize); ro.observe(scene);
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) start(); }); io.observe(scene);
    start();
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      card.removeEventListener("pointerdown", onDown); card.removeEventListener("keydown", onKey);
      window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp);
      scene.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div className="idc-scene" ref={sceneRef} dir="ltr">
      <canvas className="idc-rope" ref={canvasRef} aria-hidden="true" />
      <div className="idc-card" ref={cardRef} role="button" tabIndex={0} aria-pressed={flippedLabel} aria-label={labels.flip}>
        <div className="idc-flipper" ref={flipperRef}>
          <div className="idc-face idc-front">
            <div className="idc-hole" />
            <div className="idc-holo" />
            <div className="idc-header">
              <div className="idc-brand"><b>SMOOTHIE</b><small>IELTS practice</small></div>
              <div className="idc-pillars">{pillars.map((p) => <span key={p}>{p}</span>)}<i /></div>
            </div>
            <div className="idc-photo">
              <img src={photoUrl} alt="" draggable={false} />
              <span className="idc-verified" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M4 12l5 5L20 6" /></svg>
              </span>
            </div>
            <h2 className="idc-name">{name}</h2>
            <p className="idc-role">{role}</p>
            <div className="idc-divider" />
            <dl className="idc-rows">
              <div><dt>{labels.location}</dt><dd>{location}</dd></div>
            </dl>
            <dl className="idc-scores">
              {(["overall", "speaking", "writing"] as const).map((k) => <div key={k}><dt>{labels[k]}</dt><dd>{scores[k]}</dd></div>)}
            </dl>
            <div className="idc-footer">Speak<i>·</i>Write<i>·</i>Grow</div>
          </div>

          <div className="idc-face idc-back">
            <div className="idc-hole" />
            <div className="idc-holo" />
            <div className="idc-stripe" />
            <div className="idc-num"><span>NO. {idNumber}</span><em>{since}</em></div>
            <div className="idc-barcode" aria-hidden="true">
              {Array.from({ length: 30 }, (_, i) => <span key={i} style={{ height: ((i * 37) % 100 > 40 ? 100 : 55) + "%" }} />)}
            </div>
            <a className="idc-visit" href={site.href}><b>{labels.visit}</b>{site.label}</a>
            {githubUrl && (
              <div className="idc-connect">
                <span>{labels.connect}</span>
                <a href={githubUrl} target="_blank" rel="noopener noreferrer" aria-label="GitHub">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
                  </svg>
                </a>
              </div>
            )}
            <div className="idc-sig"><div className="idc-script">{name}</div><small>{labels.signature}</small></div>
          </div>
        </div>
      </div>
      <div className={`idc-hint ${interacted ? "is-hidden" : ""}`} aria-hidden="true">{hint}</div>
    </div>
  );
}
