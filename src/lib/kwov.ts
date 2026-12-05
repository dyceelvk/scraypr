/**
 * Kwov is the browser built into Sportykit. Tabs, history and a start page live
 * here; the agent uses the same search feed so its reading matches yours.
 */
export type KwovTab = {
  id: string;
  title: string;
  url: string;
  /** Reader text, kept so a tab survives a reload without re-fetching. */
  text?: string;
  favicon?: string;
  loading?: boolean;
  error?: string;
  readAt?: number;
};

export const KWOV_HOME = "kwov://home";

/** Turn whatever someone typed into something fetchable. */
export function normaliseUrl(input: string): string {
  const raw = input.trim();
  if (!raw) return KWOV_HOME;
  if (raw.startsWith("kwov://")) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  // Looks like a host: has a dot and no spaces.
  if (/^[^\s]+\.[a-z]{2,}([\/?#].*)?$/i.test(raw)) return `https://${raw}`;
  return `${KWOV_HOME}?q=${encodeURIComponent(raw)}`;
}

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "kwov";
  }
}

export function titleOf(url: string) {
  if (url === KWOV_HOME) return "New tab";
  if (url.startsWith(KWOV_HOME)) return "Search";
  return hostOf(url);
}

/** A short, readable slug for a tab strip. */
export function shorten(text: string, max = 22) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}
