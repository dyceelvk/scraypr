"use client";

/**
 * Competition marks for the Fixtures capsules.
 *
 * The stored competition crests are dark wordmarks (purple ink on transparent),
 * which disappear against the navy capsule — and at 22 px a wordmark is
 * illegible anyway. These are small drawn marks in the mockup's own style: a
 * crown for the Premier League, a segmented ball for LaLiga, the A for Serie A,
 * the red roundel for the Bundesliga, L1 for Ligue 1 and a starball for the UCL.
 *
 * They identify the competition only; no club badge in the app is drawn this way.
 */

const SERIE_A_BLUE = "var(--sf-accent)";
const BUNDES_RED = "#D20515";

export function LeagueMark({ leagueId, size = 22 }: { leagueId: string; size?: number }) {
  const s = size;
  switch (leagueId) {
    case "premier-league":
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M3.5 8.2 6 12.6 8.6 6.2 12 12.2 15.4 6.2 18 12.6 20.5 8.2 19.4 16.2c-.1.6-.6 1-1.2 1H5.8c-.6 0-1.1-.4-1.2-1L3.5 8.2Z"
            fill="#fff"
          />
          <circle cx="12" cy="4" r="1.4" fill="#fff" />
        </svg>
      );
    case "laliga":
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#12B886" />
          <path d="M12 2a10 10 0 0 1 8.7 5H12V2Z" fill="#FF4D6D" />
          <path d="M20.7 7a10 10 0 0 1-8.7 15V7h8.7Z" fill="var(--sf-accent)" />
          <path d="M12 22A10 10 0 0 1 3.3 7H12v15Z" fill="#FACC15" />
          <circle cx="12" cy="12" r="3.4" fill="var(--sf-shell)" />
        </svg>
      );
    case "serie-a":
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5" fill={SERIE_A_BLUE} />
          <path
            d="M6.4 18 11 6h2l4.6 12h-2.2l-.9-2.5H9.5L8.6 18H6.4Zm3.8-4.3h3.6L12 8.6l-1.8 5.1Z"
            fill="#fff"
          />
          <circle cx="18.6" cy="6.4" r="1.5" fill="var(--sf-accent)" />
        </svg>
      );
    case "bundesliga":
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="2" y="3" width="20" height="18" rx="4" fill={BUNDES_RED} />
          <circle cx="13.2" cy="8" r="2.1" fill="#fff" />
          <path
            d="M9 15.6 12.2 11l1.6 2.1 2.4-1.2-1 4.9H9Z"
            fill="#fff"
          />
        </svg>
      );
    case "ligue-1":
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="2" y="3" width="20" height="18" rx="4" fill="var(--sf-shell)" />
          <path d="M6 6h2.6v9.4h3.2V18H6V6Z" fill="#D6F94A" />
          <text
            x="14.4"
            y="17.4"
            fill="#D6F94A"
            fontSize="10.5"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            1
          </text>
        </svg>
      );
    case "ucl":
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="var(--sf-shell)" stroke="#fff" strokeWidth="1.6" />
          <circle cx="12" cy="7.4" r="1.5" fill="#fff" />
          <circle cx="16.4" cy="10.6" r="1.5" fill="#fff" />
          <circle cx="14.7" cy="15.7" r="1.5" fill="#fff" />
          <circle cx="9.3" cy="15.7" r="1.5" fill="#fff" />
          <circle cx="7.6" cy="10.6" r="1.5" fill="#fff" />
        </svg>
      );
    default:
      return (
        <span
          className="rounded-full bg-white/15 flex items-center justify-center text-white"
          style={{ width: s, height: s, fontSize: s * 0.5 }}
        >
          <svg viewBox="0 0 24 24" width={s * 0.6} height={s * 0.6} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" />
            <path d="M8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3" />
            <path d="M12 13v4M9 20h6M10 17h4" />
          </svg>
        </span>
      );
  }
}
