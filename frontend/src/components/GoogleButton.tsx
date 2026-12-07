import { useEffect, useRef } from "react";
import { usePrefs } from "../lib/prefs";

// The few parts of Google Identity Services this page uses.
interface Gsi {
  accounts: { id: {
    initialize: (o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: "popup" }) => void;
    renderButton: (el: HTMLElement, o: Record<string, string | number>) => void;
  } };
}
declare global { interface Window { google?: Gsi } }

let loading: Promise<Gsi> | null = null;
function loadGsi(): Promise<Gsi> {
  loading ??= new Promise<Gsi>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => (window.google ? resolve(window.google) : reject(new Error("gsi")));
    s.onerror = () => { loading = null; reject(new Error("gsi")); };
    document.head.appendChild(s);
  });
  return loading;
}

/** Google's own "Sign in with Google" button. Google's script loads only on pages that show it. */
export function GoogleButton({ clientId, register, onCredential }: {
  clientId: string; register?: boolean; onCredential: (credential: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(onCredential);
  cb.current = onCredential;
  const { lang, theme } = usePrefs();

  useEffect(() => {
    let alive = true;
    loadGsi().then((g) => {
      if (!alive || !box.current) return;
      g.accounts.id.initialize({ client_id: clientId, ux_mode: "popup", callback: (r) => cb.current(r.credential) });
      box.current.replaceChildren();
      g.accounts.id.renderButton(box.current, {
        type: "standard", size: "large", shape: "pill", text: register ? "signup_with" : "signin_with",
        theme: theme === "dark" ? "filled_black" : "outline", locale: lang,
        width: Math.min(400, box.current.clientWidth || 320),
      });
    }).catch(() => { /* blocked or offline: the email form still works */ });
    return () => { alive = false; };
  }, [clientId, register, lang, theme]);

  return <div ref={box} className="google-btn" />;
}
