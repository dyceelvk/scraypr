"use client";

import React from "react";

interface SportykitLogoProps {
  size?: number;
  showWordmark?: boolean;
  wordmarkSize?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

export function SportykitLogo({
  size = 44,
  showWordmark = false,
  wordmarkSize = "md",
  className = "",
}: SportykitLogoProps) {
  const textSizeClasses = {
    sm: "text-lg tracking-tight",
    md: "text-xl tracking-tight",
    lg: "text-3xl tracking-tight",
    xl: "text-4xl tracking-tight",
  }[wordmarkSize];

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <img
        src="/scraypr-logo.svg"
        alt="Sportykit Official Logo"
        width={size}
        height={size}
        style={{ width: size, height: size, aspectRatio: "1 / 1" }}
        className="object-contain shrink-0 drop-shadow-[0_4px_14px_rgba(59,130,246,0.45)]"
      />
      {showWordmark && (
        <span className={`font-extrabold text-white ${textSizeClasses}`}>
          Sportykit
        </span>
      )}
    </div>
  );
}

export type TeamCode =
  | "MUN"
  | "ARS"
  | "CHE"
  | "LIV"
  | "MCI"
  | "TOT"
  | "BAY"
  | "BVB"
  | "RMA"
  | "BAR"
  | "INT"
  | "MIL"
  | "PSG"
  | "JUV";

import CREST_IMAGES from "@/lib/crests.json";

/**
 * Real club crests.
 *
 * The crest images themselves live in Cloudflare R2 (uploaded once from
 * Wikimedia Commons' canonical crest files) and are served through the app's
 * media proxy. Anything without a crest falls back to the drawn SVG below, so
 * the UI never shows a broken image.
 */
const CRESTS: Record<string, string> = CREST_IMAGES as Record<string, string>;

/** Club codes -> the name the crest proxy resolves on Wikipedia. */
const CLUB_NAMES: Record<string, string> = {
  MUN: "Manchester United F.C.",
  ARS: "Arsenal F.C.",
  CHE: "Chelsea F.C.",
  LIV: "Liverpool F.C.",
  MCI: "Manchester City F.C.",
  TOT: "Tottenham Hotspur F.C.",
  BAY: "FC Bayern Munich",
  BVB: "Borussia Dortmund",
  RMA: "Real Madrid CF",
  BAR: "FC Barcelona",
  INT: "Inter Milan",
  MIL: "AC Milan",
  JUV: "Juventus FC",
  PSG: "Paris Saint-Germain F.C.",
};

/**
 * A crest URL that always resolves: the bundled file when we ship it, and the
 * live crest proxy (which swaps in the club's real badge) when we do not. The
 * `onError` swap below covers a bundle that is missing a file at runtime, so a
 * club never renders as a blank or broken badge.
 */
function crestSources(code: string): string[] {
  const key = code.toUpperCase();
  const out: string[] = [];
  if (CRESTS[key]) out.push(CRESTS[key]);
  const name = CLUB_NAMES[key];
  if (name) out.push(`/api/crest/${encodeURIComponent(name)}`);
  return out;
}

