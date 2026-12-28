import type { ReactNode } from "react";

/** A full-width strip with its own colour. A wave joins it to the strip above. */
export function Band({ tone, children }: { tone: "plain" | "peach" | "lilac" | "violet" | "sun"; children: ReactNode }) {
  return (
    <div className={`how-band how-band-${tone}`}>
      {children}
    </div>
  );
}
