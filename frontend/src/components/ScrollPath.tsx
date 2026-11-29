import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../lib/hooks";

/**
 * "The smoother path": a thin S-curved line in the logo's three colours that runs down the page margin
 * and draws itself with scroll progress. Stations light up as the line reaches each section.
 */
export function ScrollPath({ targetSelector = "[data-station]" }: { targetSelector?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const reduced = usePrefersReducedMotion();
  const [geo, setGeo] = useState<{ h: number; d: string; stations: number[] }>({ h: 0, d: "", stations: [] });
  const [lit, setLit] = useState<number>(-1);

  // build the path from the real positions of the sections
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const build = () => {
      const parent = wrap.parentElement!;
      const top = parent.getBoundingClientRect().top + window.scrollY;
      const stations = [...parent.querySelectorAll<HTMLElement>(targetSelector)].map((el) => el.getBoundingClientRect().top + window.scrollY - top + 40);
      const h = parent.scrollHeight;
      if (!stations.length) return;
      const W = 56, mid = W / 2, amp = 18;
      let d = `M${mid} ${stations[0]}`;
      for (let i = 1; i < stations.length; i++) {
        const y0 = stations[i - 1], y1 = stations[i], dy = y1 - y0, dir = i % 2 ? 1 : -1;
        // two opposing curves between stations make one gentle "S", echoing the logo
        d += ` C${mid + amp * dir} ${y0 + dy * 0.25}, ${mid + amp * dir} ${y0 + dy * 0.45}, ${mid} ${y0 + dy * 0.5}`;
        d += ` C${mid - amp * dir} ${y0 + dy * 0.55}, ${mid - amp * dir} ${y0 + dy * 0.75}, ${mid} ${y1}`;
      }
      setGeo({ h, d, stations });
    };
    build();
    const ro = new ResizeObserver(build);
    ro.observe(wrap.parentElement!);
    window.addEventListener("load", build);
    return () => { ro.disconnect(); window.removeEventListener("load", build); };
  }, [targetSelector]);

  // draw with scroll (rAF-throttled)
  useEffect(() => {
    const path = pathRef.current;
    const wrap = wrapRef.current;
    if (!path || !wrap || !geo.d) return;
    const len = path.getTotalLength();
    path.style.strokeDasharray = `${len}`;
    if (reduced) { path.style.strokeDashoffset = "0"; setLit(geo.stations.length - 1); return; }
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = wrap.getBoundingClientRect();
      const head = window.innerHeight * 0.62 - rect.top; // the line's tip follows a point 62% down the viewport
      const first = geo.stations[0], last = geo.stations[geo.stations.length - 1];
      const p = Math.max(0, Math.min(1, (head - first) / (last - first)));
      path.style.strokeDashoffset = `${len * (1 - p)}`;
      let n = -1;
      geo.stations.forEach((s, i) => { if (head >= s - 4) n = i; });
      setLit(n);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, [geo, reduced]);

  return (
    <div ref={wrapRef} className="scroll-path" aria-hidden="true">
      {geo.d && (
        <svg width="56" height={geo.h} viewBox={`0 0 56 ${geo.h}`}>
          <defs>
            <linearGradient id="sp-grad" x1="0" y1="0" x2="0" y2={geo.h} gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="var(--coral)" />
              <stop offset="0.5" stopColor="var(--peach)" />
              <stop offset="1" stopColor="var(--violet)" />
            </linearGradient>
          </defs>
          <path d={geo.d} className="sp-track" />
          <path ref={pathRef} d={geo.d} className="sp-line" stroke="url(#sp-grad)" />
          {geo.stations.map((y, i) => <circle key={i} cx="28" cy={y} r={lit >= i ? 5 : 3.5} className={`sp-dot ${lit >= i ? "is-lit" : ""}`} />)}
        </svg>
      )}
    </div>
  );
}

/** Adds `in-view` once the element scrolls into view (one-time, respects reduced motion via CSS). */
export function useInView<T extends HTMLElement>(threshold = 0.35) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [seen, threshold]);
  return [ref, seen] as const;
}
