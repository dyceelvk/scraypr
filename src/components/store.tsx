"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type SlipPick = { fixtureId: string; match: string; market: string; pick: string; odds: number };
export type Toast = { id: string; msg: string; tone: "volt" | "amber" | "live" | "cyan" };

type Store = {
  legs: SlipPick[];
  add: (p: SlipPick) => void;
  remove: (fixtureId: string) => void;
  clear: () => void;
  has: (fixtureId: string, pick: string) => boolean;
  stake: number;
  setStake: (n: number) => void;
  toast: (msg: string, tone?: Toast["tone"]) => void;
  toasts: Toast[];
};

const Ctx = createContext<Store | null>(null);
export const uid = () => Math.random().toString(36).slice(2, 10);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [legs, setLegs] = useState<SlipPick[]>([]);
  const [stake, setStake] = useState(50);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("scraypr_slip_v1");
      if (raw) {
        const parsed = JSON.parse(raw) as { legs?: SlipPick[]; stake?: number };
        if (Array.isArray(parsed.legs)) setLegs(parsed.legs);
        if (typeof parsed.stake === "number") setStake(parsed.stake);
      }
    } catch {
      /* fresh start */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) localStorage.setItem("scraypr_slip_v1", JSON.stringify({ legs, stake }));
  }, [legs, stake, hydrated]);

  const toast = useCallback((msg: string, tone: Toast["tone"] = "volt") => {
    const id = uid();
    setToasts((t) => [...t.slice(-3), { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3000);
  }, []);

  const add = useCallback((p: SlipPick) => {
    setLegs((prev) => {
      const rest = prev.filter((l) => l.fixtureId !== p.fixtureId);
      return [...rest, p];
    });
  }, []);

  const remove = useCallback((fixtureId: string) => setLegs((prev) => prev.filter((l) => l.fixtureId !== fixtureId)), []);
  const clear = useCallback(() => setLegs([]), []);
  const has = useCallback((fixtureId: string, pick: string) => legs.some((l) => l.fixtureId === fixtureId && l.pick === pick), [legs]);

  const value = useMemo(
    () => ({ legs, add, remove, clear, has, stake, setStake, toast, toasts }),
    [legs, add, remove, clear, has, stake, toast, toasts]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside provider");
  return s;
}