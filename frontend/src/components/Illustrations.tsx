import { StoryArt, storyScene } from "./StoryArt";
import {
  Briefcase, Clock, GraduationCap, HeartPulse, Leaf, MapPin, Music, Shapes, Smartphone, Users, Wallet, type LucideIcon,
} from "lucide-react";
import { useId, type ReactNode } from "react";

/*
 * Smoothie's illustration language, drawn from the logo: flat coral / peach / violet gradient forms,
 * split by the white "S" gap. Everything is SVG, themed with CSS variables, and weighs nothing to download.
 */

type Name = "speaking" | "listening" | "dictionary" | "library" | "community" | "progress" | "missions" | "practice";

function Defs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-c`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--coral)" /><stop offset="1" stopColor="var(--peach)" /></linearGradient>
      <linearGradient id={`${id}-v`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--violet)" /><stop offset="1" stopColor="var(--violet-deep)" /></linearGradient>
      <linearGradient id={`${id}-b`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="var(--coral)" /><stop offset=".5" stopColor="var(--peach)" /><stop offset="1" stopColor="var(--violet)" /></linearGradient>
    </defs>
  );
}

const CUT = "var(--illo-cut, var(--surface))";

function scene(name: Name, id: string): ReactNode {
  const c = `url(#${id}-c)`, v = `url(#${id}-v)`, b = `url(#${id}-b)`;
  const ground = <ellipse cx="100" cy="138" rx="68" ry="6" fill="var(--surface-3)" />;
  switch (name) {
    case "speaking":
      return (
        <>
          {ground}
          <path d="M60 30h48a22 22 0 0 1 22 22v22a22 22 0 0 1-22 22H74l-18 16V96h-2a16 16 0 0 1-16-16V52a22 22 0 0 1 22-22z" fill={v} />
          {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={58 + i * 11} y={63 - [8, 16, 22, 14, 6][i] / 2} width="6" height={[8, 16, 22, 14, 6][i]} rx="3" fill="#fff" opacity=".92" />)}
          <path d="M120 60h32a18 18 0 0 1 18 18v12a18 18 0 0 1-18 18h-4v14l-14-14h-14a18 18 0 0 1-18-18V78a18 18 0 0 1 18-18z" fill={c} stroke={CUT} strokeWidth="5" />
          {[0, 1, 2].map((i) => <circle key={i} cx={126 + i * 11} cy="84" r="3.2" fill="#fff" />)}
        </>
      );
    case "listening":
      return (
        <>
          {ground}
          <path d="M50 96a50 50 0 0 1 100 0" fill="none" stroke={b} strokeWidth="11" strokeLinecap="round" />
          <rect x="36" y="86" width="28" height="42" rx="12" fill={v} />
          <rect x="136" y="86" width="28" height="42" rx="12" fill={v} />
          <rect x="56" y="94" width="10" height="26" rx="5" fill="var(--peach)" />
          <rect x="134" y="94" width="10" height="26" rx="5" fill="var(--peach)" />
          <path d="M78 108c6-12 12-12 18 0s12 12 18 0 12-12 12-12" fill="none" stroke="var(--coral)" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M84 122c5-7 10-7 15 0s10 7 15 0" fill="none" stroke="var(--peach)" strokeWidth="3.5" strokeLinecap="round" />
        </>
      );
    case "dictionary":
      // a thick dictionary with thumb-index tabs, and a word card ("Aa") split off by the S gap
      return (
        <>
          {ground}
          <rect x="44" y="24" width="84" height="104" rx="12" fill={v} />
          <rect x="44" y="24" width="16" height="104" rx="8" fill="#fff" opacity=".14" />
          <rect x="120" y="32" width="16" height="88" rx="4" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.5" />
          {[0, 1, 2].map((i) => <rect key={i} x="131" y={38 + i * 14} width="10" height="10" rx="3" fill={["var(--coral)", "var(--peach)", "var(--violet)"][i]} />)}
          <rect x="70" y="44" width="40" height="8" rx="4" fill="#fff" opacity=".92" />
          <rect x="70" y="58" width="26" height="6" rx="3" fill="#fff" opacity=".5" />
          <rect x="92" y="76" width="74" height="50" rx="14" fill={c} stroke={CUT} strokeWidth="5" />
          <text x="129" y="110" textAnchor="middle" fontFamily="Young Serif, Georgia, serif" fontSize="26" fill="#fff">Aa</text>
          <path d="M160 40l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="var(--peach)" />
          <circle cx="174" cy="66" r="3" fill="var(--violet)" opacity=".6" />
        </>
      );
    case "library":
      return (
        <>
          <rect x="24" y="122" width="152" height="5" rx="2.5" fill="var(--line-strong)" />
          <rect x="36" y="50" width="18" height="72" rx="3" fill={v} />
          <rect x="56" y="40" width="16" height="82" rx="3" fill={c} />
          <rect x="74" y="58" width="20" height="64" rx="3" fill="var(--peach)" />
          <rect x="102" y="50" width="16" height="72" rx="3" fill="var(--violet-deep)" transform="rotate(12 110 122)" />
          {[0, 1, 2].map((i) => <rect key={i} x={[39, 59, 78][i]} y={[60, 52, 70][i]} width={[12, 10, 12][i]} height="3" rx="1.5" fill="#fff" opacity=".7" />)}
          <g transform="translate(130 40) scale(1.05)">
            <path d="M8 15C8 7.5 13 5.5 20 5.5S32 7.5 32 15l-2.8 38.5c-.2 3.1-1.8 4.5-4.6 4.5h-9.2c-2.8 0-4.4-1.4-4.6-4.5z" fill={b} />
            <path d="M21.5 5.5C13 15 29 25 20 35.5 12.5 44.5 26 50 19.5 58.5" fill="none" stroke={CUT} strokeWidth="2.6" strokeLinecap="round" />
            <path d="M21.5 6L24 .8 33-.5" fill="none" stroke="var(--coral)" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        </>
      );
    case "community":
      return (
        <>
          {ground}
          <circle cx="62" cy="64" r="15" fill={c} />
          <path d="M38 124a24 26 0 0 1 48 0z" fill={c} />
          <circle cx="138" cy="64" r="15" fill={v} />
          <path d="M114 124a24 26 0 0 1 48 0z" fill={v} />
          <path d="M80 92c10-16 30 16 40 0" fill="none" stroke={b} strokeWidth="4" strokeLinecap="round" strokeDasharray="1 8" />
          <path d="M86 22h28a10 10 0 0 1 10 10v8a10 10 0 0 1-10 10h-8l-6 8-6-8h-8a10 10 0 0 1-10-10v-8a10 10 0 0 1 10-10z" fill="var(--peach)" />
          {[0, 1, 2].map((i) => <circle key={i} cx={92 + i * 8} cy="36" r="2.4" fill="#fff" />)}
        </>
      );
    case "progress":
      return (
        <>
          {[0, 1, 2, 3].map((i) => <rect key={i} x={36 + i * 34} y={120 - (i + 1) * 18} width="20" height={(i + 1) * 18} rx="4" fill="var(--surface-3)" />)}
          <path d="M28 116c40 0 40-44 72-44s34-40 72-44" fill="none" stroke={b} strokeWidth="6" strokeLinecap="round" />
          <circle cx="28" cy="116" r="6" fill="var(--coral)" stroke={CUT} strokeWidth="3" />
          <circle cx="100" cy="72" r="6" fill="var(--peach)" stroke={CUT} strokeWidth="3" />
          <path d="M172 28V6" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
          <path d="M172 7l20 7-20 7z" fill={c} />
          <circle cx="172" cy="28" r="6" fill="var(--violet)" stroke={CUT} strokeWidth="3" />
        </>
      );
    case "missions":
      return (
        <>
          <path d="M14 134Q100 50 186 134z" fill="var(--surface-3)" />
          <path d="M40 132c30-6 20-24 48-30s22-18 12-26" fill="none" stroke="var(--violet)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="2 8" />
          <path d="M100 76V34" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
          <path d="M100 35l30 10-30 10z" fill={c} />
          <g transform="translate(128 96) rotate(-10)">
            <path d="M0 6a6 6 0 0 1 6-6h44a6 6 0 0 1 6 6v6a6 6 0 0 0 0 12v6a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6v-6a6 6 0 0 0 0-12z" fill={v} />
            <text x="28" y="24" textAnchor="middle" fontFamily="Onest Variable, sans-serif" fontWeight="700" fontSize="14" fill="#fff">%</text>
          </g>
        </>
      );
    case "practice":
      return (
        <>
          {ground}
          <rect x="82" y="22" width="36" height="62" rx="18" fill={v} />
          {[0, 1, 2, 3].map((i) => <rect key={i} x="90" y={34 + i * 10} width="20" height="3" rx="1.5" fill="#fff" opacity=".6" />)}
          <path d="M70 62a30 30 0 0 0 60 0" fill="none" stroke="var(--violet-deep)" strokeWidth="5" strokeLinecap="round" />
          <path d="M100 92v18" stroke="var(--violet-deep)" strokeWidth="5" strokeLinecap="round" />
          <rect x="80" y="110" width="40" height="7" rx="3.5" fill="var(--violet-deep)" />
          <path d="M100 117c0 12 30 6 38 16s22 2 30-6" fill="none" stroke={c} strokeWidth="4" strokeLinecap="round" />
        </>
      );
  }
}

export function Illo({ name, size = 160, className = "", title }: { name: Name; size?: number; className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={`illo ${className}`} width={size} height={size * 0.75} viewBox="0 0 200 150" role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true} aria-label={title} focusable="false">
      <Defs id={id} />
      {scene(name, id)}
    </svg>
  );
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

/** A unique, repeatable composition for any seed (a story slug, a club, a topic): sun + blended S-waves. */
export function Cover({ seed, height = 96, className = "", children, story }: {
  seed: string; height?: number; className?: string; children?: ReactNode;
  /** library items: pass the title to get a hand-drawn scene that matches the story (falls back to waves) */
  story?: string;
}) {
  if (story !== undefined && PHOTO_COVERS.has(seed)) {
    return (
      <div className={`cover is-photo ${className}`} style={{ height }}>
        <img className="cover-fill" src={`/covers/${seed}.webp`} alt="" loading="lazy" decoding="async" />
        <img src={`/covers/${seed}.webp`} alt="" loading="lazy" decoding="async" />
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
