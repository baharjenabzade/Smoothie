"use client";
import dynamic from "next/dynamic";
import { PageSkeleton } from "@/legacy/components/ui";
const View = dynamic(() => import("@/legacy/app/Plans"), { ssr: false, loading: () => <PageSkeleton /> });
export default function Page() { return <View />; }
