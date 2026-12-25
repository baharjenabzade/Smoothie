/*
 * The avatars a learner can pick on the Account page (stored as "a0".."a11"): clay smoothies and cats, each in its own
 * rounded frame with see-through corners, served from /avatars/<key>.webp.
 */

export const AVATAR_KEYS = ["a0", "a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "a10", "a11"];
export const AVATARS: Record<string, string> = Object.fromEntries(AVATAR_KEYS.map((k) => [k, `/avatars/${k}.webp?v=3`]));  // raise v when the pictures change: browsers keep old ones

export function AvatarArt({ id, size }: { id: string; size: number }) {
  const src = AVATARS[id];
  if (!src) return null;
  return <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async"
    style={{ display: "block", width: size, height: size, flex: "none" }} />;
}