export function TeamCrest({
  code,
  size = 44,
  className = "",
}: {
  code: TeamCode | string;
  size?: number;
  className?: string;
}) {
  const s = size;
  const sources = crestSources(String(code));
  const [attempt, setAttempt] = React.useState(0);
  const src = sources[attempt];
  const real = Boolean(src);

  if (real) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={src}
        src={src}
        alt=""
        width={s}
        height={s}
        loading="lazy"
        onError={() => setAttempt((a) => (a < sources.length - 1 ? a + 1 : a))}
        style={{ width: s, height: s }}
        className={`shrink-0 object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)] ${className}`}
      />
    );
  }

  switch (code) {
    case "MUN": // Manchester United — Red & Gold ornate shield
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 64 64"
          fill="none"
          className={`shrink-0 drop-shadow-[0_4px_10px_rgba(220,38,38,0.35)] ${className}`}
          aria-label="Man United Crest"
        >
          <circle cx="32" cy="32" r="29" fill="#991B1B" stroke="#FBBF24" strokeWidth="2.5" />
          <path
            d="M18 16H46V33C46 43 32 50 32 50C32 50 18 43 18 33V16Z"
            fill="#DC2626"
            stroke="#FDE047"
            strokeWidth="2.5"
          />
          <rect x="20" y="18" width="24" height="7" fill="#FACC15" />
          <path d="M23 22H41" stroke="#991B1B" strokeWidth="2" strokeLinecap="round" />
          {/* Stylized golden emblem center */}
          <circle cx="32" cy="34" r="6.5" fill="#FDE047" />
          <path d="M29 34L32 29L35 34L32 39L29 34Z" fill="#B91C1C" />
          <path
            d="M13 24C15 20 18 18 20 18M51 24C49 20 46 18 44 18"
            stroke="#FDE047"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    case "ARS": // Arsenal — Classic Red & White Shield with Gold outline & Cannon
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 64 64"
          fill="none"
          className={`shrink-0 drop-shadow-[0_4px_10px_rgba(239,68,68,0.35)] ${className}`}
          aria-label="Arsenal Crest"
        >
          <path
            d="M12 10H52V32C52 46 32 56 32 56C32 56 12 46 12 32V10Z"
            fill="#DC2626"
            stroke="#FBBF24"
            strokeWidth="3"
          />
          <path
            d="M16 14H48V31C48 42.5 32 51 32 51V14Z"
            fill="#B91C1C"
          />
          <rect x="15" y="15" width="34" height="8" rx="2" fill="#FFFFFF" />
          <text
            x="32"
            y="21"
            textAnchor="middle"
            fill="#991B1B"
            fontSize="6.5"
            fontWeight="900"
            fontFamily="sans-serif"
          >
            ARSENAL
          </text>
          {/* Gold cannon */}
          <path d="M20 35L44 31L45 34L21 38Z" fill="#FDE047" />
          <circle cx="27" cy="38" r="4.5" fill="#FACC15" stroke="#78350F" strokeWidth="1.5" />
          <circle cx="36" cy="37" r="3.2" fill="#FACC15" stroke="#78350F" strokeWidth="1.2" />
        </svg>
      );

    case "CHE": // Chelsea — Royal Blue Circle with White/Gold Ring & Lion
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 64 64"
          fill="none"
          className={`shrink-0 drop-shadow-[0_4px_10px_rgba(37,99,235,0.4)] ${className}`}
          aria-label="Chelsea Crest"
        >
          <circle cx="32" cy="32" r="28" fill="var(--sf-accent)" stroke="#FBBF24" strokeWidth="3" />
          <circle cx="32" cy="32" r="21" fill="var(--sf-ink)" stroke="var(--sf-accent)" strokeWidth="2" />
          <circle cx="32" cy="32" r="15" fill="#FFFFFF" />
          {/* Blue lion rampant silhouette */}
          <path
            d="M28 40V27L33 23L37 26L34 31H38L35 40H28Z"
            fill="var(--sf-accent)"
          />
          <line x1="36" y1="21" x2="36" y2="42" stroke="#DC2626" strokeWidth="2" />
          <circle cx="14" cy="32" r="2" fill="#DC2626" />
          <circle cx="50" cy="32" r="2" fill="#DC2626" />
        </svg>
      );

    case "LIV": // Liverpool — Red Shield with Teal Crown Banner & White/Gold Liverbird
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 64 64"
          fill="none"
          className={`shrink-0 drop-shadow-[0_4px_10px_rgba(220,38,38,0.35)] ${className}`}
          aria-label="Liverpool Crest"
        >
          <path
            d="M14 14H50V34C50 46 32 55 32 55C32 55 14 46 14 34V14Z"
            fill="#DC2626"
            stroke="#FDE047"
            strokeWidth="2.5"
          />
          <rect x="16" y="10" width="32" height="7" rx="2" fill="#0D9488" stroke="#FDE047" strokeWidth="1.5" />
          <path
            d="M32 22C27 25 25 31 28 36L25 42H39L36 36C39 31 37 25 32 22Z"
            fill="#FEF08A"
          />
          <text x="32" y="49" textAnchor="middle" fill="#FEF08A" fontSize="6.5" fontWeight="800">
            L.F.C.
          </text>
        </svg>
      );

    case "MCI": // Man City — Sky Blue & White Circular Crest with Gold Ship
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 64 64"
          fill="none"
          className={`shrink-0 drop-shadow-[0_4px_10px_rgba(56,189,248,0.4)] ${className}`}
          aria-label="Man City Crest"
        >
          <circle cx="32" cy="32" r="28" fill="#FFFFFF" stroke="var(--sf-accent)" strokeWidth="3" />
          <circle cx="32" cy="32" r="20" fill="var(--sf-accent)" stroke="var(--sf-accent)" strokeWidth="1.5" />
          <path d="M22 28H42L38 35H26L22 28Z" fill="#FACC15" />
          <circle cx="32" cy="41" r="3.5" fill="#DC2626" stroke="#FDE047" strokeWidth="1.2" />
        </svg>
      );

    case "TOT": // Tottenham — Sleek White/Navy Cockerel on Ball
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 64 64"
          fill="none"
          className={`shrink-0 drop-shadow-[0_4px_10px_rgba(148,163,184,0.35)] ${className}`}
          aria-label="Tottenham Crest"
        >
          <circle cx="32" cy="32" r="28" fill="var(--sf-panel)" stroke="var(--sf-ink)" strokeWidth="2.5" />
          <circle cx="32" cy="44" r="7" fill="#FFFFFF" stroke="var(--sf-muted)" strokeWidth="1.5" />
          <path
            d="M32 37V20C32 16 37 15 39 18C36 21 37 26 41 28C36 31 34 34 32 37Z"
            fill="#FFFFFF"
          />
          <path d="M27 25L32 22V32L27 25Z" fill="#CBD5E1" />
        </svg>
      );

    case "BAY": // Bayern Munich — Red Circle with Bavarian Blue & White Diamonds
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 64 64"
          fill="none"
          className={`shrink-0 drop-shadow-[0_4px_10px_rgba(220,38,38,0.4)] ${className}`}
          aria-label="Bayern Munich Crest"
        >
          <circle cx="32" cy="32" r="28" fill="#DC2626" stroke="#FFFFFF" strokeWidth="2.5" />
          <circle cx="32" cy="32" r="18" fill="var(--sf-accent)" stroke="#FFFFFF" strokeWidth="2" />
          {/* Bavarian diamond pattern */}
          <path d="M32 16L40 24L32 32L24 24L32 16Z" fill="#FFFFFF" />
          <path d="M32 32L40 40L32 48L24 40L32 32Z" fill="#FFFFFF" />
          <path d="M18 28L25 32L18 36V28Z" fill="#FFFFFF" />
          <path d="M46 28L39 32L46 36V28Z" fill="#FFFFFF" />
        </svg>
      );

    case "BVB": // Borussia Dortmund — Bright Yellow Circle with Bold Black BVB 09
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 64 64"
          fill="none"
          className={`shrink-0 drop-shadow-[0_4px_10px_rgba(250,204,21,0.4)] ${className}`}
          aria-label="Borussia Dortmund Crest"
        >
          <circle cx="32" cy="32" r="28" fill="#FACC15" stroke="var(--sf-panel)" strokeWidth="3" />
          <circle cx="32" cy="32" r="24" stroke="var(--sf-panel)" strokeWidth="1.5" />
          <text
            x="32"
            y="31"
            textAnchor="middle"
            fill="var(--sf-panel)"
            fontSize="13.5"
            fontWeight="900"
            fontFamily="sans-serif"
          >
            BVB
          </text>
          <text
            x="32"
            y="45"
            textAnchor="middle"
            fill="var(--sf-panel)"
            fontSize="11"
            fontWeight="900"
            fontFamily="sans-serif"
          >
            09
          </text>
        </svg>
      );

    case "RMA": // Real Madrid — Gold & White Royal Crown Circle with Diagonal Band
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 64 64"
          fill="none"
          className={`shrink-0 drop-shadow-[0_4px_10px_rgba(250,204,21,0.4)] ${className}`}
          aria-label="Real Madrid Crest"
        >
          <path d="M22 14L26 8L32 12L38 8L42 14H22Z" fill="#FACC15" stroke="#DC2626" strokeWidth="1.2" />
          <circle cx="32" cy="36" r="22" fill="#FFFFFF" stroke="#FACC15" strokeWidth="3.5" />
          <path d="M18 24L46 48" stroke="var(--sf-accent)" strokeWidth="5" strokeLinecap="round" />
          <text
            x="32"
            y="41"
            textAnchor="middle"
            fill="#D97706"
            fontSize="15"
            fontWeight="900"
            fontFamily="serif"
          >
            MCF
          </text>
        </svg>
      );

    case "BAR": // FC Barcelona — Gold Shield with Blaugrana Stripes
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 64 64"
          fill="none"
          className={`shrink-0 drop-shadow-[0_4px_10px_rgba(185,28,28,0.4)] ${className}`}
          aria-label="FC Barcelona Crest"
        >
          <path
            d="M14 12H50V32C50 46 32 56 32 56C32 56 14 46 14 32V12Z"
            fill="var(--sf-accent)"
            stroke="#FACC15"
            strokeWidth="3"
          />
          <rect x="16" y="14" width="16" height="12" fill="#FFFFFF" />
          <path d="M24 14V26M16 20H32" stroke="#DC2626" strokeWidth="3" />
          <rect x="32" y="14" width="16" height="12" fill="#FACC15" />
          <rect x="16" y="26" width="32" height="5" fill="#FDE047" />
          <path d="M24 31V50M32 31V53M40 31V50" stroke="#B91C1C" strokeWidth="5" />
        </svg>
      );

    default:
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 64 64"
          fill="none"
          className={`shrink-0 ${className}`}
        >
          <circle cx="32" cy="32" r="28" fill="var(--sf-raise)" stroke="var(--sf-accent)" strokeWidth="2.5" />
          <text
            x="32"
            y="36"
            textAnchor="middle"
            fill="var(--sf-ink)"
            fontSize="13"
            fontWeight="800"
          >
            {String(code).slice(0, 3).toUpperCase()}
          </text>
        </svg>
      );
  }
}

