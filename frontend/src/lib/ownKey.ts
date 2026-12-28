import { useAuth } from "./auth";

/** The browser-storage key for one account, so people sharing a browser never see each other's drafts.
 *  A draft saved before keys had an owner goes to the first account that opens it, so no unsent work is lost. */
export function ownKey(uid: number, key: string): string {
  const own = `${key}:u${uid}`;
  try {
    const old = localStorage.getItem(key);
    if (uid && old !== null && localStorage.getItem(own) === null) {
      localStorage.setItem(own, old);
      localStorage.removeItem(key);
    }
  } catch { /* storage off */ }
  return own;
}

export function useOwnKey() {
  const uid = useAuth().user?.id ?? 0;
  return (key: string) => ownKey(uid, key);
}
