"use client";

// Compatibility surface for the existing screens; all navigation is performed by Next.js.
import NextLink from "next/link";
import { useParams as useNextParams, usePathname, useRouter, useSearchParams as useNextSearchParams } from "next/navigation";
import { forwardRef, useCallback, useEffect, useMemo, useState, type ComponentPropsWithoutRef } from "react";

type State = { from?: string } | null;
type NavigateOptions = { replace?: boolean; state?: State };

export function safeReturnPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/app";
  try {
    const parsed = new URL(value, "https://smoothie.invalid");
    if (parsed.origin !== "https://smoothie.invalid") return "/app";
    if (parsed.pathname === "/app" || parsed.pathname.startsWith("/app/") || parsed.pathname.startsWith("/exam/")) {
      return parsed.pathname + parsed.search + parsed.hash;
    }
  } catch { /* malformed return URL */ }
  return "/app";
}

function target(to: string, state?: State): string {
  if (!state?.from || !["/login", "/register", "/forgot-password"].some((path) => to.split(/[?#]/)[0] === path)) return to;
  const url = new URL(to, "https://smoothie.invalid");
  url.searchParams.set("from", safeReturnPath(state.from));
  return url.pathname + url.search + url.hash;
}

type LinkProps = Omit<ComponentPropsWithoutRef<typeof NextLink>, "href" | "replace"> & {
  to: string;
  state?: State;
  replace?: boolean;
};

export const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link({ to, state, replace, prefetch = false, ...props }, ref) {
  return <NextLink {...props} ref={ref} href={target(to, state)} replace={replace} prefetch={prefetch} />;
});

export const NavLink = forwardRef<HTMLAnchorElement, LinkProps & { end?: boolean }>(function NavLink({ to, end, className = "", ...props }, ref) {
  const path = usePathname();
  const base = to.split(/[?#]/)[0];
  const active = path === base || (!end && base !== "/" && path.startsWith(base + "/"));
  return <Link {...props} ref={ref} to={to} className={`${className}${active ? " active" : ""}`} aria-current={active ? "page" : undefined} />;
});

export function useNavigate() {
  const router = useRouter();
  return useCallback((to: string | number, options?: NavigateOptions) => {
    if (typeof to === "number") {
      if (to === 0) window.location.reload();
      else window.history.go(to);
      return;
    }
    const href = target(to, options?.state);
    if (options?.replace) router.replace(href);
    else router.push(href);
  }, [router]);
}

export function Navigate({ to, replace, state }: { to: string; replace?: boolean; state?: State }) {
  const navigate = useNavigate();
  const href = target(to, state);
  useEffect(() => { navigate(href, { replace }); }, [href, navigate, replace]);
  return null;
}

export function useLocation() {
  const pathname = usePathname();
  const [fragment, setFragment] = useState({ search: "", hash: "" });
  useEffect(() => {
    const update = () => setFragment({ search: window.location.search, hash: window.location.hash });
    update();
    window.addEventListener("hashchange", update);
    window.addEventListener("popstate", update);
    return () => { window.removeEventListener("hashchange", update); window.removeEventListener("popstate", update); };
  }, [pathname]);
  return { pathname, ...fragment, state: null as State };
}

export function useParams(): Record<string, string | undefined> {
  const params = useNextParams();
  return Object.fromEntries(Object.entries(params).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
}

type SearchInput = string | URLSearchParams | Record<string, string> | [string, string][];
export function useSearchParams() {
  const source = useNextSearchParams();
  const pathname = usePathname();
  const serialized = source.toString();
  const params = useMemo(() => new URLSearchParams(serialized), [serialized]);
  const set = useCallback((input: SearchInput | ((p: URLSearchParams) => SearchInput), options?: { replace?: boolean }) => {
    const current = new URLSearchParams(window.location.search);
    const next = new URLSearchParams(typeof input === "function" ? input(current) : input);
    const query = next.toString();
    const href = pathname + (query ? `?${query}` : "") + window.location.hash;
    if (options?.replace) window.history.replaceState(null, "", href);
    else window.history.pushState(null, "", href);
  }, [pathname]);
  return [params, set] as const;
}
