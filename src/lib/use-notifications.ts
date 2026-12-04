"use client";

/**
 * The notifications feed: goals, kick-offs, half-times and full-times for the
 * matches the user follows (saved, on the slip, or predicted). Real events only —
 * each one was detected by diffing live data, and is stored on this device.
 *
 * Kept in a tiny external store so any screen can read it and the live loop can
 * write to it without prop-drilling or setState-in-effect.
 */

import { useSyncExternalStore } from "react";
import type { FixtureNotice } from "./use-fixtures";

export interface NoticeItem extends FixtureNotice {
  read: boolean;
}

const KEY = "scraypr.notices.v1";
const MAX = 60;
const EMPTY: NoticeItem[] = [];

let current: NoticeItem[] | null = null;
const listeners = new Set<() => void>();

function load(): NoticeItem[] {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as NoticeItem[]) : [];
    return Array.isArray(parsed) ? parsed.slice(0, MAX) : [];
  } catch {
    return [];
  }
}

function snapshot(): NoticeItem[] {
  if (current === null) current = load();
  return current;
}

function commit(next: NoticeItem[]): void {
  current = next.slice(0, MAX);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* storage unavailable — the feed still works for this session */
  }
  listeners.forEach((l) => l());
}

export function pushNotices(items: FixtureNotice[]): void {
  if (!items.length) return;
  const have = new Set(snapshot().map((n) => n.id));
  const fresh = items.filter((n) => !have.has(n.id)).map((n) => ({ ...n, read: false }));
  if (fresh.length) commit([...fresh.reverse(), ...snapshot()]);
}

export function markAllNoticesRead(): void {
  if (snapshot().some((n) => !n.read)) commit(snapshot().map((n) => ({ ...n, read: true })));
}

export function clearNotices(): void {
  commit([]);
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useNotices(): { items: NoticeItem[]; unread: number } {
  const items = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  return { items, unread: items.filter((n) => !n.read).length };
}
