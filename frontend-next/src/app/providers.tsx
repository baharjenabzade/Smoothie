"use client";
import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PrefsProvider } from "@/legacy/lib/prefs";
import { AuthProvider } from "@/legacy/lib/auth";
import { ToastProvider } from "@/legacy/components/ui";
export default function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false } } }));
  return <QueryClientProvider client={queryClient}><PrefsProvider><AuthProvider><ToastProvider>{children}</ToastProvider></AuthProvider></PrefsProvider></QueryClientProvider>;
}
