import { Plus } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export interface ExpandingCardItem {
  id: string;           // also picks the card colour (.xcard-<id>)
  title: string;
  kicker: string;       // e.g. "2 tasks · 60 minutes"
  description: string;
  image: string;
  action?: ReactNode;
}

/** Lets "3 passages · 40 questions" wrap only after a dot, never inside a fact or a range like 11–14. */
const keepFacts = (s: string) => s.replace(/(?<!·) /g, "\u00a0").replace(/–/g, "–\u2060");

/**
 * Expanding cards (adapted from a shadcn/Tailwind component to Smoothie's plain-CSS tokens).
 * Desktop: columns expand horizontally. Mobile: rows expand vertically.
 * Title and exam facts stay in place on every card; opening one adds its text and button.
 * Click, tap, keyboard focus or hover (fine pointers only) activates a card; arrow keys move between cards.
 * The track change animates with CSS grid transitions; motion is removed for reduced-motion users.
 */
export function ExpandingCards({ items, defaultIndex = 0, label }: { items: ExpandingCardItem[]; defaultIndex?: number; label: string }) {
  const [active, setActive] = useState(defaultIndex);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const tracks = items.map((_, i) => (i === active ? "var(--x-open)" : "var(--x-shut)")).join(" ");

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
          <li key={it.id} className={`xcard xcard-${it.id}`} data-active={on}
            onMouseEnter={(e) => { if (window.matchMedia("(hover: hover) and (pointer: fine)").matches && e.buttons === 0) setActive(i); }}>
            <div className="xcard-art"><img src={it.image} width={912} height={640} alt="" loading="lazy" decoding="async" /></div>
            <button ref={(el) => { refs.current[i] = el; }} type="button" className="xcard-hit" aria-expanded={on} aria-labelledby={`xcard-${it.id}-head`}
              aria-controls={`xcard-${it.id}`} onClick={() => setActive(i)} onFocus={() => setActive(i)} onKeyDown={(e) => onKey(e, i)} />
            <div className="xcard-head" id={`xcard-${it.id}-head`}>
              <h3>{it.title}</h3>
              <span className="xcard-kicker">{keepFacts(it.kicker)}</span>
            </div>
            <span className="xcard-plus" aria-hidden="true"><Plus /></span>
            <div className="xcard-body" id={`xcard-${it.id}`} inert={!on}>
              <p>{it.description}</p>
              {it.action && <div className="xcard-action">{it.action}</div>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
