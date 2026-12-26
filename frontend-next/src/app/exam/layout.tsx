import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ExamShell } from "@/app/shells";
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default function Layout({ children }: { children: ReactNode }) { return <ExamShell>{children}</ExamShell>; }
