/**
 * Team crest URLs.
 *
 * The feed's own logos are 500 px PNGs (~25 KB each). The same CDN resizes on
 * request, so a 96 px crest is ~6 KB — 120 crests on a fixtures page is 0.7 MB
 * instead of 3 MB, which matters on a mobile connection.
 */

const COMBINER = "https://a.espncdn.com/combiner/i";

/** `path` is `FixtureTeam.logo` (e.g. "soccer/500/359.png"). `px` is the CSS size; 2x is requested. */
export function teamLogoUrl(
  path: string | null | undefined,
  px = 48,
  variant: "dark" | "default" = "dark"
): string | null {
  if (!path || !/^[a-z0-9._/-]+$/i.test(path)) return null;
  const size = Math.min(500, Math.max(32, Math.round(px * 2)));
  // The app is dark. The feed publishes a "-dark" variant of every crest (identical
  // when the crest already reads on dark; light/white where it does not — e.g. Spurs'
  // navy crest vanishes on a navy background without it).
  const file = variant === "dark" ? path.replace("/500/", "/500-dark/") : path;
  return `${COMBINER}?img=/i/teamlogos/${file}&w=${size}&h=${size}`;
}
