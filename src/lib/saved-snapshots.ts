/**
 * Saved matches survive leaving the live board.
 *
 * The server stores only the ids of saved matches. The board covers yesterday to
 * six days ahead, so a match saved last week would otherwise show as a bare id.
 * This keeps the last-seen fixture for each saved id on the device; opening it
 * re-fetches the live detail, so it is still current.
 */

import type { Fixture } from "./football/types";

const KEY = "scraypr.matchSnapshots.v1";
const MAX = 80;

function read(): Record<string, Fixture> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, Fixture>) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function rememberMatches(list: Fixture[]): void {
  if (!list.length || typeof window === "undefined") return;
  const all = read();
  for (const f of list) all[f.id] = f;
  const keys = Object.keys(all);
  if (keys.length > MAX) {
    keys
      .sort((a, b) => (all[a].kickoff < all[b].kickoff ? -1 : 1))
      .slice(0, keys.length - MAX)
      .forEach((k) => delete all[k]);
  }
  try {
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable */
  }
}

export function recallMatch(id: string): Fixture | undefined {
  return read()[id];
}
