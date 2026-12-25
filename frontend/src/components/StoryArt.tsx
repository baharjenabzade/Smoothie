import type { ReactNode } from "react";

/*
 * Hand-drawn cover scenes for the listening & reading library, one per story, in one shared language:
 * a soft tinted ground, flat coral / peach / violet shapes, and the logo's white "S-gap" curve somewhere in each
 * scene. Everything uses theme tokens, so the art follows light and dark mode. Canvas 300x120, drawn so the
 * subject survives cropping (preserveAspectRatio slice). Unknown items fall back to a keyword match, else null.
 */

const C = "var(--coral)", P = "var(--peach)", V = "var(--violet)", D = "var(--violet-deep)", S = "var(--surface)";
type Scene = { bg: string; art: ReactNode };

const gap = (d: string, w = 3) => <path d={d} fill="none" stroke={S} strokeWidth={w} strokeLinecap="round" />;
const ground = (y: number, c: string, o = 1) => <path d={`M0 ${y} C 80 ${y - 8}, 220 ${y + 8}, 300 ${y - 2} V120 H0Z`} fill={c} opacity={o} />;

const SCENES: Record<string, () => Scene> = {
  cafe: () => ({ bg: "var(--peach-soft)", art: <>
    <path d="M86 18 h128 a10 10 0 0 1 10 10 v8 H76 v-8 a10 10 0 0 1 10 -10z" fill={V} />
    {[0, 1, 2, 3, 4, 5, 6].map((i) => <path key={i} d={`M${78 + i * 21} 36 q10 12 21 0`} fill={i % 2 ? P : C} />)}
    {ground(98, D, 0.9)}
    <path d="M128 62 h40 v20 a20 20 0 0 1 -40 0z" fill={C} />
    <path d="M168 68 a8 8 0 0 1 0 14" fill="none" stroke={C} strokeWidth="5" />
    <ellipse cx="148" cy="96" rx="32" ry="5" fill={P} />
    {gap("M140 56 c-6 -6 6 -10 0 -16 M154 56 c-6 -6 6 -10 0 -16", 2.5)}
  </> }),
  bus: () => ({ bg: "var(--accent-soft)", art: <>
    {ground(96, P, 0.8)}
    <path d="M52 88 C 110 70, 180 104, 250 80" fill="none" stroke={D} strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" />
    <rect x="86" y="40" width="128" height="46" rx="14" fill={C} />
    {[0, 1, 2, 3].map((i) => <rect key={i} x={98 + i * 26} y="50" width="20" height="16" rx="4" fill={S} opacity=".9" />)}
    <rect x="200" y="50" width="8" height="26" rx="3" fill={P} />
    <circle cx="112" cy="88" r="9" fill={D} /><circle cx="188" cy="88" r="9" fill={D} />
    <path d="M250 62 a10 10 0 1 1 0.1 0 M250 82 l-7 -12 h14z" fill={V} />
    {gap("M90 76 C 120 70, 160 82, 210 74")}
  </> }),
  swim: () => ({ bg: "var(--accent-soft)", art: <>
    <path d="M0 52 C 60 44, 120 60, 180 50 S 270 44, 300 50 V120 H0Z" fill={V} opacity=".85" />
    <path d="M0 74 C 70 66, 130 82, 200 72 S 270 66, 300 72 V120 H0Z" fill={D} />
    <circle cx="140" cy="54" r="9" fill={P} />
    <path d="M150 52 c 16 -18 34 -10 40 4" fill="none" stroke={P} strokeWidth="6" strokeLinecap="round" />
    {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => <circle key={i} cx={20 + i * 33} cy="96" r="4" fill={i % 2 ? C : P} />)}
    {gap("M60 62 c 20 -8 40 8 60 0 M180 64 c 20 -8 40 8 60 0", 2.5)}
  </> }),
  interview: () => ({ bg: "var(--coral-soft)", art: <>
    {ground(100, V, 0.35)}
    <rect x="168" y="22" width="70" height="80" rx="6" fill={D} />
    <rect x="186" y="44" width="34" height="58" rx="4" fill={P} /><circle cx="214" cy="74" r="2.5" fill={D} />
    <circle cx="110" cy="58" r="34" fill={S} stroke={C} strokeWidth="6" />
    <path d="M110 58 V36 M110 58 L126 66" stroke={D} strokeWidth="4" strokeLinecap="round" />
    <circle cx="110" cy="58" r="3.5" fill={C} />
    {gap("M40 104 C 80 96, 120 110, 166 100")}
  </> }),
  recipe: () => ({ bg: "var(--peach-soft)", art: <>
    <path d="M150 34 C 120 24, 84 26, 60 34 V98 C 84 90, 120 90, 150 100z" fill={S} stroke={P} strokeWidth="3" />
    <path d="M150 34 C 180 24, 216 26, 240 34 V98 C 216 90, 180 90, 150 100z" fill={S} stroke={P} strokeWidth="3" />
    {[0, 1, 2].map((i) => <rect key={i} x="76" y={48 + i * 13} width={52 - i * 8} height="5" rx="2.5" fill={C} opacity={0.8 - i * 0.15} />)}
    <path d="M196 70 a18 18 0 0 1 -36 0z" fill={V} /><rect x="174" y="62" width="8" height="10" rx="2" fill={V} />
    <path d="M172 56 c-4 -6 4 -10 0 -16 M184 56 c-4 -6 4 -10 0 -16" fill="none" stroke={C} strokeWidth="2.5" strokeLinecap="round" />
    {gap("M150 36 C 140 56, 160 76, 150 98", 2.5)}
  </> }),
  train: () => ({ bg: "var(--accent-soft)", art: <>
    <circle cx="232" cy="30" r="14" fill={P} /><circle cx="238" cy="26" r="12" fill="var(--accent-soft)" />
    <rect x="30" y="44" width="240" height="44" rx="12" fill={V} />
    {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={46 + i * 36} y="54" width="26" height="16" rx="5" fill={i === 3 ? P : S} opacity={i === 3 ? 1 : 0.85} />)}
    <rect x="0" y="94" width="300" height="4" fill={D} />
    {Array.from({ length: 16 }, (_, i) => <rect key={i} x={6 + i * 19} y="98" width="9" height="6" fill={D} opacity=".6" />)}
    {gap("M30 80 C 100 74, 200 86, 270 78")}
  </> }),
  cities: () => ({ bg: "var(--peach-soft)", art: <>
    <circle cx="150" cy="46" r="18" fill={P} />
    <path d="M60 50 C 100 14, 200 14, 240 50" fill="none" stroke={V} strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" />
    <path d="M232 44 l12 6 -12 6 3 -6z" fill={V} />
    {[[20, 60], [40, 44], [62, 56], [84, 38], [104, 62]].map(([x, y], i) => <rect key={i} x={x} y={y} width="18" height={104 - y} fill={i % 2 ? C : D} />)}
    {[[180, 58], [200, 40], [222, 54], [242, 34], [264, 60]].map(([x, y], i) => <rect key={i} x={x} y={y} width="18" height={104 - y} fill={i % 2 ? V : C} />)}
    {ground(104, D)}
    {gap("M130 100 C 140 90, 160 110, 170 100")}
  </> }),
  lighthouse: () => ({ bg: "var(--accent-soft)", art: <>
    <path d="M150 34 L 300 4 V 64z" fill={P} opacity=".45" />
    <path d="M136 98 L142 38 H158 L164 98z" fill={S} />
    {[0, 1, 2].map((i) => <rect key={i} x={140 + i * 0.6} y={50 + i * 16} width={20 - i * 1.2} height="6" fill={C} />)}
    <rect x="140" y="26" width="20" height="12" rx="3" fill={P} /><path d="M138 26 h24 l-12 -10z" fill={D} />
    {ground(96, D)}
    <path d="M0 106 C 50 100, 100 112, 150 106 S 250 100, 300 106 V120 H0Z" fill={V} />
    {gap("M20 100 c 20 -6 40 6 60 0 M210 100 c 20 -6 40 6 60 0", 2.5)}
  </> }),
  day: () => ({ bg: "var(--peach-soft)", art: <>
    <path d="M40 96 C 80 20, 220 20, 260 96" fill="none" stroke={V} strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" />
    <circle cx="58" cy="70" r="12" fill={P} /><circle cx="242" cy="70" r="12" fill={D} /><circle cx="248" cy="65" r="10" fill="var(--peach-soft)" />
    <rect x="136" y="34" width="28" height="44" rx="14" fill={C} />
    {[0, 1, 2].map((i) => <rect key={i} x="142" y={44 + i * 8} width="16" height="3" rx="1.5" fill={S} opacity=".7" />)}
    <path d="M126 64 a24 24 0 0 0 48 0" fill="none" stroke={D} strokeWidth="4" strokeLinecap="round" />
    <path d="M150 88 V100 M136 102 h28" stroke={D} strokeWidth="4" strokeLinecap="round" />
  </> }),
  extend: () => ({ bg: "var(--accent-soft)", art: <>
    <path d="M60 60 h30 a8 8 0 0 1 8 8 v8 a8 8 0 0 1 -8 8 h-18 l-8 8 v-8 h-4 a8 8 0 0 1 -8 -8 v-8 a8 8 0 0 1 8 -8z" fill={P} />
    <path d="M114 46 h50 a10 10 0 0 1 10 10 v14 a10 10 0 0 1 -10 10 h-30 l-10 10 v-10 h-10 a10 10 0 0 1 -10 -10 v-14 a10 10 0 0 1 10 -10z" fill={C} />
    <path d="M192 28 h70 a12 12 0 0 1 12 12 v22 a12 12 0 0 1 -12 12 h-40 l-12 12 v-12 h-18 a12 12 0 0 1 -12 -12 v-22 a12 12 0 0 1 12 -12z" fill={V} />
    {gap("M196 44 h52 M196 54 h40 M196 64 h48", 2.5)}
  </> }),
  signpost: () => ({ bg: "var(--peach-soft)", art: <>
    {ground(100, V, 0.4)}
    <rect x="146" y="22" width="8" height="82" rx="3" fill={D} />
    <path d="M154 30 h62 l12 10 -12 10 h-62z" fill={C} />
    <path d="M146 56 h-62 l-12 10 12 10 h62z" fill={V} />
    <path d="M154 80 h44 l10 8 -10 8 h-44z" fill={P} />
    {gap("M160 40 h44 M140 66 h-44", 2.5)}
  </> }),
  balance: () => ({ bg: "var(--accent-soft)", art: <>
    <rect x="146" y="30" width="8" height="70" rx="4" fill={D} /><path d="M120 104 h60 a8 8 0 0 0 -8 -8 h-44 a8 8 0 0 0 -8 8z" fill={D} />
    <rect x="66" y="32" width="168" height="6" rx="3" fill={P} /><circle cx="150" cy="35" r="7" fill={S} stroke={D} strokeWidth="3" />
    <path d="M82 38 l-16 30 M82 38 l16 30 M218 38 l-16 30 M218 38 l16 30" stroke={V} strokeWidth="1.6" />
    <path d="M58 68 h48 a24 12 0 0 1 -48 0z" fill={C} /><path d="M194 68 h48 a24 12 0 0 1 -48 0z" fill={V} />
    {gap("M66 35 C 100 30, 200 40, 234 35", 2)}
  </> }),
  garden: () => ({ bg: "var(--peach-soft)", art: <>
    {[[30, 50], [70, 34], [110, 56], [190, 40], [232, 58], [262, 44]].map(([x, y], i) => <rect key={i} x={x} y={y} width="34" height={110 - y} fill={i % 2 ? V : D} opacity=".9" />)}
    <rect x="140" y="62" width="44" height="48" fill={C} />
    {[[146, 54], [160, 46], [174, 54], [76, 28], [238, 52]].map(([x, y], i) => (
      <path key={i} d={`M${x} ${y + 10} c -8 -4 -8 -14 0 -18 c 8 4 8 14 0 18z`} fill={i % 2 ? P : "var(--success)"} opacity=".9" />
    ))}
    {gap("M0 108 C 80 100, 200 114, 300 104")}
  </> }),
  memory: () => ({ bg: "var(--accent-soft)", art: <>
    <path d="M120 100 V84 c-18 -6 -26 -22 -22 -40 c 6 -26 40 -36 62 -22 c 18 12 20 34 10 48 v8 h-12 v22z" fill={V} />
    <path d="M140 56 m-14 0 a14 14 0 1 0 28 0 a9 9 0 1 0 -18 0 a5 5 0 1 0 10 0" fill="none" stroke={P} strokeWidth="3" strokeLinecap="round" />
    {[[200, 30, C], [222, 52, P], [196, 72, V]].map(([x, y, c], i) => <path key={i} d={`M${x} ${Number(y) - 8} l3 6 6 2 -6 2 -3 6 -3 -6 -6 -2 6 -2z`} fill={String(c)} />)}
    {gap("M60 104 C 120 96, 200 110, 260 100")}
  </> }),
  pause: () => ({ bg: "var(--peach-soft)", art: <>
    {Array.from({ length: 22 }, (_, i) => {
      if (i >= 9 && i <= 12) return null;
      const h = 10 + ((i * 37) % 50);
      return <rect key={i} x={30 + i * 11} y={62 - h / 2} width="6" height={h} rx="3" fill={[C, P, V][i % 3]} />;
    })}
    <rect x="132" y="44" width="8" height="36" rx="3" fill={D} /><rect x="148" y="44" width="8" height="36" rx="3" fill={D} />
    {gap("M20 100 C 90 92, 210 108, 280 98")}
  </> }),
  sixmin: () => ({ bg: "var(--accent-soft)", art: <>
    {Array.from({ length: 6 }, (_, i) => {
      const a0 = (i * 60 - 90) * Math.PI / 180, a1 = ((i + 1) * 60 - 92) * Math.PI / 180;
      return <path key={i} d={`M150 60 L${150 + 40 * Math.cos(a0)} ${60 + 40 * Math.sin(a0)} A40 40 0 0 1 ${150 + 40 * Math.cos(a1)} ${60 + 40 * Math.sin(a1)}z`} fill={[C, P, V][i % 3]} opacity={0.6 + i * 0.07} />;
    })}
    <circle cx="150" cy="60" r="18" fill={S} /><path d="M150 60 V48" stroke={D} strokeWidth="3" strokeLinecap="round" />
    {gap("M150 20 C 136 40, 164 80, 150 100", 3)}
  </> }),
  chat: () => ({ bg: "var(--coral-soft)", art: <>
    <path d="M70 30 h80 a14 14 0 0 1 14 14 v20 a14 14 0 0 1 -14 14 h-40 l-14 14 v-14 h-26 a14 14 0 0 1 -14 -14 v-20 a14 14 0 0 1 14 -14z" fill={C} />
    <path d="M230 44 h-70 a14 14 0 0 0 -14 14 v20 a14 14 0 0 0 14 14 h34 l14 14 v-14 h22 a14 14 0 0 0 14 -14 v-20 a14 14 0 0 0 -14 -14z" fill={V} />
    {gap("M150 32 C 136 52, 168 72, 152 94", 4)}
    {[0, 1, 2].map((i) => <circle key={i} cx={176 + i * 14} cy="68" r="3.5" fill={S} />)}
  </> }),
  globe: () => ({ bg: "var(--accent-soft)", art: <>
    <circle cx="150" cy="56" r="38" fill={V} />
    <path d="M112 56 h76 M150 18 v76" stroke={S} strokeWidth="1.5" opacity=".6" />
    <ellipse cx="150" cy="56" rx="16" ry="38" fill="none" stroke={S} strokeWidth="1.5" opacity=".6" />
    <path d="M126 40 c 10 -6 22 4 18 14 c -4 10 -18 6 -20 -2z M160 64 c 10 -2 18 8 12 16 c -8 6 -16 -2 -12 -16z" fill={P} />
    {ground(104, C, 0.85)}
    {gap("M120 34 C 140 50, 160 62, 182 80", 2.5)}
  </> }),
  // ---- clubs ----
  storytellers: () => ({ bg: "var(--peach-soft)", art: <>
    <g transform="rotate(-6 110 64)">
      <rect x="64" y="26" width="92" height="74" rx="10" fill={S} stroke={P} strokeWidth="3" />
      <rect x="64" y="26" width="92" height="8" rx="4" fill={C} />
      {[0, 1, 2, 3].map((i) => <g key={i}><circle cx="78" cy={48 + i * 13} r="3" fill={P} /><rect x="86" y={45 + i * 13} width={[52, 40, 58, 44][i]} height="5" rx="2.5" fill="var(--line-strong)" /></g>)}
    </g>
    <path d="M178 40 h62 a12 12 0 0 1 12 12 v18 a12 12 0 0 1 -12 12 h-32 l-12 12 v-12 h-18 a12 12 0 0 1 -12 -12 v-18 a12 12 0 0 1 12 -12z" fill={V} />
    {[0, 1, 2].map((i) => <circle key={i} cx={196 + i * 14} cy="61" r="3.5" fill={S} />)}
    {gap("M160 104 C 190 96, 230 110, 270 100")}
  </> }),
  band7: () => ({ bg: "var(--accent-soft)", art: <>
    {[5, 5.5, 6, 6.5, 7].map((b, i) => <rect key={b} x={72 + i * 34} y={104 - (b - 4) * 18} width="24" height={(b - 4) * 18} rx="6" fill={i === 4 ? C : i % 2 ? V : P} opacity={i === 4 ? 1 : 0.85} />)}
    <rect x="216" y="18" width="3" height="32" fill={D} /><path d="M219 18 h26 l-6 7 6 7 h-26z" fill={C} />
    <text x="232" y="30" textAnchor="middle" fontFamily="Young Serif, Georgia, serif" fontSize="9" fill={S}>7</text>
    {gap("M60 98 C 110 92, 170 70, 230 58", 3)}
  </> }),
  smalltalk: () => ({ bg: "var(--coral-soft)", art: <>
    {ground(98, D, 0.85)}
    <path d="M96 66 h34 v14 a17 17 0 0 1 -34 0z" fill={C} /><path d="M130 70 a6 6 0 0 1 0 12" fill="none" stroke={C} strokeWidth="4" />
    <path d="M172 66 h34 v14 a17 17 0 0 1 -34 0z" fill={V} /><path d="M206 70 a6 6 0 0 1 0 12" fill="none" stroke={V} strokeWidth="4" />
    <path d="M86 24 h44 a9 9 0 0 1 9 9 v10 a9 9 0 0 1 -9 9 h-26 l-8 8 v-8 h-10 a9 9 0 0 1 -9 -9 v-10 a9 9 0 0 1 9 -9z" fill={P} />
    <path d="M216 30 h-38 a9 9 0 0 0 -9 9 v8 a9 9 0 0 0 9 9 h22 l8 7 v-7 h8 a9 9 0 0 0 9 -9 v-8 a9 9 0 0 0 -9 -9z" fill={S} stroke={V} strokeWidth="2" />
    {gap("M108 62 c -4 -5 4 -8 0 -13 M186 62 c -4 -5 4 -8 0 -13", 2)}
  </> }),
  tech: () => ({ bg: "var(--accent-soft)", art: <>
    {[[60, 40], [96, 84], [210, 34], [246, 78], [150, 22]].map(([x, y], i) => <line key={i} x1="150" y1="64" x2={x} y2={y} stroke={V} strokeWidth="1.6" strokeDasharray="2 5" />)}
    {[[60, 40, C], [96, 84, P], [210, 34, P], [246, 78, C], [150, 22, V]].map(([x, y, c], i) => <circle key={i} cx={Number(x)} cy={Number(y)} r="9" fill={String(c)} />)}
    <rect x="132" y="38" width="36" height="62" rx="8" fill={D} /><rect x="137" y="46" width="26" height="40" rx="3" fill={V} />
    {gap("M140 52 c 6 6 14 -6 20 0 M140 62 c 6 6 14 -6 20 0 M140 72 c 6 6 14 -6 20 0", 2)}
  </> }),
  persian: () => ({ bg: "var(--peach-soft)", art: <>
    <path d="M70 34 h66 a14 14 0 0 1 14 14 v20 a14 14 0 0 1 -14 14 h-30 l-14 14 v-14 h-22 a14 14 0 0 1 -14 -14 v-20 a14 14 0 0 1 14 -14z" fill={C} />
    <text x="103" y="68" textAnchor="middle" fontFamily="'Baloo Bhaijaan 2 Variable', Tahoma, sans-serif" fontSize="24" fontWeight="700" fill={S}>سلام</text>
    <path d="M230 44 h-66 a14 14 0 0 0 -14 14 v20 a14 14 0 0 0 14 14 h30 l14 14 v-14 h22 a14 14 0 0 0 14 -14 v-20 a14 14 0 0 0 -14 -14z" fill={V} />
    <text x="197" y="77" textAnchor="middle" fontFamily="Young Serif, Georgia, serif" fontSize="18" fill={S}>Hello</text>
    {gap("M150 30 C 136 50, 166 70, 150 104", 4)}
  </> }),
};

