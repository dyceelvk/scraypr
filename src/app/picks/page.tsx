import type { Metadata } from "next";
import { ScrayprApp } from "@/components/ScrayprApp";

/** /picks — the AI picks board, on its own address. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "AI Picks · Scraypr" };

export default function Page() {
  return <ScrayprApp initialScreen="aipicks" />;
}
