import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/young-serif/latin-400.css";
import "@fontsource-variable/onest/wght.css";
import "@fontsource-variable/vazirmatn/wght.css";
import "@/legacy/styles/tokens.css";
import "@/legacy/styles/base.css";
import "@/legacy/styles/components.css";
import Providers from "./providers";

export const metadata: Metadata = {
  title: { default: "Smoothie - IELTS Speaking, Writing and exam practice", template: "%s | Smoothie" },
  description: "Practise IELTS Speaking with AI feedback, get Writing Task 1 and 2 marked on the four official criteria, and sit full Listening, Reading and Writing exams.",
  icons: { icon: "/favicon.png", apple: "/apple-touch-icon.png" },
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#FAF8FF" }, { media: "(prefers-color-scheme: dark)", color: "#141127" }] };

const preferenceScript = `(function(){try{var p=JSON.parse(localStorage.getItem("smoothie:prefs")||"{}");var dark=p.theme?p.theme==="dark":matchMedia("(prefers-color-scheme: dark)").matches;var el=document.documentElement;el.dataset.theme=dark?"dark":"light";if(p.lang==="en"){el.lang="en";el.dir="ltr";}}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="fa" dir="rtl" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: preferenceScript }} /></head><body><Providers>{children}</Providers></body></html>;
}
