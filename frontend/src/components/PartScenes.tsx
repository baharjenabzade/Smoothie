import { useId } from "react";

/*
 * Generated scenes for the three IELTS Speaking parts. Drawn in the logo's language (coral / peach / violet,
 * white "S" gaps). Motion runs only while the card is active and is removed for reduced motion (CSS).
 */

function G({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F26D5B" /><stop offset="1" stopColor="#FFA37B" /></linearGradient>
      <linearGradient id={`${id}v`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7A6FF0" /><stop offset="1" stopColor="#4B36B0" /></linearGradient>
      <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#F26D5B" /><stop offset=".5" stopColor="#FFA37B" /><stop offset="1" stopColor="#7A6FF0" /></linearGradient>
    </defs>
  );
}

/** Part 1: a quick back-and-forth about familiar topics. */
export function SceneFamiliar() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="scene scene-p1" viewBox="0 0 400 260" aria-hidden="true" focusable="false">
      <G id={id} />
      {/* examiner question */}
      <g className="s-pop s-d1">
        <path d="M60 52h118a20 20 0 0 1 20 20v34a20 20 0 0 1-20 20H96l-20 18v-18H60a20 20 0 0 1-20-20V72a20 20 0 0 1 20-20z" fill={`url(#${id}v)`} />
        <text x="119" y="99" textAnchor="middle" fontFamily="Young Serif, Georgia, serif" fontSize="34" fill="#fff">?</text>
      </g>
      {/* candidate answer */}
      <g className="s-pop s-d2">
        <path d="M206 120h136a20 20 0 0 1 20 20v40a20 20 0 0 1-20 20h-14v18l-20-18h-102a20 20 0 0 1-20-20v-40a20 20 0 0 1 20-20z" fill="#fff" stroke="#FFA37B" strokeWidth="3" />
        <rect x="204" y="142" width="122" height="7" rx="3.5" fill={`url(#${id}b)`} />
        <rect x="204" y="158" width="96" height="7" rx="3.5" fill="#E7E2F6" />
        <rect x="204" y="174" width="110" height="7" rx="3.5" fill="#E7E2F6" />
      </g>
      {/* familiar topic chips: home, work, music */}
      <g className="s-float s-f1">
        <rect x="236" y="34" width="54" height="54" rx="16" fill={`url(#${id}c)`} />
        <path d="M249 64l14-12 14 12v12h-28z" fill="#fff" />
        <rect x="259" y="68" width="8" height="8" rx="1.5" fill="#F26D5B" />
      </g>
      <g className="s-float s-f2">
        <rect x="306" y="56" width="50" height="50" rx="15" fill="#fff" stroke="#7A6FF0" strokeWidth="3" />
        <rect x="318" y="74" width="26" height="20" rx="4" fill="#7A6FF0" />
        <path d="M325 74v-4h12v4" fill="none" stroke="#7A6FF0" strokeWidth="3" />
      </g>
      <g className="s-float s-f3">
        <rect x="48" y="166" width="50" height="50" rx="15" fill="#FFA37B" />
        <path d="M80 178v22a6 6 0 1 1-4-5.6V184l-12 3v17a6 6 0 1 1-4-5.6V182z" fill="#fff" />
      </g>
      <g className="s-float s-f2">
        <rect x="112" y="196" width="64" height="26" rx="13" fill="#fff" stroke="#E7E2F6" strokeWidth="2" />
        <circle cx="128" cy="209" r="5" fill="#F26D5B" /><rect x="138" y="205" width="28" height="8" rx="4" fill="#D2CBEA" />
      </g>
    </svg>
  );
}

