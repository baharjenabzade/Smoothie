"use client";
import View from "@/legacy/pages/Recovery";
import { GuestOnly } from "@/legacy/lib/auth-gates";
export default function Screen() { return <GuestOnly><View mode="forgot" /></GuestOnly>; }
