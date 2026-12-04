"use client";

/**
 * Live fixtures — one polling loop for the whole app.
 *
 *   /api/fixtures        full board (yesterday → +6 days)      every 3 min
 *   /api/fixtures/live   in-play / just-finished / kicking off every 15 s,
 *                        but ONLY while something is live or about to start
 *
 * Behaviour that makes it feel alive without burning a phone battery or a data
 * plan:
 *   • paused while the tab/app is hidden, refreshed the moment it is shown again;
 *   • refreshed immediately when the connection comes back;
 *   • exponential back-off (up to 2 min) when the server is unreachable, while
 *     the last good data stays on screen, honestly labelled stale;
 *   • the last board is cached on the device so the app opens instantly;
 *   • goals, kick-offs, half-time and full-time are detected by diffing and
 *     published to subscribers (toasts, the notifications feed).
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { BoardResponse, Fixture, SourceHealth } from "@/lib/football/types";
import { hasStarted, isLive } from "@/lib/football/client";
import { registerFixtures } from "@/lib/match-registry";

/* --------------------------------- Constants -------------------------------- */

const BOARD_MS = 180_000;
const LIVE_MS = 15_000;
const MAX_BACKOFF_MS = 120_000;
const CACHE_KEY = "scraypr.fixtures.v1";
const CACHE_MAX_AGE_MS = 6 * 3_600_000;

/* --------------------------------- Notices ---------------------------------- */

export interface FixtureNotice {
  /** Unique per occurrence, e.g. "e123:goal:2-1". */
  id: string;
  fixtureId: string;
  kind: "kickoff" | "goal" | "halftime" | "fulltime";
  title: string;
  body: string;
  leagueName: string;
  at: number;
}

type NoticeListener = (notices: FixtureNotice[]) => void;

/* --------------------------------- Pure logic ------------------------------- */

/** Overlay the light live slice onto the full board, keeping prices/forecast/ids. */
export function overlayLive(current: Fixture[], slice: Fixture[]): Fixture[] {
  if (!slice.length) return current;
  const index = new Map(current.map((f, i) => [f.id, i]));
  const next = current.slice();
  for (const s of slice) {
    const i = index.get(s.id);
    if (i === undefined) {
      next.push(s);
      index.set(s.id, next.length - 1);
      continue;
    }
    const cur = next[i];
    next[i] = {
      ...cur,
      kickoff: s.kickoff,
      status: s.status,
      clock: s.clock,
      minute: s.minute,
      venue: cur.venue ?? s.venue,
      shootout: s.shootout,
      events: s.events.length ? s.events : cur.events,
      home: { ...cur.home, score: s.home.score },
      away: { ...cur.away, score: s.away.score },
      // Once it is in play it can no longer be booked at pre-match prices.
      bookable: s.status === "scheduled" ? cur.bookable : false,
    };
  }
  return next;
}

function lastScorer(f: Fixture, side: "home" | "away"): string {
  for (let i = f.events.length - 1; i >= 0; i--) {
    const e = f.events[i];
    if (e.side === side && (e.kind === "goal" || e.kind === "penalty" || e.kind === "own-goal")) return e.player;
  }
  return "";
}

/** Compare two snapshots and describe what happened in between. */
export function detectNotices(prev: Fixture[], next: Fixture[], now = Date.now()): FixtureNotice[] {
  if (!prev.length) return [];
  const before = new Map(prev.map((f) => [f.id, f]));
  const out: FixtureNotice[] = [];
  for (const f of next) {
    const p = before.get(f.id);
    if (!p) continue;
    const line = `${f.home.short} ${f.home.score ?? 0}-${f.away.score ?? 0} ${f.away.short}`;
    const base = { fixtureId: f.id, leagueName: f.league.name, at: now };

    if (p.status === "scheduled" && (f.status === "live" || f.status === "halftime")) {
      out.push({ ...base, id: `${f.id}:kickoff`, kind: "kickoff", title: "Kick-off", body: `${f.home.short} v ${f.away.short} is under way.` });
    }
    if (hasStarted(f) && f.status !== "finished") {
      const dh = (f.home.score ?? 0) - (p.home.score ?? 0);
      const da = (f.away.score ?? 0) - (p.away.score ?? 0);
      if (dh > 0 || da > 0) {
        const side = dh > 0 ? "home" : "away";
        const who = lastScorer(f, side);
        out.push({
          ...base,
          id: `${f.id}:goal:${f.home.score}-${f.away.score}`,
          kind: "goal",
          title: `Goal${who ? ` — ${who}` : ""}`,
          body: `${line}${f.clock ? ` (${f.clock})` : ""}`,
        });
      }
    }
    if (p.status === "live" && f.status === "halftime") {
      out.push({ ...base, id: `${f.id}:ht`, kind: "halftime", title: "Half-time", body: line });
    }
    if (isLive(p) && f.status === "finished") {
      out.push({ ...base, id: `${f.id}:ft`, kind: "fulltime", title: "Full-time", body: line });
    }
  }
  return out;
}

