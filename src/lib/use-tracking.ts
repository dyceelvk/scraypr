"use client";

/**
 * Presence + event tracking for the signed-in app.
 *
 * What it sends, and when:
 *   • on open — one visit (country/city/IP are attached server-side from the
 *     request's edge headers; the browser never asks for location permission)
 *   • every 60 s while the tab is visible — a heartbeat, which is what makes
 *     "online now" on the admin board true
 *   • named actions via `track()` — code_generated, slip_saved, pick_locked…
 *
 * Privacy: described in /privacy and Settings → Privacy. A visitor whose browser
 * sends Do Not Track is counted in aggregate only (no row, no IP, no geo).
 * Nothing here can block or slow a screen: every call is fire-and-forget.
 */

import { useEffect, useRef } from "react";
import { localDayKey } from "@/lib/football/client";

const ANON_KEY = "scraypr.device.v1";
const HEARTBEAT_MS = 60_000;

function doNotTrack(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

function anonId(): string {
  try {
    const existing = window.localStorage.getItem(ANON_KEY);
    if (existing) return existing;
    const id = (crypto.randomUUID?.() ?? `d${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9-]/g, "").slice(0, 36);
    window.localStorage.setItem(ANON_KEY, id);
    return id;
  } catch {
    return "unknown";
  }
}

function send(payload: Record<string, unknown>): void {
  try {
    const body = JSON.stringify({
      ...payload,
      anonId: anonId(),
      path: window.location.pathname,
      dnt: doNotTrack(),
    });
    // keepalive lets the last heartbeat survive a tab close
    void fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* never surface telemetry errors */
  }
}

/** Record a named action. Safe to call from anywhere. */
export function track(event: string, detail?: string): void {
  send({ visit: false, event, detail });
}

export function useTracking(active: boolean): void {
  const lastDay = useRef<string>("");

  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      const day = localDayKey(Date.now());
      // The first call of a day is a visit; the rest are heartbeats.
      const visit = day !== lastDay.current;
      lastDay.current = day;
      send({ visit });
    };
    beat();
    const id = setInterval(beat, HEARTBEAT_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") beat();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active]);
}
