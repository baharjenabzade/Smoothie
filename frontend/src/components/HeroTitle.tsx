import { Fragment, useMemo } from "react";

/*
 * "Speak smoothly. Score higher." — rough speech settles into smooth speech (letters start slightly jittered and
 * blurred, then align), then a rising S-curve stroke draws under the second sentence. Plays once on load.
 * English animates per letter (inside unbreakable words); Persian animates per word so letters keep joining.
 * Screen readers get the plain sentence via aria-label.
 */

function rand(seed: number) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export function HeroTitle({ text, lang }: { text: string; lang: string }) {
  const lines = useMemo(() => {
    const parts = text.split(/\n|(?<=[.!?؟،,])\s+/);
    return parts.length >= 2 ? [parts[0], parts.slice(1).join(" ")] : [text];
  }, [text]);

  let i = 0;
  const unit = (content: string, key: string, wordMode: boolean) => {
    const n = i++;
    const dx = (rand(n + 1) - 0.5) * (wordMode ? 10 : 14);
    const dy = (rand(n + 7) - 0.5) * (wordMode ? 14 : 22);
    const r = (rand(n + 13) - 0.5) * (wordMode ? 6 : 16);
    return (
      <span key={key} className="ht-u" style={{ ["--dx" as string]: `${dx.toFixed(1)}px`, ["--dy" as string]: `${dy.toFixed(1)}px`,
        ["--r" as string]: `${r.toFixed(1)}deg`, ["--d" as string]: `${n * (wordMode ? 70 : 22)}ms` }}>{content}</span>
    );
  };

  const fa = lang === "fa";
  return (
    <h1 className="hero-title" aria-label={text.replace("\n", " ")}>
      {lines.map((line, li) => (
        <span key={li} className={`ht-line ht-line-${li + 1}`} aria-hidden="true">
          {line.split(" ").map((word, wi, words) => (
            <Fragment key={wi}>
              <span className="ht-word">
                {fa ? unit(word, `w${wi}`, true) : [...word].map((ch, ci) => unit(ch, `c${wi}-${ci}`, false))}
              </span>
              {wi < words.length - 1 && " "}
            </Fragment>
          ))}
          {li === 1 && (
            <svg className="ht-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <defs>
                <linearGradient id="ht-grad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="var(--coral)" /><stop offset=".5" stopColor="var(--peach)" /><stop offset="1" stopColor="var(--violet)" />
                </linearGradient>
              </defs>
              <path d="M4 32 C 70 36, 120 34, 165 22 S 250 6, 296 6" pathLength={1} />
            </svg>
          )}
        </span>
      ))}
    </h1>
  );
}