/* ---------------------------------- Context --------------------------------- */

export interface FixturesState {
  fixtures: Fixture[];
  /** "loading" until the first board (or cached board) arrives; "error" only if there is nothing to show. */
  status: "loading" | "ready" | "error";
  /** True when the last refresh failed but older data is still on screen. */
  stale: boolean;
  lastUpdated: number | null;
  sources: BoardResponse["sources"] | null;
  liveCount: number;
  online: boolean;
  errorMessage: string | null;
  /** Force an immediate refresh of everything. */
  refresh: () => void;
  /** Start polling (called once the user is signed in). */
  activate: () => void;
  byId: (id: string) => Fixture | undefined;
  /** Subscribe to goal / kick-off / half-time / full-time notices. Returns an unsubscribe. */
  subscribe: (listener: NoticeListener) => () => void;
}

const FixturesContext = createContext<FixturesState | null>(null);

export function useFixtures(): FixturesState {
  const ctx = useContext(FixturesContext);
  if (!ctx) throw new Error("useFixtures must be used inside <FixturesProvider>");
  return ctx;
}

function readCache(): Fixture[] | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; fixtures?: Fixture[] };
    if (!parsed.at || !Array.isArray(parsed.fixtures)) return null;
    if (Date.now() - parsed.at > CACHE_MAX_AGE_MS) return null;
    return parsed.fixtures;
  } catch {
    return null;
  }
}

function writeCache(fixtures: Fixture[]): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), fixtures }));
  } catch {
    /* quota or private mode — the app just opens without the instant paint */
  }
}

/** Connection status as an external store — no setState-in-effect needed. */
function subscribeOnline(cb: () => void): () => void {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}
const getOnline = () => navigator.onLine;
const getOnlineServer = () => true;

