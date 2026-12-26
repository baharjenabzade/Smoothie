import { useId } from "react";
import { useI18n } from "../lib/i18n";

/** Brand loader: the Smoothie cup filling with three blended layers, split by the S-curve from the logo. */
export function Loader({ size = 56, label, inline = false }: { size?: number; label?: string; inline?: boolean }) {
  const { t } = useI18n();
  const id = useId().replace(/:/g, "");
  const text = label ?? t("state.loading");
  const cup = "M8 15 C8 7.5 13 5.5 20 5.5 C27 5.5 32 7.5 32 15 L29.2 53.5 C29 56.6 27.4 58 24.6 58 L15.4 58 C12.6 58 11 56.6 10.8 53.5 Z";
  const wave = "M0 6 C5 2 10 2 15 6 S25 10 30 6 S40 2 45 6 S55 10 60 6 S70 2 75 6 S85 10 90 6 V70 H0 Z";
  return (
    <span className={`loader ${inline ? "loader-inline" : ""}`} role="status" aria-live="polite">
      <svg width={size * 0.66} height={size} viewBox="0 0 40 62" aria-hidden="true" focusable="false">
        <defs>
          <clipPath id={`cup-${id}`}><path d={cup} /></clipPath>
        </defs>
        <path className="loader-straw" d="M21.5 6 L24 0.8 L33 -0.5" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path className="loader-glass" d={cup} />
        <g clipPath={`url(#cup-${id})`}>
          <g className="loader-fill">
            <path className="loader-wave w3" d={wave} transform="translate(0 14)" />
            <path className="loader-wave w2" d={wave} transform="translate(-15 22)" />
            <path className="loader-wave w1" d={wave} transform="translate(-30 31)" />
          </g>
        </g>
        <path className="loader-s" d="M21.5 5.5 C13 15, 29 25, 20 35.5 C12.5 44.5, 26 50, 19.5 58.5" fill="none" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      {!inline && <span className="loader-label">{text}</span>}
      {inline && <span className="sr-only">{text}</span>}
    </span>
  );
}

export function PageLoader() {
  return <div className="page-loader"><Loader /></div>;
}
