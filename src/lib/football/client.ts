/**
 * Fixture helpers shared by every screen: timezone-aware day buckets, status
 * wording, countdowns. Pure functions — safe on server and client.
 *
 * Days are the USER's days: a 23:30 kick-off in Lagos is "today" in Lagos even
 * though it is already tomorrow in Tokyo. Nothing here hard-codes a timezone.
 */

import type { Fixture } from "./types";

export function userTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Lagos";
  } catch {
    return "Africa/Lagos";
  }
}

const dtfCache = new Map<string, Intl.DateTimeFormat>();
function dtf(key: string, tz: string, opts: Intl.DateTimeFormatOptions, locale = "en-GB"): Intl.DateTimeFormat {
  const k = `${key}|${tz}|${locale}`;
  let f = dtfCache.get(k);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, { timeZone: tz, ...opts });
    dtfCache.set(k, f);
  }
  return f;
}

/** "2026-12-04" — the calendar day of `ms` in `tz`. */
export function localDayKey(ms: number, tz = userTimeZone()): string {
  return dtf("day", tz, { year: "numeric", month: "2-digit", day: "2-digit" }, "en-CA").format(ms);
}

/** Whole days between two calendar days (b − a). */
function dayDiff(aKey: string, bKey: string): number {
  return Math.round((Date.parse(`${bKey}T00:00:00Z`) - Date.parse(`${aKey}T00:00:00Z`)) / 86_400_000);
}

export type DayBucket = "past" | "yesterday" | "today" | "tomorrow" | "week" | "later";

export function dayBucket(iso: string, nowMs: number, tz = userTimeZone()): DayBucket {
  const diff = dayDiff(localDayKey(nowMs, tz), localDayKey(Date.parse(iso), tz));
  if (diff < -1) return "past";
  if (diff === -1) return "yesterday";
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff <= 6) return "week";
  return "later";
}

/** Day offset of a kick-off from the user's today (0 = today). */
export function dayOffset(iso: string, nowMs: number, tz = userTimeZone()): number {
  return dayDiff(localDayKey(nowMs, tz), localDayKey(Date.parse(iso), tz));
}

/** "20:00" — 24-hour, in the user's timezone. */
export function kickoffTime(iso: string, tz = userTimeZone()): string {
  return dtf("time", tz, { hour: "2-digit", minute: "2-digit", hour12: false }).format(Date.parse(iso));
}

/** "Fri 4 Dec". */
export function dayLabel(iso: string, tz = userTimeZone()): string {
  return dtf("daylabel", tz, { weekday: "short", day: "numeric", month: "short" }).format(Date.parse(iso));
}

/** "Friday 4 December" — group headers. */
export function longDayLabel(iso: string, tz = userTimeZone()): string {
  return dtf("longday", tz, { weekday: "long", day: "numeric", month: "long" }).format(Date.parse(iso));
}

/** Short zone name for display, e.g. "GMT+1". */
export function zoneLabel(tz = userTimeZone()): string {
  try {
    return (
      new Intl.DateTimeFormat("en-GB", { timeZone: tz, timeZoneName: "short" })
        .formatToParts(Date.now())
        .find((p) => p.type === "timeZoneName")?.value ?? tz
    );
  } catch {
    return tz;
  }
}

export const isLive = (f: Pick<Fixture, "status">) => f.status === "live" || f.status === "halftime";
export const hasStarted = (f: Pick<Fixture, "status">) =>
  f.status === "live" || f.status === "halftime" || f.status === "finished" || f.status === "suspended";

/** "in 42 min" / "in 1 h 05" when a scheduled match is under 3 hours away. */
export function countdown(f: Pick<Fixture, "status" | "kickoff">, nowMs: number): string | null {
  if (f.status !== "scheduled") return null;
  const ms = Date.parse(f.kickoff) - nowMs;
  if (ms <= 0 || ms > 3 * 3_600_000) return null;
  const mins = Math.round(ms / 60_000);
  if (mins < 60) return `in ${Math.max(1, mins)} min`;
  return `in ${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")}`;
}

/** "2 - 1", or "-" before kick-off. */
export function scoreText(f: Pick<Fixture, "home" | "away">): string {
  if (f.home.score === null || f.away.score === null) return "-";
  return `${f.home.score} - ${f.away.score}`;
}

/** Case-insensitive match across teams, league, venue. */
export function matchesQuery(f: Fixture, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return (
    f.home.name.toLowerCase().includes(s) ||
    f.away.name.toLowerCase().includes(s) ||
    f.home.short.toLowerCase().includes(s) ||
    f.away.short.toLowerCase().includes(s) ||
    f.home.abbr.toLowerCase() === s ||
    f.away.abbr.toLowerCase() === s ||
    f.league.name.toLowerCase().includes(s) ||
    (f.venue ?? "").toLowerCase().includes(s)
  );
}

/** "12 s ago" / "3 min ago". */
export function agoText(ms: number | null, nowMs: number): string {
  if (!ms) return "never";
  const s = Math.max(0, Math.round((nowMs - ms) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

/** "2026-03-01" → "1 Mar 2026" (a calendar date, not a moment — no timezone shift). */
export function plainDate(isoDate: string): string {
  const t = Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(t)) return isoDate;
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** "2026-11-29" → "29 Nov". */
export function plainDayMonth(isoDate: string): string {
  const t = Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(t)) return isoDate;
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}
