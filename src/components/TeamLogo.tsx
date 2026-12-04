"use client";

import React, { useState } from "react";
import { teamLogoUrl } from "@/lib/football/crest";
import type { FixtureTeam } from "@/lib/football/types";

/**
 * A club crest from the data feed. When there is no crest (or it fails to load)
 * the club's three-letter code is shown on a plain badge — an honest placeholder,
 * never a drawn imitation of someone's real crest.
 */
export function TeamLogo({
  team,
  size = 40,
  className = "",
}: {
  team: Pick<FixtureTeam, "logo" | "abbr" | "name">;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const url = failed ? null : teamLogoUrl(team.logo, size);

  if (!url) {
    return (
      <span
        role="img"
        aria-label={team.name}
        style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.27)) }}
        className={`shrink-0 inline-flex items-center justify-center rounded-full border border-white/15 bg-[linear-gradient(145deg,#16244A,#0C1430)] font-extrabold tracking-tight text-slate-200 ${className}`}
      >
        {team.abbr.slice(0, 3)}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className={`shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${className}`}
    />
  );
}