export function FixturesProvider({ children }: { children: React.ReactNode }) {
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [status, setStatus] = useState<FixturesState["status"]>("loading");
  const [stale, setStale] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [sources, setSources] = useState<BoardResponse["sources"] | null>(null);
  const online = useSyncExternalStore(subscribeOnline, getOnline, getOnlineServer);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);

  const fixturesRef = useRef<Fixture[]>([]);
  const listeners = useRef(new Set<NoticeListener>());
  const loopRef = useRef<{ tick: (force?: boolean) => void } | null>(null);
  const seen = useRef(new Set<string>());
  /**
   * False until the first NETWORK result lands. Whatever was on screen before that
   * came from the device cache and may be hours old — diffing against it would
   * announce goals and full-times that happened while the app was closed.
   */
  const primed = useRef(false);

  /** Single place that applies new data: dedupes notices, updates state, registry, cache. */
  const apply = useCallback((next: Fixture[], opts: { persist: boolean }) => {
    const candidates = primed.current ? detectNotices(fixturesRef.current, next) : [];
    primed.current = true;
    const notices = candidates.filter((n) => {
      if (seen.current.has(n.id)) return false;
      seen.current.add(n.id);
      return true;
    });
    fixturesRef.current = next;
    setFixtures(next);
    registerFixtures(next);
    if (opts.persist) writeCache(next);
    if (notices.length) listeners.current.forEach((l) => l(notices));
  }, []);

  // Instant paint from the device cache, before any network.
  useEffect(() => {
    const cached = readCache();
    if (cached?.length) {
      fixturesRef.current = cached;
      // Hydrate state from the device cache once on mount (no network yet).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFixtures(cached);
      registerFixtures(cached);
      setStatus("ready");
      setStale(true);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastBoard = 0;
    let lastLive = 0;
    let failures = 0;
    let inflight = false;

    const loadBoard = async (): Promise<boolean> => {
      try {
        const res = await fetch("/api/fixtures", { cache: "no-store" });
        const data = (await res.json()) as BoardResponse & { error?: string };
        if (!res.ok || !data.ok || !Array.isArray(data.fixtures)) {
          throw new Error(data.error || "Fixtures are unavailable right now.");
        }
        if (stopped) return true;
        // Keep any live overlay newer than the board snapshot we just received.
        apply(data.fixtures, { persist: true });
        setSources(data.sources);
        setStatus("ready");
        setStale(false);
        setErrorMessage(null);
        setLastUpdated(Date.now());
        lastBoard = Date.now();
        return true;
      } catch (error) {
        if (stopped) return false;
        setErrorMessage(error instanceof Error ? error.message : "Fixtures are unavailable right now.");
        if (fixturesRef.current.length) setStale(true);
        else setStatus("error");
        return false;
      }
    };

    const loadLive = async (): Promise<boolean> => {
      try {
        const res = await fetch("/api/fixtures/live", { cache: "no-store" });
        const data = (await res.json()) as BoardResponse & { error?: string };
        if (!res.ok || !data.ok || !Array.isArray(data.fixtures)) {
          throw new Error(data.error || "Live scores are unavailable right now.");
        }
        if (stopped) return true;
        apply(overlayLive(fixturesRef.current, data.fixtures), { persist: false });
        setSources((s) => (s ? { ...s, espn: data.sources.espn } : s));
        setStale(false);
        setLastUpdated(Date.now());
        lastLive = Date.now();
        return true;
      } catch {
        return false;
      }
    };

    const wantsLive = () => {
      const now = Date.now();
      return fixturesRef.current.some((f) => {
        if (isLive(f)) return true;
        const k = Date.parse(f.kickoff);
        return f.status === "scheduled" && k - now < 12 * 60_000 && now - k < 25 * 60_000;
      });
    };

    const schedule = () => {
      if (stopped) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return; // resumes on visible
      const now = Date.now();
      const backoff = failures > 0 ? Math.min(MAX_BACKOFF_MS, 5_000 * 2 ** (failures - 1)) : 0;
      const boardIn = Math.max(0, lastBoard + BOARD_MS - now);
      const liveIn = wantsLive() ? Math.max(0, lastLive + LIVE_MS - now) : Infinity;
      const delay = Math.max(2_000, backoff, Math.min(boardIn, liveIn));
      timer = setTimeout(() => void tick(), delay);
    };

    const tick = async (force = false) => {
      if (stopped || inflight) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden" && !force) return;
      if (timer) clearTimeout(timer);
      inflight = true;
      const now = Date.now();
      const needBoard = force || now - lastBoard >= BOARD_MS - 500;
      const needLive = force ? wantsLive() || !lastBoard : wantsLive() && now - lastLive >= LIVE_MS - 500;
      const results: boolean[] = [];
      try {
        // Board first when both are due: the live overlay must land on top of it.
        if (needBoard) results.push(await loadBoard());
        if (needLive) results.push(await loadLive());
      } finally {
        inflight = false;
      }
      failures = results.length && results.every((r) => !r) ? failures + 1 : 0;
      schedule();
    };

    loopRef.current = { tick: (force) => void tick(force) };
    void tick(true);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        const stalest = Date.now() - Math.max(lastBoard, lastLive);
        if (stalest > 20_000) void tick(true);
        else schedule();
      }
    };
    const onOnline = () => {
      failures = 0;
      void tick(true);
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      loopRef.current = null;
    };
  }, [enabled, apply]);

  const refresh = useCallback(() => loopRef.current?.tick(true), []);
  const activate = useCallback(() => setEnabled(true), []);
  const subscribe = useCallback((l: NoticeListener) => {
    listeners.current.add(l);
    return () => {
      listeners.current.delete(l);
    };
  }, []);

  const index = useMemo(() => {
    const m = new Map<string, Fixture>();
    for (const f of fixtures) {
      m.set(f.id, f);
      if (f.sportyId) m.set(f.sportyId, f);
    }
    return m;
  }, [fixtures]);
  const byId = useCallback((id: string) => index.get(id), [index]);
  const liveCount = useMemo(() => fixtures.filter(isLive).length, [fixtures]);

  const value = useMemo<FixturesState>(
    () => ({
      fixtures,
      status,
      stale,
      lastUpdated,
      sources,
      liveCount,
      online,
      errorMessage,
      refresh,
      activate,
      byId,
      subscribe,
    }),
    [fixtures, status, stale, lastUpdated, sources, liveCount, online, errorMessage, refresh, activate, byId, subscribe]
  );

  return <FixturesContext.Provider value={value}>{children}</FixturesContext.Provider>;
}

export type { SourceHealth };
