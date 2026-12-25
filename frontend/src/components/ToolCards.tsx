import { Link } from "react-router-dom";
import { useI18n, type Key } from "../lib/i18n";
import { Illo, type ClayName } from "./Illustrations";

/* The main tools as small picture cards. Visitors who aren't signed in log in first, then land on the tool they picked. */
const TOOLS: [id: string, name: Key, art: ClayName, to: string][] = [
  ["practice", "nav.practice", "bubble", "/app/practice"],
  ["mock", "nav.mock", "clock", "/app/mock"],
  ["writing", "nav.writing", "notebook", "/app/writing"],
  ["simulator", "nav.simulator", "computer", "/app/simulator"],
  ["vocabulary", "nav.vocabulary", "blocks", "/app/vocabulary"],
  ["shadow", "shadow.title", "headphones", "/app/shadow"],
  ["stories", "nav.stories", "books", "/app/stories"],
  ["insights", "nav.insights", "bulb", "/app/insights"],
];

export function ToolCards() {
  const { t } = useI18n();
  return (
    <section className="section wrap" data-station>
    <div className="section-intro">
      <h2 className="section-title">{t("tools.title")}</h2>
      <p className="muted">{t("tools.sub")}</p>
    </div>
    <ul className="tools">
      {TOOLS.map(([id, name, art, to]) => (
        <li key={id}>
          <Link className="tool" to={to}>
            <Illo name={art} size={104} />
            <h3>{t(name)}</h3>
            <p>{t(`tools.${id}` as Key)}</p>
          </Link>
        </li>
      ))}
    </ul>
    </section>
  );
}
