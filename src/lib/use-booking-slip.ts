"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { SelectionMarketId } from "@/lib/booking-slip";
import { VALID_MATCH_ID } from "@/lib/match-registry";
import {
  analyseSlip,
  SlipAnalysis,
  SlipSelectionAnalysis,
} from "@/lib/booking-analysis";

/**
 * Booking-slip state, shared between the slip screen, the match analysis screen
 * ("Add to slip"), the Home entry point and the bottom-navigation badge.
 *
 * The in-progress slip lives in a small external store backed by localStorage so
 * it survives a reload, and is read through `useSyncExternalStore` — the React-
 * sanctioned way to subscribe to an external source. That keeps server rendering
 * honest: the server snapshot is always an empty slip, so there is no hydration
 * mismatch, and the real slip appears on the first client read.
 *
 * A slip only becomes a SAVED slip when the user taps Save; at that point it is
 * persisted server-side by `/api/booking-slips`.
 */

export interface SlipLeg {
  matchId: string;
  market: SelectionMarketId;
}

/** A live SportyBet selection: carries the upstream ids needed for a real code. */
export interface LiveLegMeta {
  eventId: string;
  marketId: string;
  specifier: string | null;
  outcomeId: string;
  homeTeam: string;
  awayTeam: string;
  leagueName: string;
  kickoffLabel: string;
  odds: number;
  marketLabel: string;
}

export interface LiveSelection {
  matchId: string;
  market: SelectionMarketId;
  meta: LiveLegMeta;
}

export interface SavedSlip {
  id: number;
  reference: string;
  title: string;
  selections: SlipSelectionAnalysis[];
  totalOdds: number;
  stake: number;
  potentialReturn: number;
  combinedProbability: number;
  riskBand: string;
  selectionCount: number;
  status: string;
  shareToken: string;
  createdAt: string;
  updatedAt: string;
}

interface SlipSnapshot {
  legs: SlipLeg[];
  /** Live upstream selections, keyed by matchId, for genuine booking codes. */
  live: Record<string, LiveLegMeta>;
  stake: number;
}

const STORAGE_KEY = "scraypr.bookingSlip.v1";
const DEFAULT_STAKE = 100;

/** Used during SSR and before the first client read — always an empty slip. */
const MAX_LEGS = 12;

const EMPTY_SNAPSHOT: SlipSnapshot = { legs: [], live: {}, stake: DEFAULT_STAKE };

let currentSnapshot: SlipSnapshot | null = null;
const listeners = new Set<() => void>();

function readPersisted(): SlipSnapshot {
  if (typeof window === "undefined") return EMPTY_SNAPSHOT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_SNAPSHOT;
    const parsed = JSON.parse(raw) as Partial<SlipSnapshot>;
    // Legs on the old hand-written demo matches ("mun-ars"…) can never be priced
    // against a real fixture, so they are dropped rather than left as ghosts.
    const legs = Array.isArray(parsed.legs)
      ? parsed.legs.filter(
          (l): l is SlipLeg =>
            !!l &&
            typeof l.matchId === "string" &&
            typeof l.market === "string" &&
            VALID_MATCH_ID.test(l.matchId)
        )
      : [];
    const stake =
      typeof parsed.stake === "number" && parsed.stake > 0
        ? parsed.stake
        : DEFAULT_STAKE;
    const live =
      parsed.live && typeof parsed.live === "object"
        ? (parsed.live as Record<string, LiveLegMeta>)
        : {};
    // Drop live metadata for legs that no longer exist.
    const keptLive: Record<string, LiveLegMeta> = {};
    for (const leg of legs) {
      if (live[leg.matchId]) keptLive[leg.matchId] = live[leg.matchId];
    }
    return { legs, live: keptLive, stake };
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

function getSnapshot(): SlipSnapshot {
  // Cached so repeated reads return the same reference (required by React).
  if (currentSnapshot === null) currentSnapshot = readPersisted();
  return currentSnapshot;
}

function getServerSnapshot(): SlipSnapshot {
  return EMPTY_SNAPSHOT;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function commit(next: SlipSnapshot): void {
  currentSnapshot = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage can be unavailable (private mode); the slip still works in-memory.
    }
  }
  listeners.forEach((listener) => listener());
}

function updateLegs(mutator: (legs: SlipLeg[]) => SlipLeg[]): void {
  const snapshot = getSnapshot();
  const legs = mutator(snapshot.legs);
  // Keep only live metadata belonging to legs that survived the mutation.
  const live: Record<string, LiveLegMeta> = {};
  for (const leg of legs) {
    if (snapshot.live[leg.matchId]) live[leg.matchId] = snapshot.live[leg.matchId];
  }
  commit({ ...snapshot, legs, live });
}

