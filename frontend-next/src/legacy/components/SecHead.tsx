import type { LucideIcon } from "lucide-react";

/** An Account section title with its icon tile; the section's content sits in the card beside it. */
export function SecHead({ id, icon: Icon, title, tone }: { id: string; icon: LucideIcon; title: string; tone?: "danger" }) {
  return <h2 id={id} className={`acct-head ${tone === "danger" ? "is-danger" : ""}`}><span className="acct-icon" aria-hidden="true"><Icon /></span>{title}</h2>;
}
