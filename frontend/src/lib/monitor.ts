/** Tells our own server that a page was opened or broke. No cookies and no outside service; see the privacy page. */
function send(path: string, body: unknown) {
  // must never disturb the page: a lost report is fine
  fetch(`/api/pulse/${path}`, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => undefined);
}

let first = true;
export function pageOpened(path: string) {
  let referrer = "";
  if (first && document.referrer) {
    const host = new URL(document.referrer).hostname;
    if (host !== location.hostname) referrer = host;
  }
  first = false;
  send("visit", { path, referrer });
}

const seen = new Set<string>();
export function report(e: unknown, fallback = "") {
  const err = e instanceof Error ? e : null;
  const message = (err ? `${err.name}: ${err.message}` : fallback).slice(0, 500);
  const stack = (err?.stack ?? "").slice(0, 6000);
  // failed requests are already counted on the server; the rest is browser noise and other people's extensions
  if (!message || err?.name === "AbortError" || (err && "retryable" in err) || /^Script error|ResizeObserver loop/.test(message) || /-extension:\/\//.test(stack)) return;
  if (seen.has(message) || seen.size >= 5) return;
  seen.add(message);
  send("error", { message, stack, path: location.pathname });
}

export function watchErrors() {
  window.addEventListener("error", (e) => report(e.error, e.message));
  window.addEventListener("unhandledrejection", (e) => report(e.reason, typeof e.reason === "string" ? e.reason : ""));
}
