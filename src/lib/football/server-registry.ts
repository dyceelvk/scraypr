/**
 * Server-side counterpart of the client's fixture registry.
 *
 * Slip analysis looks matches up in a registry (see src/lib/match-registry.ts). In
 * the browser the live provider fills it; on the server nothing does, so any route
 * that prices a slip must call `ensureFixtureRegistry()` first. It reuses the cached
 * board, so this costs one in-memory lookup almost every time.
 *
 * The server prices selections from ITS OWN view of the feed — never from numbers
 * the client sends — so a saved slip cannot be tampered with in the browser.
 */

import { registerFixtures } from "../match-registry";
import { getBoard } from "./board";

let loadedAt = 0;
let inflight: Promise<void> | null = null;

export async function ensureFixtureRegistry(maxAgeMs = 20_000): Promise<void> {
  if (Date.now() - loadedAt < maxAgeMs) return;
  inflight ??= (async () => {
    try {
      const board = await getBoard();
      if (board.fixtures.length) {
        registerFixtures(board.fixtures);
        loadedAt = Date.now();
      }
    } catch (error) {
      // Keep whatever is already registered; analysis degrades to "match not found".
      console.error("fixture registry refresh failed:", error instanceof Error ? error.message : error);
    } finally {
      inflight = null;
    }
  })();
  await inflight;
}
