import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export interface ExpandingCardItem {
  id: string;
  title: string;
  kicker: string;       // e.g. "Part 1 · 4–5 minutes"
  description: string;
  art: ReactNode;       // generated scene
  icon: ReactNode;
  numeral: string;
  action?: ReactNode;
  tone: "violet" | "coral" | "peach";
}

/**
 * Expanding cards (adapted from a shadcn/Tailwind component to Smoothie's plain-CSS tokens).
 * Desktop: columns expand horizontally. Mobile: rows expand vertically.
 * Click, tap, keyboard focus or hover (fine pointers only) activates a card; arrow keys move between cards.
 * The track change animates with CSS grid transitions; motion is removed for reduced-motion users.
 */
export function ExpandingCards({ items, defaultIndex = 0, label }: { items: ExpandingCardItem[]; defaultIndex?: number; label: string }) {
  const [active, setActive] = useState(defaultIndex);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const tracks = items.map((_, i) => (i === active ? "5fr" : "1fr")).join(" ");

  function onKey(e: KeyboardEvent, i: number) {
    const rtl = document.documentElement.dir === "rtl";
    const next = { ArrowRight: rtl ? -1 : 1, ArrowDown: 1, ArrowLeft: rtl ? 1 : -1, ArrowUp: -1 }[e.key];
    if (next === undefined && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const n = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (i + next! + items.length) % items.length;
    setActive(n);
    refs.current[n]?.focus();
  }

  return (
    <ul className="xcards" aria-label={label} style={{ ["--x-tracks" as string]: tracks }}>
      {items.map((it, i) => {
        const on = i === active;
        return (
          <li key={it.id} className={`xcard tone-${it.tone}`} data-active={on}
            onMouseEnter={(e) => { if (window.matchMedia("(hover: hover) and (pointer: fine)").matches && e.buttons === 0) setActive(i); }}>
            <div className="xcard-aurora" aria-hidden="true" />
            <div className="xcard-art">{it.art}</div>
            <button ref={(el) => { refs.current[i] = el; }} type="button" className="xcard-hit" aria-expanded={on}
              aria-controls={`xcard-${it.id}`} onClick={() => setActive(i)} onFocus={() => setActive(i)} onKeyDown={(e) => onKey(e, i)}>
              <span className="sr-only">{it.kicker}: {it.title}</span>
            </button>
            <span className="xcard-spine" aria-hidden="true"><b>{it.numeral}</b><span>{it.title}</span></span>
            <div className="xcard-body" id={`xcard-${it.id}`} inert={!on}>
              <span className="xcard-icon" aria-hidden="true">{it.icon}</span>
              <span className="xcard-kicker">{it.kicker}</span>
              <h3>{it.title}</h3>
              <p>{it.description}</p>
              {it.action && <div className="xcard-action">{it.action}</div>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
