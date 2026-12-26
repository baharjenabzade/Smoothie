"use client";
import dynamic from "next/dynamic";
import { Loader } from "@/legacy/components/Loader";
const Screen = dynamic(() => import("./view"), { ssr: false, loading: () => <div className="boot"><Loader /></div> });
export default function Page() { return <Screen />; }