const BY_SLUG: Record<string, string> = {
  "part-2-storytellers": "storytellers", "band-7-push": "band7", "small-talk-daily": "smalltalk",
  "tech-and-society": "tech", "persian-speakers": "persian",
  "the-new-cafe": "cafe", "lost-on-the-bus": "bus", "the-swimming-lesson": "swim", "the-interview-i-almost-missed": "interview",
  "grandmothers-recipe-book": "recipe", "the-quiet-carriage": "train", "two-cities-one-summer": "cities",
  "the-lighthouse-notebook": "lighthouse", "podcast-talking-about-your-day": "day", "podcast-extend-part-1": "extend",
  "podcast-signposting-part-2": "signpost", "podcast-balanced-opinions": "balance", "reader-city-gardens": "garden",
  "reader-why-we-remember-stories": "memory", "reader-power-of-pauses": "pause", "bbc-6-minute-english": "sixmin",
  "bbc-the-english-we-speak": "chat", "voa-learning-english": "globe",
};

// items added later (studio imports): pick a scene from words in the slug or title
const KEYWORDS: [RegExp, string][] = [
  [/band|score|push|goal/, "band7"], [/part 2|cue|storytell/, "storytellers"], [/small talk|part 1|everyday/, "smalltalk"],
  [/tech|digital|\bai\b|internet|social media/, "tech"], [/persian|farsi|iran/, "persian"],
  [/caf|coffee|restaurant|food|cook|recipe/, "cafe"], [/bus|travel|trip|journey|transport/, "bus"], [/swim|sea|water|beach/, "swim"],
  [/interview|job|work|office|career/, "interview"], [/train|rail|commute/, "train"], [/city|cities|town/, "cities"],
  [/light|coast|island/, "lighthouse"], [/garden|nature|plant|park|environment/, "garden"], [/memor|remember|brain|story|stories/, "memory"],
  [/opinion|debate|argument|balance/, "balance"], [/pause|fluen|hesitat/, "pause"], [/minute|time|clock/, "sixmin"],
  [/talk|speak|chat|conversation|podcast/, "chat"], [/world|global|news|learn/, "globe"], [/day|routine|daily/, "day"],
];

export function storyScene(slug: string, title = ""): Scene | null {
  const key = BY_SLUG[slug] ?? KEYWORDS.find(([re]) => re.test(`${slug} ${title}`.toLowerCase()))?.[1];
  return key ? SCENES[key]() : null;
}

export function StoryArt({ scene }: { scene: Scene }) {
  return (
    <svg viewBox="0 0 300 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <rect width="300" height="120" fill={scene.bg} />
      {scene.art}
    </svg>
  );
}
