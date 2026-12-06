import { useId } from "react";

/*
 * The Smoothie wordmark: custom heavy lowercase letters drawn as strokes, with flat-cut terminals and a "th" ligature.
 * The idea hidden in it: the second "o" grows a small tail and becomes a speech bubble (coral to violet),
 * so the name itself is "talking". Letters use currentColor, so the mark follows the theme.
 * viewBox is 460 x 108: baseline at y=100, x-height 40..100, ascenders reach y=2.
 */
export function Wordmark({ height = 20, className, title }: { height?: number | string; className?: string; title?: string }) {
  const gid = useId().replace(/:/g, "");
  return (
    <svg className={className} viewBox="0 0 460 108" height={height} style={{ width: "auto", overflow: "visible" }}
      role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={`wm${gid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--coral, #F26D5B)" />
          <stop offset="1" stopColor="var(--violet, #7A6FF0)" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="currentColor" strokeWidth={18} strokeLinecap="butt" strokeLinejoin="round">
        {/* s */}
        <path d="M44 51C39 48 32 47 25 47 15 47 9 52 9 59 9 67 17 69 26 71 35 73 43 75 43 82 43 89 36 93 26 93 17 93 10 91 6 87" />
        {/* m: flat-cut stems sit on the baseline */}
        <path d="M66 40V100M66 62C66 54 72 48 80 48 88 48 92 54 92 62V100M92 62C92 54 98 48 106 48 114 48 118 54 118 62V100" />
        {/* o */}
        <circle cx="164" cy="70" r="22" />
        {/* t + h: the t crossbar runs on into the h stem (the "th" ligature) */}
        <path d="M286 16V76C286 87 292 92 304 92M270 48H324" />
        <path d="M324 4V100M324 62C324 54 330 48 339 48 348 48 354 54 354 62V100" />
        {/* i stem */}
        <path d="M380 48V100" />
        {/* e: open bar, cut terminal */}
        <path d="M406 70H446M447 63A22 22 0 1 0 443 84" />
      </g>
      {/* i dot: a small coral square, echoing the bubble */}
      <rect x="371" y="15" width="18" height="18" fill="var(--coral, #F26D5B)" />
      {/* the talking o */}
      <circle cx="232" cy="70" r="22" fill="none" stroke={`url(#wm${gid})`} strokeWidth={18} />
      <path d="M214 84 206 102 228 92Z" fill="var(--coral, #F26D5B)" stroke="var(--coral, #F26D5B)" strokeWidth={6} strokeLinejoin="round" />
    </svg>
  );
}
