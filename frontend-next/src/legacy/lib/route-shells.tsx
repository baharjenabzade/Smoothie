"use client";
import type { ReactNode } from "react";
import AppLayout from "../app/AppLayout";
import { RequireAuth } from "./auth-gates";
export function PrivateFrame({ children }: { children: ReactNode }) { return <RequireAuth><AppLayout>{children}</AppLayout></RequireAuth>; }
export function ExamFrame({ children }: { children: ReactNode }) { return <RequireAuth>{children}</RequireAuth>; }
