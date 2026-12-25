import { Link } from "react-router-dom";
import { Illo } from "../components/Illustrations";
import { Logo } from "../components/ui";
import { useDocumentTitle } from "../lib/hooks";
import { useI18n } from "../lib/i18n";

export default function NotFound() {
  const { t } = useI18n();
  useDocumentTitle(t("notFound.title"));
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24 }}>
      <div className="stack" style={{ justifyItems: "start", maxWidth: 440 }}>
        <Logo size={30} />
        <Illo name="lens" size={150} />
        <h1>{t("notFound.title")}</h1>
        <p className="muted">{t("notFound.body")}</p>
        <Link className="btn btn-primary" to="/">{t("notFound.home")}</Link>
      </div>
    </main>
  );
}
