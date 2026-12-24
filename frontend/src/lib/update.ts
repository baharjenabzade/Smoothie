/** After a deploy, the page files an open tab still asks for are gone. The words are Chrome's, Firefox's, Safari's and Vite's. */
export const isMissingFile = (e: unknown) =>
  /dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(e instanceof Error ? e.message : "");

const KEY = "smoothie:reloaded";

/** Loads the new version of the site. False if the server can't be reached, or a reload a moment ago didn't help. */
export async function loadNewVersion(reload = () => location.reload()): Promise<boolean> {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 30_000) return false;
    // offline, a reload would swap the site for the browser's own error page
    if (!(await fetch("/api/health", { cache: "no-store" })).ok) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { return false; }
  reload();
  return true;
}