/** Part 2: the cue card, one minute to prepare, two minutes to speak. */
export function SceneLongTurn() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="scene scene-p2" viewBox="0 0 400 260" aria-hidden="true" focusable="false">
      <G id={id} />
      <g transform="rotate(-5 140 130)">
        <rect x="46" y="40" width="190" height="180" rx="18" fill="#fff" stroke="#E7E2F6" strokeWidth="2" />
        <rect x="46" y="40" width="190" height="10" rx="5" fill={`url(#${id}b)`} />
        <rect x="68" y="70" width="140" height="10" rx="5" fill="#231F42" opacity=".85" />
        {[0, 1, 2, 3].map((i) => (
          <g key={i} className={`s-line s-l${i + 1}`}>
            <circle cx="74" cy={110 + i * 26} r="5" fill="#FFA37B" />
            <rect x="88" y={106 + i * 26} width={[110, 90, 120, 100][i]} height="8" rx="4" fill="#D2CBEA" />
          </g>
        ))}
      </g>
      {/* pencil writing notes */}
      <g className="s-pencil">
        <rect x="200" y="176" width="70" height="12" rx="3" fill={`url(#${id}c)`} transform="rotate(-32 235 182)" />
        <path d="M201 207l-6 9 10-3z" fill="#231F42" />
      </g>
      {/* timer: prepare 1:00 -> speak 2:00 */}
      <g transform="translate(300 104)">
        <circle r="58" fill="#fff" />
        <circle r="46" fill="none" stroke="#EBE6FB" strokeWidth="12" />
        <circle className="s-timer" r="46" fill="none" stroke={`url(#${id}v)`} strokeWidth="12" strokeLinecap="round"
          pathLength="1" strokeDasharray="1" transform="rotate(-90)" />
        <text y="2" textAnchor="middle" fontFamily="Onest Variable, sans-serif" fontWeight="700" fontSize="22" fill="#231F42">2:00</text>
        <text y="22" textAnchor="middle" fontFamily="Onest Variable, sans-serif" fontSize="11" fill="#6D6890">min</text>
      </g>
      <g className="s-wave" transform="translate(262 196)">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <rect key={i} x={i * 11} y={-[8, 16, 24, 14, 20, 10, 6][i] / 2} width="6" height={[8, 16, 24, 14, 20, 10, 6][i]} rx="3"
            fill={["#F26D5B", "#FFA37B", "#7A6FF0"][i % 3]} style={{ animationDelay: `${i * 90}ms` }} />
        ))}
      </g>
    </svg>
  );
}

/** Part 3: weighing ideas, comparing and giving a balanced opinion. */
export function SceneDiscussion() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="scene scene-p3" viewBox="0 0 400 260" aria-hidden="true" focusable="false">
      <G id={id} />
      {/* idea network */}
      <g className="s-net">
        <path d="M70 70C120 40 150 110 200 64S300 40 336 76" fill="none" stroke="#D2CBEA" strokeWidth="3" strokeDasharray="1 9" strokeLinecap="round" />
        <circle cx="70" cy="70" r="12" fill="#FFA37B" />
        <circle cx="200" cy="64" r="16" fill={`url(#${id}v)`} />
        <circle cx="336" cy="76" r="12" fill="#F26D5B" />
      </g>
      {/* the balance */}
      <rect x="196" y="98" width="8" height="118" rx="4" fill="#231F42" opacity=".85" />
      <path d="M160 226h80a10 10 0 0 0-10-10h-60a10 10 0 0 0-10 10z" fill="#231F42" opacity=".85" />
      <g className="s-beam">
        <rect x="90" y="100" width="220" height="8" rx="4" fill={`url(#${id}b)`} />
        <circle cx="200" cy="104" r="9" fill="#fff" stroke="#231F42" strokeWidth="3" />
        <g className="s-pan-l">
          <path d="M104 108l-24 50M104 108l24 50" stroke="#B9B3D9" strokeWidth="2" />
          <path d="M66 158h76a38 18 0 0 1-76 0z" fill={`url(#${id}c)`} />
          <rect x="84" y="128" width="40" height="22" rx="11" fill="#fff" stroke="#F26D5B" strokeWidth="2.5" />
          <text x="104" y="144" textAnchor="middle" fontFamily="Onest Variable, sans-serif" fontWeight="700" fontSize="13" fill="#B13D2C">+</text>
        </g>
        <g className="s-pan-r">
          <path d="M296 108l-24 50M296 108l24 50" stroke="#B9B3D9" strokeWidth="2" />
          <path d="M258 158h76a38 18 0 0 1-76 0z" fill={`url(#${id}v)`} />
          <rect x="276" y="128" width="40" height="22" rx="11" fill="#fff" stroke="#7A6FF0" strokeWidth="2.5" />
          <text x="296" y="144" textAnchor="middle" fontFamily="Onest Variable, sans-serif" fontWeight="700" fontSize="15" fill="#4B36B0">−</text>
        </g>
      </g>
    </svg>
  );
}
