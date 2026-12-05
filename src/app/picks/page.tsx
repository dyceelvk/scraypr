import type { Metadata } from "next";
import { SportykitApp } from "@/components/SportykitApp";

/** /picks — the AI picks board, on its own address. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "AI Picks · Sportykit" };

export default function Page() {
  return <SportykitApp initialScreen="aipicks" />;
}