async function fetchSavedSlips(): Promise<SavedSlip[]> {
  const res = await fetch("/api/booking-slips");
  const data = await res.json();
  if (data.status !== "ok") {
    throw new Error(data.message || "Could not load saved slips.");
  }
  return (data.slips ?? []) as SavedSlip[];
}

export function useBookingSlip() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const { legs, stake, live } = snapshot;

  const [savedSlips, setSavedSlips] = useState<SavedSlip[]>([]);
  const [savedLoading, setSavedLoading] = useState(true);
  const [savedError, setSavedError] = useState<string | null>(null);

  /** Live client-side analysis; identical maths to the server. */
  const analysis: SlipAnalysis = useMemo(() => analyseSlip(legs, stake), [legs, stake]);

  const setStake = useCallback((value: number) => {
    if (!Number.isFinite(value) || value < 0) return;
    commit({
      ...getSnapshot(),
      stake: Math.min(1_000_000, Math.round(value * 100) / 100),
    });
  }, []);

  const marketForMatch = useCallback(
    (matchId: string): SelectionMarketId | null =>
      legs.find((l) => l.matchId === matchId)?.market ?? null,
    [legs]
  );

  /** Add a selection, or change it when a different market is chosen. */
  const selectMarket = useCallback((matchId: string, market: SelectionMarketId) => {
    updateLegs((prev) => {
      const existing = prev.find((l) => l.matchId === matchId);
      if (existing) {
        if (existing.market === market) return prev;
        return prev.map((l) => (l.matchId === matchId ? { ...l, market } : l));
      }
      return [...prev, { matchId, market }];
    });
  }, []);

  const removeLeg = useCallback((matchId: string) => {
    updateLegs((prev) => prev.filter((l) => l.matchId !== matchId));
  }, []);

  /** Chip behaviour: tapping the active market removes the leg. */
  const toggleMarket = useCallback((matchId: string, market: SelectionMarketId) => {
    updateLegs((prev) => {
      const existing = prev.find((l) => l.matchId === matchId);
      if (existing && existing.market === market) {
        return prev.filter((l) => l.matchId !== matchId);
      }
      if (existing) {
        return prev.map((l) => (l.matchId === matchId ? { ...l, market } : l));
      }
      return [...prev, { matchId, market }];
    });
  }, []);

  const clear = useCallback(() => {
    updateLegs(() => []);
  }, []);

  /**
   * Drop picks that no longer exist anywhere.
   *
   * A pick stored on the device can outlive its fixture: the match finished, the
   * feed dropped it, the board moved on. Those used to sit in the slip for ever —
   * counted in the badge, invisible on the board, impossible to remove. When the
   * live board is in, anything that is neither on it nor carrying live bookmaker
   * ids is removed, so the number and the list always agree.
   */
  const pruneUnknown = useCallback((known: Set<string>) => {
    const snapshot = getSnapshot();
    if (!snapshot.legs.length) return 0;
    const keep = snapshot.legs.filter((l) => known.has(l.matchId) || !!snapshot.live[l.matchId]);
    if (keep.length === snapshot.legs.length) return 0;
    const dropped = snapshot.legs.length - keep.length;
    const live: Record<string, LiveLegMeta> = {};
    for (const leg of keep) if (snapshot.live[leg.matchId]) live[leg.matchId] = snapshot.live[leg.matchId];
    commit({ ...snapshot, legs: keep, live });
    return dropped;
  }, []);

  const loadSaved = useCallback(async () => {
    try {
      const slips = await fetchSavedSlips();
      setSavedSlips(slips);
      setSavedError(null);
    } catch (error) {
      setSavedError(
        error instanceof Error ? error.message : "Could not load saved slips."
      );
    } finally {
      setSavedLoading(false);
    }
  }, []);

  // Initial load of saved slips. All state writes happen after an await, so this
  // never triggers the synchronous-setState-in-effect cascade.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const slips = await fetchSavedSlips();
        if (!cancelled) {
          setSavedSlips(slips);
          setSavedError(null);
        }
      } catch (error) {
        if (!cancelled) {
          setSavedError(
            error instanceof Error ? error.message : "Could not load saved slips."
          );
        }
      } finally {
        if (!cancelled) setSavedLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const saveSlip = useCallback(
    async (title?: string): Promise<SavedSlip> => {
      const res = await fetch("/api/booking-slips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_slip",
          selections: legs,
          stake,
          title,
        }),
      });
      const data = await res.json();
      if (data.status !== "ok" || !data.slip) {
        throw new Error(data.message || "Could not save the slip.");
      }
      setSavedSlips((prev) => [data.slip as SavedSlip, ...prev]);
      return data.slip as SavedSlip;
    },
    [legs, stake]
  );

  const duplicateSlip = useCallback(async (id: number) => {
    const res = await fetch("/api/booking-slips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "duplicate_slip", id }),
    });
    const data = await res.json();
    if (data.status !== "ok" || !data.slip) {
      throw new Error(data.message || "Could not duplicate the slip.");
    }
    setSavedSlips((prev) => [data.slip as SavedSlip, ...prev]);
    return data.slip as SavedSlip;
  }, []);

  const deleteSlip = useCallback(
    async (id: number) => {
      setSavedSlips((prev) => prev.filter((s) => s.id !== id));
      const res = await fetch("/api/booking-slips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_slip", id }),
      });
      const data = await res.json();
      if (data.status !== "ok") {
        await loadSaved(); // reconcile if the delete failed server-side
        throw new Error(data.message || "Could not delete the slip.");
      }
    },
    [loadSaved]
  );

  const renameSlip = useCallback(async (id: number, title: string) => {
    const res = await fetch("/api/booking-slips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "rename_slip", id, title }),
    });
    const data = await res.json();
    if (data.status !== "ok" || !data.slip) {
      throw new Error(data.message || "Could not rename the slip.");
    }
    setSavedSlips((prev) =>
      prev.map((s) => (s.id === id ? (data.slip as SavedSlip) : s))
    );
    return data.slip as SavedSlip;
  }, []);

  /** Load a saved slip back into the builder so the user can change it. */
  const reopenSlip = useCallback((slip: SavedSlip) => {
    const snapshot = getSnapshot();
    const legs = slip.selections
      .filter((s) => VALID_MATCH_ID.test(s.matchId))
      .map((s) => ({
        matchId: s.matchId,
        market: s.market,
      }));
    // Re-attach any live metadata we still hold for these matches so a reopened
    // slip can still produce a genuine booking code.
    const live: Record<string, LiveLegMeta> = {};
    for (const leg of legs) {
      if (snapshot.live[leg.matchId]) live[leg.matchId] = snapshot.live[leg.matchId];
    }
    commit({
      legs,
      live,
      stake: slip.stake > 0 ? slip.stake : DEFAULT_STAKE,
    });
  }, []);

  /** Number of legs that carry live upstream ids (i.e. can be booked). */
  const liveLegCount = useMemo(
    () => legs.filter((l) => !!live[l.matchId]).length,
    [legs, live]
  );

  /** Bookable legs in the shape SportyBet expects. */
  const bookingLegs = useMemo(
    () =>
      legs
        .filter((l) => live[l.matchId])
        .map((l) => ({
          eventId: live[l.matchId].eventId,
          marketId: live[l.matchId].marketId,
          specifier: live[l.matchId].specifier,
          outcomeId: live[l.matchId].outcomeId,
        })),
    [legs, live]
  );

  /**
   * Select a market on a LIVE match. The metadata captured here is what makes a
   * genuine booking code possible, so odds shown in the slip are the bookmaker's
   * real prices rather than the model's reference numbers.
   */
  const selectLiveMarket = useCallback(
    (meta: LiveLegMeta, market: SelectionMarketId) => {
      const snapshot = getSnapshot();
      const existing = snapshot.legs.find((l) => l.matchId === meta.eventId);
      const live: Record<string, LiveLegMeta> = { ...snapshot.live };
      let legs: SlipLeg[];

      if (existing && existing.market === market) {
        // Same market tapped again -> remove the leg entirely.
        legs = snapshot.legs.filter((l) => l.matchId !== meta.eventId);
        delete live[meta.eventId];
      } else if (existing) {
        // Same match, different market -> switch it, keep the live ids.
        legs = snapshot.legs.map((l) =>
          l.matchId === meta.eventId ? { ...l, market } : l
        );
        live[meta.eventId] = meta;
      } else if (snapshot.legs.length >= MAX_LEGS) {
        return; // slip full; caller shows a toast
      } else {
        legs = [...snapshot.legs, { matchId: meta.eventId, market }];
        live[meta.eventId] = meta;
      }

      // One atomic commit so legs and their live ids never disagree.
      commit({ legs, live, stake: snapshot.stake });
    },
    []
  );

  return {
    legs,
    stake,
    setStake,
    analysis,
    live,
    liveLegCount,
    bookingLegs,
    selectLiveMarket,
    marketForMatch,
    selectMarket,
    toggleMarket,
    removeLeg,
    clear,
    pruneUnknown,
    savedSlips,
    savedLoading,
    savedError,
    loadSaved,
    saveSlip,
    duplicateSlip,
    deleteSlip,
    renameSlip,
    reopenSlip,
  };
}

export type BookingSlipController = ReturnType<typeof useBookingSlip>;
