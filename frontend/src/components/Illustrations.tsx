import { StoryArt, storyScene } from "./StoryArt";
import {
  Briefcase, Clock, GraduationCap, HeartPulse, Leaf, MapPin, Music, Shapes, Smartphone, Users, Wallet, type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

/** The clay study objects in public/objects, cut out of the user's own artwork. */
export type ClayName = "analysis" | "backpack" | "blocks" | "books" | "bored" | "bubble" | "bulb" | "cap" | "cards" | "clock" | "clubs" | "computer" | "globe" | "growth" | "headphones" | "lens" | "mug" | "notebook" | "panel" | "pencils" | "plane" | "rewind" | "rocket" | "scroll" | "target";

/** Decorative: the words beside it always say the same thing. */
export function Illo({ name, size = 160 }: { name: ClayName; size?: number }) {
  return <img className="illo" src={`/objects/${name}.webp?v=6`} width={size} height={size} alt="" decoding="async" />;
}

/* ---------------------------------------------------------------- generated cover art */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const TINTS = ["var(--accent-soft)", "var(--peach-soft)", "var(--coral-soft)", "var(--surface-2)"];
const INKS = ["var(--violet)", "var(--coral)", "var(--peach)", "var(--violet-deep)"];

/** Slugs with an illustrated cover in public/covers (generated from docs/cover-prompts.md). */
const PHOTO_COVERS = new Set([
  "the-new-cafe", "podcast-talking-about-your-day", "podcast-extend-part-1", "podcast-signposting-part-2",
  "podcast-balanced-opinions", "bbc-6-minute-english", "bbc-the-english-we-speak", "reader-city-gardens",
  "reader-why-we-remember-stories", "reader-power-of-pauses", "two-cities-one-summer", "lost-on-the-bus",
  "part-2-storytellers", "the-interview-i-almost-missed", "grandmothers-recipe-book", "the-lighthouse-notebook",
  "the-swimming-lesson", "the-quiet-carriage", "voa-learning-english", "band-7-push", "small-talk-daily",
  "tech-and-society", "persian-speakers",
]);

/** A club without its own picture gets its topic's (every topic group has one); general clubs get the group of friends. */
export const clubPhoto = (focus: string) => `/story-art/${focus === "general" ? "people" : focus}.webp?v=2`;

/** A unique, repeatable composition for any seed (a story slug, a club, a topic): sun + blended S-waves. */
export function Cover({ seed, height = 96, className = "", children, story, photo }: {
  seed: string; height?: number; className?: string; children?: ReactNode;
  /** library items: pass the title to get a hand-drawn scene that matches the story (falls back to waves) */
  story?: string;
  /** picture to use when this item has none of its own */
  photo?: string;
}) {
  const src = story !== undefined && PHOTO_COVERS.has(seed) ? `/covers/${seed}.webp?v=2` : photo;
  if (src) {
    return (
      <div className={`cover is-photo ${className}`} style={{ height }}>
        <img className="cover-fill" src={src} alt="" loading="lazy" decoding="async" />
        <img src={src} alt="" loading="lazy" decoding="async" />
        {children && <div className="cover-overlay">{children}</div>}
      </div>
    );
  }
  const scene = story !== undefined ? storyScene(seed, story) : null;
  if (scene) {
    return (
      <div className={`cover is-scene ${className}`} style={{ height }}>
        <StoryArt scene={scene} />
        {children && <div className="cover-overlay">{children}</div>}
      </div>
    );
  }
  const r = rng(hash(seed));
  const W = 300, H = 120;
  const tint = TINTS[Math.floor(r() * TINTS.length)];
  const start = Math.floor(r() * INKS.length);
  const sun = { x: 40 + r() * 220, y: 20 + r() * 30, r: 18 + r() * 22, c: INKS[(start + 2) % 4] };
  const waves = [0, 1, 2].map((i) => {
    const base = 62 + i * 18 + r() * 8, amp = 8 + r() * 14, ph = r() * W, len = 120 + r() * 80;
    let d = `M0 ${base}`;
    for (let x = 0; x <= W; x += 10) d += ` L${x} ${(base + amp * Math.sin(((x + ph) / len) * Math.PI * 2)).toFixed(1)}`;
    return { d: `${d} L${W} ${H} L0 ${H} Z`, line: d, c: INKS[(start + i) % 4] };
  });
  return (
    <div className={`cover ${className}`} style={{ height }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <rect width={W} height={H} fill={tint} />
        <circle cx={sun.x} cy={sun.y} r={sun.r} fill={sun.c} opacity=".85" />
        {waves.map((w, i) => (
          <g key={i}>
            <path d={w.d} fill={w.c} opacity={0.92 - i * 0.04} />
            <path d={w.line} fill="none" stroke="var(--surface)" strokeWidth="2.5" opacity=".9" />
          </g>
        ))}
      </svg>
      {children && <div className="cover-overlay">{children}</div>}
    </div>
  );
}

const CLUSTER_ICON: Record<string, LucideIcon> = {
  work_study: Briefcase, technology: Smartphone, places: MapPin, people: Users, education: GraduationCap,
  environment: Leaf, health: HeartPulse, money: Wallet, time: Clock, culture: Music, custom: Shapes,
};

/** Small badge for a topic cluster: generated art + an icon. */
export function ClusterBadge({ cluster, size = 44 }: { cluster: string; size?: number }) {
  const Icon = CLUSTER_ICON[cluster] ?? Shapes;
  return (
    <span className="cluster-badge" style={{ width: size, height: size }} aria-hidden="true">
      <Cover seed={`cluster-${cluster}`} height={size} />
      <Icon />
    </span>
  );
}
