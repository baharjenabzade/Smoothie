"use client";
import View from "@/legacy/pages/Auth";
import { GuestOnly } from "@/legacy/lib/auth-gates";
export default function Screen() { return <GuestOnly><View mode="register" /></GuestOnly>; }
