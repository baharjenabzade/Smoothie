import { RotateCcw } from "lucide-react";
import { Component, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useI18n } from "../lib/i18n";
import { report } from "../lib/monitor";
import { isMissingFile, loadNewVersion } from "../lib/update";
import { PageLoader } from "./Loader";

function CrashScreen({ missing }: { missing: boolean }) {
  const { t } = useI18n();
  return (
    <div className="crash" role="alert">
      <h1>{t(missing ? "state.error" : "crash.title")}</h1>
      <p className="muted">{t(missing ? "error.network" : "crash.body")}</p>
      <div className="row">
        <button type="button" className="btn btn-primary" onClick={() => location.reload()}><RotateCcw />{t("crash.reload")}</button>
        <Link className="btn btn-secondary" to="/">{t("notFound.home")}</Link>
      </div>
    </div>
  );
}

interface Props { path: string; children: ReactNode }
interface State { path: string; error: unknown; updating: boolean }

class Guard extends Component<Props, State> {
  state: State = { path: this.props.path, error: null, updating: false };
  static getDerivedStateFromError(error: unknown) { return { error, updating: isMissingFile(error) }; }
  /** another page gets a fresh start */
  static getDerivedStateFromProps(p: Props, s: State) { return p.path === s.path ? null : { path: p.path, error: null, updating: false }; }
  componentDidCatch(error: unknown) {
    if (!isMissingFile(error)) return report(error);
    loadNewVersion().then((reloading) => { if (!reloading) this.setState({ updating: false }); });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return this.state.updating ? <PageLoader /> : <CrashScreen missing={isMissingFile(this.state.error)} />;
  }
}

/** Shows a message instead of an empty screen when a page breaks, and picks up the new version after a deploy. */
export function CrashGuard({ children }: { children: ReactNode }) {
  return <Guard path={useLocation().pathname}>{children}</Guard>;
}