export type LeagueId =
  | "premier-league"
  | "laliga"
  | "serie-a"
  | "bundesliga"
  | "ligue-1"
  | "ucl"
  | "uel";

export function LeagueBadge({
  leagueId,
  size = 40,
  className = "",
}: {
  leagueId: LeagueId | string;
  size?: number;
  className?: string;
}) {
  const s = size;

  switch (leagueId) {
    case "premier-league":
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 56 56"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-label="Premier League Badge"
        >
          <circle cx="28" cy="28" r="25" fill="var(--sf-accent)" stroke="var(--sf-accent)" strokeWidth="2" />
          {/* Crown */}
          <path d="M19 19L23 14L28 18L33 14L37 19H19Z" fill="#FFFFFF" />
          {/* Lion face emblem */}
          <circle cx="28" cy="31" r="9.5" fill="#FFFFFF" />
          <circle cx="25" cy="29" r="1.5" fill="var(--sf-accent)" />
          <circle cx="31" cy="29" r="1.5" fill="var(--sf-accent)" />
          <path d="M25 34C27 36 29 36 31 34" stroke="var(--sf-accent)" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case "laliga":
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 56 56"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-label="LaLiga Badge"
        >
          <circle cx="28" cy="28" r="25" fill="var(--sf-raise)" stroke="#FB7185" strokeWidth="2" />
          {/* Colorful wheel segments + LL coral mark */}
          <circle cx="28" cy="28" r="16" stroke="#EF4444" strokeWidth="5" strokeDasharray="16 8" />
          <circle cx="28" cy="28" r="16" stroke="#FACC15" strokeWidth="5" strokeDasharray="12 20" strokeDashoffset="8" />
          <circle cx="28" cy="28" r="16" stroke="#22C55E" strokeWidth="5" strokeDasharray="10 24" strokeDashoffset="22" />
          <circle cx="28" cy="28" r="7" fill="#FF4B44" />
        </svg>
      );

    case "serie-a":
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 56 56"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-label="Serie A Badge"
        >
          <path d="M28 6L48 18V40L28 50L8 40V18L28 6Z" fill="var(--sf-accent)" stroke="var(--sf-accent)" strokeWidth="2" />
          <path d="M28 13L41 39H33L28 27L23 39H15L28 13Z" fill="#FFFFFF" />
          <path d="M22 36H34" stroke="#FACC15" strokeWidth="3" />
        </svg>
      );

    case "bundesliga":
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 56 56"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-label="Bundesliga Badge"
        >
          <rect x="6" y="6" width="44" height="44" rx="12" fill="#DC2626" stroke="#FCA5A5" strokeWidth="2" />
          {/* Dynamic player kicking silhouette */}
          <circle cx="34" cy="17" r="3.5" fill="#FFFFFF" />
          <path
            d="M17 35C22 31 27 26 32 23L39 28M27 28L22 41M28 29L38 37"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx="41" cy="19" r="2.2" fill="#FFFFFF" />
        </svg>
      );

    case "ligue-1":
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 56 56"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-label="Ligue 1 Badge"
        >
          <circle cx="28" cy="28" r="25" fill="var(--sf-panel)" stroke="#FACC15" strokeWidth="2" />
          <path
            d="M28 11L43 20V36L28 45L13 36V20L28 11Z"
            fill="#FACC15"
          />
          <circle cx="28" cy="28" r="7" fill="var(--sf-panel)" />
          <circle cx="28" cy="28" r="3" fill="#FACC15" />
        </svg>
      );

    case "ucl":
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 56 56"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-label="UEFA Champions League Badge"
        >
          <circle cx="28" cy="28" r="25" fill="var(--sf-panel)" stroke="var(--sf-accent)" strokeWidth="2" />
          <circle cx="28" cy="28" r="16" stroke="#FFFFFF" strokeWidth="1.8" strokeDasharray="5 3" />
          <path d="M28 14L30 21L37 21L31 25L33 32L28 28L23 32L25 25L19 21L26 21L28 14Z" fill="#FFFFFF" />
        </svg>
      );

    default:
      return (
        <svg width={s} height={s} viewBox="0 0 56 56" fill="none" className={`shrink-0 ${className}`}>
          <circle cx="28" cy="28" r="25" fill="var(--sf-raise)" stroke="var(--sf-accent)" strokeWidth="2" />
          <circle cx="28" cy="28" r="10" stroke="var(--sf-accent)" strokeWidth="2" />
        </svg>
      );
  }
}
