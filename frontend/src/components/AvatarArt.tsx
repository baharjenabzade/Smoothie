/*
 * Twelve original drawn avatars a learner can pick on the Account page (stored as "a0".."a11").
 * Flat chibi heads in the brand palette, matching the story covers: round face, bangs, rosy cheeks, a sweater collar.
 * Drawn as inline SVG so they stay sharp at any size and need no uploads.
 */

type Look = { bg: string; top: string; skin: string; hair: string; style: "bob" | "long" | "short" | "bun" | "curls" | "beanie"; glasses?: boolean };

const SKIN = ["#f7d3bd", "#eab896", "#c98d68", "#9a6445"];
const HAIR = ["#1f1a2e", "#3a2740", "#5a3626", "#8a5a33"];

export const AVATARS: Record<string, Look> = {
  a0: { bg: "var(--violet)", top: "var(--coral)", skin: SKIN[0], hair: HAIR[0], style: "bob" },
  a1: { bg: "var(--coral)", top: "var(--violet-deep)", skin: SKIN[2], hair: HAIR[0], style: "curls" },
  a2: { bg: "var(--peach)", top: "var(--violet)", skin: SKIN[1], hair: HAIR[2], style: "short", glasses: true },
  a3: { bg: "var(--violet-deep)", top: "var(--peach)", skin: SKIN[3], hair: HAIR[0], style: "long" },
  a4: { bg: "var(--coral)", top: "var(--violet)", skin: SKIN[0], hair: HAIR[3], style: "bun" },
  a5: { bg: "var(--violet)", top: "var(--peach)", skin: SKIN[1], hair: HAIR[1], style: "beanie", glasses: true },
  a6: { bg: "var(--peach)", top: "var(--coral)", skin: SKIN[3], hair: HAIR[0], style: "short" },
  a7: { bg: "var(--violet-deep)", top: "var(--coral)", skin: SKIN[1], hair: HAIR[0], style: "bob", glasses: true },
  a8: { bg: "var(--violet)", top: "var(--violet-deep)", skin: SKIN[2], hair: HAIR[2], style: "long" },
  a9: { bg: "var(--coral)", top: "var(--peach)", skin: SKIN[1], hair: HAIR[3], style: "curls" },
  a10: { bg: "var(--peach)", top: "var(--violet-deep)", skin: SKIN[0], hair: HAIR[1], style: "beanie" },
  a11: { bg: "var(--violet-deep)", top: "var(--violet)", skin: SKIN[2], hair: HAIR[0], style: "bun", glasses: true },
};
export const AVATAR_KEYS = Object.keys(AVATARS);

export function AvatarArt({ id, size }: { id: string; size: number }) {
  const L = AVATARS[id];
  if (!L) return null;
  const hairBack = L.style === "long" ? <rect x="15" y="20" width="34" height="34" rx="12" fill={L.hair} />
    : L.style === "bob" ? <rect x="16" y="19" width="32" height="24" rx="11" fill={L.hair} /> : null;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" style={{ display: "block", borderRadius: "50%", flex: "none" }}>
      <circle cx="32" cy="32" r="32" fill={L.bg} />
      <circle cx="20" cy="14" r="10" fill="#fff" opacity=".12" />
      {hairBack}
      {L.style === "bun" && <circle cx="32" cy="11" r="7" fill={L.hair} />}
      {/* sweater, then neck */}
      <path d="M10 64c1-12 10-18 22-18s21 6 22 18z" fill={L.top} />
      <path d="M26 47c2 3 10 3 12 0" stroke="#fff" strokeOpacity=".5" strokeWidth="2" fill="none" strokeLinecap="round" />
      <rect x="28" y="39" width="8" height="8" rx="3" fill={L.skin} />
      {/* face */}
      <ellipse cx="32" cy="30" rx="14" ry="13.5" fill={L.skin} />
      {/* hair front */}
      {L.style === "curls" ? (
        <g fill={L.hair}>{[19, 24, 30, 36, 42, 46].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 17 : 19} r="5.5" />)}</g>
      ) : L.style === "beanie" ? (
        <g>
          <path d="M17 26c0-10 7-15 15-15s15 5 15 15z" fill={L.top} />
          <rect x="16" y="23" width="32" height="6" rx="3" fill={L.top} />
          <rect x="16" y="23" width="32" height="6" rx="3" fill="#000" opacity=".15" />
          <circle cx="32" cy="11" r="3.5" fill="#fff" opacity=".85" />
        </g>
      ) : L.style === "short" ? (
        <path d="M18 27c-1-9 6-14 14-14s15 4 14 13c-3-4-8-6-12-6-5 0-12 3-16 7z" fill={L.hair} />
      ) : (
        <path d="M18 29c-1-11 6-16 14-16s15 5 14 16l-3-2-2 3-3-4-3 3-3-4-3 4-3-3-3 4-2-3z" fill={L.hair} />
      )}
      {/* eyes, sparkle, cheeks, smile */}
      <g fill="#231f42">
        <ellipse cx="26.5" cy="31.5" rx="1.9" ry="2.6" />
        <ellipse cx="37.5" cy="31.5" rx="1.9" ry="2.6" />
      </g>
      <circle cx="27.1" cy="30.5" r=".7" fill="#fff" />
      <circle cx="38.1" cy="30.5" r=".7" fill="#fff" />
      {L.glasses && <g stroke="#231f42" strokeWidth="1.3" fill="none"><circle cx="26.5" cy="31.5" r="4.6" /><circle cx="37.5" cy="31.5" r="4.6" /><path d="M31.1 31.5h1.8" /></g>}
      <ellipse cx="23" cy="36" rx="2.6" ry="1.6" fill="#f2867a" opacity=".55" />
      <ellipse cx="41" cy="36" rx="2.6" ry="1.6" fill="#f2867a" opacity=".55" />
      <path d="M29 37.5q3 2.6 6 0" stroke="#8a2f3a" strokeWidth="1.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}
