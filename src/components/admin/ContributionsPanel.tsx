"use client";

/**
 * Contributions the app is waiting on.
 *
 * Someone taps "I've contributed" and types the code they used. That arrives
 * here as a pending row: the SCR code, who it is, and when they said it. The
 * admin checks the bank or the wallet, then taps Yes — or No if nothing arrived.
 * Yes can be taken back (Undo) because a wrong tap must not turn into a false
 * thank-you.
 */

import React, { useCallback, useEffect, useState } from "react";
import { Check, Loader2, RefreshCw, ShieldQuestion, Undo2, X } from "lucide-react";

type Contribution = {
  id: number;
  userId: number;
  scrCode: string;
  note: string | null;
  status: "pending" | "confirmed" | "rejected";
  declaredAt: string;
  reviewedAt: string | null;
  username: string;
  email: string;
  fullName: string;
};

type Feedback = {
  total: number;
  last7d: number;
  reactions: { reaction: string; count: number }[];
  latest: { at: string; seconds: number; reaction: string | null; message: string | null }[];
};

const FACES: Record<string, string> = {
  love: "😍",
  good: "🙂",
  meh: "😐",
  bad: "🙁",
  angry: "😤",
  none: "—",
};

const ago = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86_400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86_400)}d ago`;
};

export function ContributionsPanel() {
  const [rows, setRows] = useState<Contribution[]>([]);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/contributions", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || json.status !== "ok") throw new Error(json.message ?? "Could not load.");
      setRows(json.contributions as Contribution[]);
      setFeedback(json.feedback as Feedback);
      setNotice(null);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not load.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function decide(id: number, decision: "confirm" | "reject" | "undo") {
    setBusy(id);
    try {
      const res = await fetch("/api/admin/contributions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, decision }),
      });
      const json = await res.json();
      if (!res.ok || json.status !== "ok") throw new Error(json.message ?? "Could not update.");
      setRows(json.contributions as Contribution[]);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not update.");
    } finally {
      setBusy(null);
    }
  }

  const pending = rows.filter((r) => r.status === "pending");
  const decided = rows.filter((r) => r.status !== "pending");

  const Row = ({ row }: { row: Contribution }) => (
    <div className="rounded-xl bg-white/[0.04] px-2.5 py-2">
      <div className="flex items-center gap-2">
        <span className="shrink-0 rounded-md bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-cyan-200">
          {row.scrCode}
        </span>
        <span className="min-w-0 flex-1 truncate text-[12.5px] font-bold text-white">{row.username}</span>
        <span className="shrink-0 text-[11px] tabular-nums text-slate-500">{ago(row.declaredAt)}</span>
      </div>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-0.5 text-[11px] text-slate-400">
        <span className="truncate">{row.email}</span>
        {row.note && <span className="truncate">· {row.note}</span>}
        {row.status !== "pending" && (
          <span className={row.status === "confirmed" ? "font-bold text-emerald-300" : "font-bold text-rose-300"}>
            · {row.status}
            {row.reviewedAt ? ` ${ago(row.reviewedAt)}` : ""}
          </span>
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {row.status === "pending" ? (
          <>
            <span className="text-[11px] text-slate-400">Has this person contributed?</span>
            <button
              type="button"
              onClick={() => void decide(row.id, "confirm")}
              disabled={busy === row.id}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-500/15 px-2 text-[11px] font-bold text-emerald-200 cursor-pointer disabled:opacity-50"
            >
              <Check className="h-3 w-3" /> Yes
            </button>
            <button
              type="button"
              onClick={() => void decide(row.id, "reject")}
              disabled={busy === row.id}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-rose-500/15 px-2 text-[11px] font-bold text-rose-200 cursor-pointer disabled:opacity-50"
            >
              <X className="h-3 w-3" /> No
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => void decide(row.id, "undo")}
            disabled={busy === row.id}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.05] px-2 text-[11px] font-bold text-slate-300 cursor-pointer disabled:opacity-50"
          >
            <Undo2 className="h-3 w-3" /> Remove
          </button>
        )}
        {busy === row.id && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-white/10 bg-[var(--sf-panel)]/90 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-white">
            <ShieldQuestion className="h-4 w-4 text-cyan-300" /> Contributions to check
          </h2>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 text-[11.5px] font-bold text-slate-300 cursor-pointer disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />} Reload
          </button>
        </div>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-400">
          People who said they contributed, with the code they used. Confirm only what you can see in the account.
        </p>

        {pending.length === 0 && !loading && (
          <p className="mt-2 text-[12px] text-slate-500">Nothing waiting.</p>
        )}
        <div className="mt-2 space-y-1.5">
          {pending.map((row) => (
            <Row key={row.id} row={row} />
          ))}
        </div>

        {decided.length > 0 && (
          <>
            <h3 className="mt-3 text-[11px] font-bold uppercase tracking-wide text-slate-400">Already decided</h3>
            <div className="mt-1.5 space-y-1.5">
              {decided.slice(0, 20).map((row) => (
                <Row key={row.id} row={row} />
              ))}
            </div>
          </>
        )}
        {notice && <p className="mt-2 text-[11.5px] text-red-300">{notice}</p>}
      </div>

      {feedback && (
        <div className="rounded-2xl border border-white/10 bg-[var(--sf-panel)]/90 p-4">
          <h2 className="text-[13.5px] font-extrabold text-white">What people say</h2>
          <p className="mt-0.5 text-[11.5px] text-slate-400">
            {feedback.total} answers · {feedback.last7d} in the last 7 days
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {feedback.reactions.map((r) => (
              <span
                key={r.reaction}
                className="rounded-full border border-white/10 bg-white/[0.05] px-2 py-1 text-[12px] text-slate-200"
              >
                {FACES[r.reaction] ?? "•"} <b className="text-white">{r.count}</b>
              </span>
            ))}
          </div>
          <div className="mt-2 space-y-1.5">
            {feedback.latest
              .filter((f) => f.message)
              .slice(0, 8)
              .map((f, i) => (
                <div key={i} className="rounded-xl bg-white/[0.04] px-2.5 py-1.5">
                  <div className="flex items-center gap-2 text-[10.5px] text-slate-500">
                    <span>{FACES[f.reaction ?? "none"] ?? "•"}</span>
                    <span>{Math.round(f.seconds)}s in</span>
                    <span className="ml-auto tabular-nums">{ago(f.at)}</span>
                  </div>
                  <p className="mt-0.5 text-[12px] leading-snug text-slate-200">{f.message}</p>
                </div>
              ))}
            {feedback.latest.every((f) => !f.message) && (
              <p className="text-[12px] text-slate-500">Faces only so far — no written answers yet.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
