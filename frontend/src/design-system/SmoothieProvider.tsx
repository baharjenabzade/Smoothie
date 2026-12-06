import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { ToastProvider } from "../components/ui";
import { PrefsProvider } from "../lib/prefs";

/**
 * Root wrapper for every Smoothie component: provides the theme (light/dark) and language (en/fa, RTL)
 * preferences, toast notifications and a router (links render as real anchors). Without it, components
 * that read the language or theme throw, and links have no router.
 */
export function SmoothieProvider({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter>
      <PrefsProvider>
        <ToastProvider>{children}</ToastProvider>
      </PrefsProvider>
    </MemoryRouter>
  );
}
