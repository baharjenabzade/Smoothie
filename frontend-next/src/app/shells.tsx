"use client";
import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { Loader } from "@/legacy/components/Loader";
const loading = () => <div className="boot"><Loader /></div>;
const Private = dynamic(() => import("@/legacy/lib/route-shells").then(m => m.PrivateFrame), { ssr: false, loading });
const Exam = dynamic(() => import("@/legacy/lib/route-shells").then(m => m.ExamFrame), { ssr: false, loading });
export function PrivateShell({ children }: { children: ReactNode }) { return <Private>{children}</Private>; }
export function ExamShell({ children }: { children: ReactNode }) { return <Exam>{children}</Exam>; }
