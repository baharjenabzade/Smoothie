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

/** Writing: a Task 1 chart and an essay being marked, a correction drawn in, a band stamped. */
export function SceneWriting() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="scene scene-w" viewBox="0 0 400 260" aria-hidden="true" focusable="false">
      <G id={id} />
      <g transform="rotate(-3 170 130)">
        <rect x="52" y="30" width="220" height="206" rx="16" fill="#fff" stroke="#E7E2F6" strokeWidth="2" />
        {/* Task 1 chart */}
        <path d="M76 110V52M76 110h120" stroke="#231F42" strokeWidth="2" strokeLinecap="round" opacity=".7" />
        {[[86, 34], [104, 50], [122, 26], [140, 44], [158, 22]].map(([x, h], i) => (
          <rect key={x} className="s-grow" style={{ animationDelay: `${150 + i * 90}ms` }} x={x} y={110 - h} width="12" height={h} rx="3"
            fill={i % 2 ? "#FFA37B" : `url(#${id}v)`} />
        ))}
        {/* essay lines */}
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} className={`s-line s-l${i + 1}`} x="76" y={132 + i * 20} width={[170, 150, 176, 120][i]} height="8" rx="4" fill="#D2CBEA" />
        ))}
        {/* a correction circled in coral */}
        <path className="s-draw" pathLength="1" d="M150 148c18-10 62-8 70 2s-50 14-70 6-6-12 4-10" fill="none" stroke="#F26D5B" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g className="s-pencil">
        <rect x="216" y="156" width="74" height="12" rx="3" fill={`url(#${id}c)`} transform="rotate(-38 253 162)" />
        <path d="M216 192l-5 9 10-3z" fill="#231F42" />
      </g>
      {/* band stamp */}
      <g className="s-pop s-d2">
        <circle cx="318" cy="76" r="44" fill={`url(#${id}v)`} />
        <circle cx="318" cy="76" r="34" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="3 5" opacity=".7" />
        <text x="318" y="88" textAnchor="middle" fontFamily="Young Serif, Georgia, serif" fontSize="32" fill="#fff">7.0</text>
      </g>
    </svg>
  );
}

/** Reading: a passage on one side with a phrase highlighted, the answer picked on the other. */
export function SceneReading() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="scene scene-r" viewBox="0 0 400 260" aria-hidden="true" focusable="false">
      <G id={id} />
      <rect x="34" y="34" width="332" height="192" rx="16" fill="#fff" stroke="#E7E2F6" strokeWidth="2" />
      <rect x="34" y="34" width="332" height="24" rx="12" fill="#231F42" />
      <rect x="34" y="46" width="332" height="12" fill="#231F42" />
      <rect x="182" y="40" width="36" height="12" rx="4" fill="#fff" opacity=".2" />
      <path d="M200 58v168" stroke="#E7E2F6" strokeWidth="2" />
      {/* passage */}
      <rect x="54" y="74" width="96" height="9" rx="4.5" fill="#231F42" opacity=".85" />
      <rect className="s-hl" x="52" y="117" width="110" height="14" rx="3" fill="#FFE27A" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x="54" y={98 + i * 22} width={[124, 108, 130, 96, 118][i]} height="7" rx="3.5" fill="#D2CBEA" />
      ))}
      {/* questions: TRUE / FALSE / NOT GIVEN */}
      <rect x="220" y="76" width="120" height="8" rx="4" fill="#D2CBEA" />
      {["TRUE", "FALSE", "NOT GIVEN"].map((o, i) => (
        <g key={o} className={i === 0 ? "s-pop s-d2" : undefined}>
          <rect x="220" y={98 + i * 30} width="124" height="22" rx="11" fill={i === 0 ? `url(#${id}v)` : "#fff"} stroke={i === 0 ? "none" : "#E7E2F6"} strokeWidth="2" />
          <text x="282" y={113 + i * 30} textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="11" fontWeight="700" fill={i === 0 ? "#fff" : "#6E6890"}>{o}</text>
        </g>
      ))}
      {/* magnifier */}
      <g className="s-float s-f1">
        <circle cx="122" cy="200" r="26" fill="#fff" stroke={`url(#${id}c)`} strokeWidth="6" />
        <rect x="142" y="218" width="30" height="10" rx="5" fill="#F26D5B" transform="rotate(42 157 223)" />
      </g>
    </svg>
  );
}

/** Listening: headphones, a recording playing, and the form filling in as it plays. */
export function SceneListening() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="scene scene-l" viewBox="0 0 400 260" aria-hidden="true" focusable="false">
      <G id={id} />
      {/* headphones */}
      <g className="s-float s-f2">
        <path d="M58 132v-18a56 56 0 0 1 112 0v18" fill="none" stroke="#231F42" strokeWidth="9" strokeLinecap="round" />
        <rect x="44" y="122" width="34" height="56" rx="14" fill={`url(#${id}c)`} />
        <rect x="150" y="122" width="34" height="56" rx="14" fill={`url(#${id}v)`} />
      </g>
      {/* the recording */}
      <g className="s-wave">
        {[18, 34, 52, 30, 44, 22, 38, 26].map((h, i) => (
          <rect key={i} x={70 + i * 12} y={214 - h / 2} width="7" height={h} rx="3.5" fill={i % 2 ? "#FFA37B" : "#7A6FF0"}
            style={{ animationDelay: `${-i * 120}ms` }} />
        ))}
      </g>
      {/* the form */}
      <rect x="218" y="40" width="148" height="182" rx="16" fill="#fff" stroke="#E7E2F6" strokeWidth="2" />
      <rect x="236" y="60" width="78" height="9" rx="4.5" fill="#231F42" opacity=".85" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} className={`s-line s-l${i + 1}`}>
          <rect x="236" y={90 + i * 32} width="44" height="7" rx="3.5" fill="#D2CBEA" />
          <rect x="288" y={84 + i * 32} width="58" height="18" rx="5" fill="#fff" stroke="#7A6FF0" strokeWidth="2" />
          <rect x="296" y={90 + i * 32} width={[28, 36, 22, 32][i]} height="6" rx="3" fill={`url(#${id}b)`} />
        </g>
      ))}
    </svg>
  );
}
