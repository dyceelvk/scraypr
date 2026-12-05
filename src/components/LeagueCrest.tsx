"use client";

import React, { useState } from "react";
import { LeagueBadge, LeagueId } from "./SportykitGraphics";
import { R2Image, r2Src } from "./R2Image";

/**
 * Competition crest chip.
 *
 * Real competition marks live in R2 under `art/leagues/<id>.png`; when one is
 * missing we fall back to the drawn `LeagueBadge`, so a pill is never empty.
 */
const LEAGUE_CRESTS: Record<string, string> = {
  "premier-league": "/media/scraypr/art/leagues/premier-league.png",
  laliga: "/media/scraypr/art/leagues/laliga.png",
  "serie-a": "/media/scraypr/art/leagues/serie-a.png",
  bundesliga: "/media/scraypr/art/leagues/bundesliga.png",
  "ligue-1": "/media/scraypr/art/leagues/ligue-1.png",
  ucl: "/media/scraypr/art/leagues/ucl.png",
};

export function LeagueCrest({
  leagueId,
  size = 18,
  className = "",
}: {
  leagueId: LeagueId | string;
  size?: number;
  className?: string;
}) {
  const src = LEAGUE_CRESTS[String(leagueId)];
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={r2Src(src)}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        onError={() => setFailed(true)}
        className={`shrink-0 object-contain ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  return <LeagueBadge leagueId={leagueId} size={size} className={className} />;
}
