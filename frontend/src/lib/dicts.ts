import type { en } from "../i18n/en";
import { fa } from "../i18n/fa";
import type { Lang } from "./prefs";

export type Dict = typeof en;
/** Persian is the default and is always loaded; English (most of the first download otherwise) only when someone picks it.
 *  The dictionary tests make sure Persian has every key. */
export const dicts: Record<Lang, Partial<Dict>> = { fa, en: {} };

let loading: Promise<void> | null = null;
export function loadEnglish(): Promise<void> {
  loading ??= import("../i18n/en").then((m) => { dicts.en = m.en; }).catch((e) => { loading = null; throw e; });
  return loading;
}
