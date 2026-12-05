"use client";

import React, { useEffect, useState } from "react";
import { teamLogoUrl } from "@/lib/football/crest";
import type { FixtureTeam } from "@/lib/football/types";

/**
 * Clubs the feed has no dark-mode crest for. Remembered on the device so the missing
 * variant is requested at most once, ever.
 */
const NO_DARK_KEY = "scraypr.noDarkCrests.v1";
const NO_DARK = new Set<string>(
  (() => {
    try {
      return typeof window === "undefined" ? [] : (JSON.parse(window.localStorage.getItem(NO_DARK_KEY) ?? "[]") as string[]);
    } catch {
      return [];
    }
  })()
);

function rememberNoDark(path: string): void {
  if (NO_DARK.has(path)) return;
  NO_DARK.add(path);
  try {
    window.localStorage.setItem(NO_DARK_KEY, JSON.stringify([...NO_DARK].slice(-400)));
  } catch {
    /* storage unavailable — it is only a request-saving hint */
  }
}

/* One observer, many crests: the dark-crest variant is only requested on a dark
   ground, where a white crest is what you want. On light it would be invisible. */
const themeSubs = new Set<() => void>();
let themeObserved = false;

function subscribeTheme(fn: () => void): () => void {
  themeSubs.add(fn);
  if (!themeObserved && typeof MutationObserver !== "undefined") {
    themeObserved = true;
    new MutationObserver(() => themeSubs.forEach((f) => f())).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
  }
  return () => {
    themeSubs.delete(fn);
  };
}

function isDarkNow(): boolean {
  if (typeof document === "undefined") return true;
  return document.documentElement.dataset.theme !== "light";
}

function useIsDark(): boolean {
  const [dark, setDark] = useState(isDarkNow);
  useEffect(() => {
    setDark(isDarkNow());
    return subscribeTheme(() => setDark(isDarkNow()));
  }, []);
  return dark;
}

/**
 * A club crest from the data feed, on a dark UI:
 *   1. the dark-mode crest (white/light where the regular one would vanish),
 *   2. else the regular crest,
 *   3. else the club's three-letter code on a plain badge — an honest placeholder,
 *      never a drawn imitation of someone's real crest.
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
  // 0 = dark crest, 1 = regular crest, 2 = initials
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const dark = useIsDark();
  const start = !dark || (team.logo && NO_DARK.has(team.logo)) ? 1 : 0;
  const level = Math.max(stage, start) as 0 | 1 | 2;
  const url = level === 2 ? null : teamLogoUrl(team.logo, size, level === 0 ? "dark" : "default");

  if (!url) {
    return (
      <span
        role="img"
        aria-label={team.name}
        style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.27)) }}
        className={`shrink-0 inline-flex items-center justify-center rounded-md border border-[var(--sf-line)] bg-[var(--sf-field)] font-semibold tracking-tight text-[var(--sf-muted)] ${className}`}
      >
        {team.abbr.slice(0, 3)}
      </span>
    );
  }

  return (
    <span
      style={{ width: size + 8, height: size + 8 }}
      className={`inline-flex shrink-0 items-center justify-center rounded-md border border-[var(--sf-line)] bg-[var(--sf-field)] ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
      key={url}
      src={url}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (level === 0 && team.logo) rememberNoDark(team.logo);
        setStage(level === 0 ? 1 : 2);
      }}
      style={{ width: size, height: size }}
      className="shrink-0 object-contain"
    />
    </span>
  );
}
