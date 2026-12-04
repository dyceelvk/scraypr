"use client";

import React from "react";
import type { Fixture } from "@/lib/football/types";

/**
 * Match status at a glance.
 *   live       red, pulsing dot, the minute ("56'")
 *   halftime   amber "HT"
 *   finished   slate "FT" / "AET" / "FT-Pens"
 *   postponed / cancelled / suspended   amber or red words
 * Nothing is rendered for a match that has not started — its time is shown by the card.
 */
export function StatusChip({
  fixture,
  size = "sm",
}: {
  fixture: Pick<Fixture, "status" | "clock">;
  size?: "sm" | "md";
}) {
  const pad = size === "md" ? "px-2.5 py-1 text-[12px]" : "px-2 py-0.5 text-[10.5px]";
  const base = `inline-flex items-center gap-1.5 rounded-full font-extrabold uppercase tracking-wide ${pad}`;

  switch (fixture.status) {
    case "live":
      return (
        <span className={`${base} bg-red-500/15 text-red-300 border border-red-400/40`} aria-label={`Live, ${fixture.clock}`}>
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-400" />
          </span>
          {fixture.clock || "Live"}
        </span>
      );
    case "halftime":
      return <span className={`${base} bg-amber-400/15 text-amber-200 border border-amber-300/40`}>HT</span>;
    case "finished":
      return <span className={`${base} bg-white/10 text-slate-200 border border-white/15`}>{fixture.clock || "FT"}</span>;
    case "postponed":
    case "suspended":
      return <span className={`${base} bg-amber-400/15 text-amber-200 border border-amber-300/40`}>{fixture.clock}</span>;
    case "cancelled":
      return <span className={`${base} bg-red-500/15 text-red-300 border border-red-400/40`}>{fixture.clock}</span>;
    default:
      return null;
  }
}
