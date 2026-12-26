"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "./auth";
import { useI18n } from "./i18n";
import { Link, safeReturnPath } from "./navigation";
import { Loader } from "../components/Loader";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (status === "ready" && !user) {
      const from = safeReturnPath(pathname + window.location.search + window.location.hash);
      router.replace(`/login?${new URLSearchParams({ from })}`);
    }
  }, [pathname, router, status, user]);
  if (status === "loading" || !user) return <div className="boot"><Loader /></div>;
  return <>{children}</>;
}

export function GuestOnly({ children }: { children: ReactNode }) {
  const { user, status, logout } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const search = useSearchParams();
  const from = safeReturnPath(search.get("from"));
  const wasSignedIn = useRef<boolean | null>(null);
  if (status === "ready") {
    if (!user) wasSignedIn.current = false;
    wasSignedIn.current ??= !!user;
  }
  useEffect(() => {
    if (status === "ready" && user && wasSignedIn.current === false) router.replace(from);
  }, [status, user, router, from]);
  if (status === "loading" || (user && wasSignedIn.current === false)) return <div className="boot"><Loader /></div>;
  if (user) return <div className="signed-in-gate"><div className="signed-in-card" role="status">
    <h1>{t("auth.signedIn.title")}</h1>
    <p className="muted">{t("auth.signedIn.as", { name: user.name, email: user.email })}</p>
    <Link className="btn btn-primary btn-block" to="/app">{t("auth.signedIn.continue")}</Link>
    <button type="button" className="btn btn-secondary btn-block" onClick={logout}>{t("auth.signedIn.switch")}</button>
  </div></div>;
  return <>{children}</>;
}
