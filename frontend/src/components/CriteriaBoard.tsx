import { BookA, Check, Mic, MicOff, Shapes, Waves } from "lucide-react";
import { useCountUp } from "../lib/hooks";
import { useI18n, type Key } from "../lib/i18n";
import type { AnswerOut, Criterion } from "../lib/types";

/*
 * Evaluation summary: an overall band ring (with a target marker) beside one tile per criterion.
 * Each tile shows the band as a number and as nine segments (half bands fill half a segment), the gap to the target,
 * and the examiner-style comment. Numbers count up and the ring/segments fill once; reduced motion shows final values.
 */

const TILES: { c: Criterion; icon: typeof Waves; tone: string }[] = [
  { c: "fluency_coherence", icon: Waves, tone: "violet" },
  { c: "lexical_resource", icon: BookA, tone: "coral" },
  { c: "grammar", icon: Shapes, tone: "peach" },
];

function Segments({ band, tone }: { band: number; tone: string }) {
  return (
    <span className={`cb-segs tone-${tone}`} aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => {
        const fill = Math.max(0, Math.min(1, band - i));
        return <i key={i} style={{ ["--f" as string]: fill, ["--i" as string]: i }} />;
      })}
    </span>
  );
}

function Delta({ band, target }: { band: number; target: number }) {
  const { t, fmt } = useI18n();
  const d = target - band;
  return d > 0
    ? <span className="cb-delta">{t("eval.toTarget", { diff: fmt.band(d) })}</span>
    : <span className="cb-delta is-met"><Check aria-hidden="true" />{t("eval.atTarget")}</span>;
}

export function Tile({ label, band, target, comment, tone, Icon, i }: {
  label: string; band: number; target: number; comment?: string; tone: string; Icon: typeof Waves; i: number;
}) {
  const { fmt } = useI18n();
  const v = useCountUp(band, 900) ?? band;
  return (
    <li className={`cb-tile tone-${tone}`} style={{ ["--i" as string]: i }}>
      <div className="cb-tile-top">
        <span className="cb-icon" aria-hidden="true"><Icon /></span>
        <span className="cb-name">{label}</span>
      </div>
      <div className="cb-score">
        <b className="cb-num" aria-label={`${label} ${fmt.band(band)}`}><span aria-hidden="true">{fmt.band(Math.round(v * 2) / 2)}</span></b>
        <Delta band={band} target={target} />
      </div>
      <Segments band={band} tone={tone} />
      {comment && <p className="cb-comment">{comment}</p>}
    </li>
  );
}

/** The overall band as a ring with a target marker. */
export function BandRing({ band, target, label }: { band: number; target: number; label?: string }) {
  const { t, fmt } = useI18n();
  const overall = useCountUp(band, 1100) ?? band;
  const R = 52, C = 2 * Math.PI * R;
  const targetAngle = (target / 9) * 360 - 90;
  return (
    <div className="cb-overall">
      <svg className="cb-ring" viewBox="0 0 128 128" aria-hidden="true">
        <defs>
          <linearGradient id="cb-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--coral)" /><stop offset=".5" stopColor="var(--peach)" /><stop offset="1" stopColor="var(--violet)" />
          </linearGradient>
        </defs>
        {Array.from({ length: 9 }, (_, i) => (
          <line key={i} className="cb-tick" x1="64" y1="5" x2="64" y2="10" transform={`rotate(${(i + 1) * 40} 64 64)`} />
        ))}
        <circle cx="64" cy="64" r={R} className="cb-track" />
        <circle cx="64" cy="64" r={R} className="cb-fill" stroke="url(#cb-grad)"
          strokeDasharray={C} style={{ ["--off" as string]: C * (1 - band / 9), ["--c" as string]: C }} transform="rotate(-90 64 64)" />
        <g transform={`rotate(${targetAngle} 64 64)`}><circle className="cb-target" cx={64 + R} cy="64" r="4.5" /></g>
      </svg>
      <div className="cb-overall-text">
        <span className="cb-k">{label ?? t("band.aiEstimate")}</span>
        <span className="cb-band" aria-label={`${t("band.estimate")} ${fmt.band(band)}`}>
          <span aria-hidden="true">{fmt.band(Math.round(overall * 2) / 2)}</span>
        </span>
        <span className="cb-target-k"><i aria-hidden="true" />{t("band.target")} {fmt.band(target)}</span>
      </div>
    </div>
  );
}

export function CriteriaBoard({ answer }: { answer: AnswerOut }) {
  const { t } = useI18n();
  const f = answer.feedback;
  const pron = f.criteria.pronunciation;

  return (
    <div className="cb">
      <BandRing band={answer.overall_band} target={answer.target_band} />
      <ul className="cb-tiles">
        {TILES.map(({ c, icon, tone }, i) => (
          <Tile key={c} i={i} label={t(`crit.${c}` as Key)} band={f.criteria[c].band} target={answer.target_band}
            comment={f.criteria[c].comment} tone={tone} Icon={icon} />
        ))}
        {pron.assessed ? (
          <Tile i={3} label={t("crit.pronunciation")} band={pron.band!} target={answer.target_band} comment={pron.comment} tone="ink" Icon={Mic} />
        ) : (
          <li className="cb-tile is-off" style={{ ["--i" as string]: 3 }}>
            <div className="cb-tile-top">
              <span className="cb-icon" aria-hidden="true"><MicOff /></span>
              <span className="cb-name">{t("crit.pronunciation")}</span>
            </div>
            <p className="cb-comment">{t("crit.notAssessed")}</p>
          </li>
        )}
      </ul>
    </div>
  );
}
