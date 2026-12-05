"use client";

import React, { useCallback, useEffect, useState } from "react";
import { SupportSettingsPanel } from "./admin/SupportSettings";
import { ContributionsPanel } from "./admin/ContributionsPanel";
import {
  ArrowLeft,
  Check,
  Loader2,
  Plus,
  Radio,
  Trash2,
  Tv,
  Eye,
  EyeOff,
  AlertTriangle,
} from "lucide-react";

/**
 * Admin console — where the operator pastes their own match server links.
 *
 * Anything saved here is what the Watch Now sheet plays for that fixture, so
 * "watch now" stops guessing and starts loading the actual stream.
 */

interface Stream {
  id: number;
  matchId: string | null;
  homeTeam: string | null;
  awayTeam: string | null;
  league: string | null;
  label: string;
  url: string;
  kind: string;
  isPrimary: boolean;
  active: boolean;
  createdAt: string;
}

const empty = {
  label: "",
  url: "",
  matchId: "",
  homeTeam: "",
  awayTeam: "",
  league: "",
};

/** Where the operator wants the picture to appear. */
type Scope = "match" | "league" | "all";

export function AdminView({ onBack }: { onBack: () => void }) {
  const [streams, setStreams] = useState<Stream[]>([]);
  const [form, setForm] = useState(empty);
  const [scope, setScope] = useState<Scope>("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [claiming, setClaiming] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/streams", { cache: "no-store" });
      if (res.status === 403) {
        setBlocked(true);
        return;
      }
      const data = await res.json();
      if (data.status === "ok") setStreams(data.streams as Stream[]);
    } catch {
      setNotice({ ok: false, text: "Couldn't reach the server." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetch("/api/admin/streams", { cache: "no-store" });
        if (cancelled) return;
        if (res.status === 403) {
          setBlocked(true);
          return;
        }
        const data = await res.json();
        if (!cancelled && data.status === "ok") setStreams(data.streams as Stream[]);
      } catch {
        if (!cancelled) setNotice({ ok: false, text: "Couldn't reach the server." });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/streams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: form.label,
          url: form.url,
          // Scope decides which fields travel; leaving the rest null is what
          // makes a link a catch-all for every live match.
          matchId: scope === "match" ? form.matchId || null : null,
          homeTeam: scope === "match" ? form.homeTeam || null : null,
          awayTeam: scope === "match" ? form.awayTeam || null : null,
          league: scope === "league" ? form.league || null : null,
        }),
      });
      const data = await res.json();
      if (data.status === "ok") {
        setNotice({
          ok: true,
          text:
            scope === "all"
              ? "Saved. Every live match now offers this picture, in matches and in chat."
              : scope === "league"
              ? "Saved. Every game in that competition now offers this picture."
              : "Saved. This fixture now offers this picture.",
        });
        setForm(empty);
        await load();
      } else {
        setNotice({ ok: false, text: data.message ?? "Could not save." });
      }
    } catch {
      setNotice({ ok: false, text: "Could not save — check your connection." });
    } finally {
      setSaving(false);
    }
  }

  async function toggle(s: Stream) {
    const res = await fetch("/api/admin/streams", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, active: !s.active }),
    });
    if (res.ok) await load();
  }

  async function remove(id: number) {
    const res = await fetch(`/api/admin/streams?id=${id}`, { method: "DELETE" });
    if (res.ok) await load();
  }

  /** First-run: make this account the operator, then open the console. */
  async function claim() {
    setClaiming(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/streams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claim" }),
      });
      const data = await res.json();
      if (data.ok) {
        setBlocked(false);
        await load();
      } else {
        setNotice({ ok: false, text: data.message ?? "Couldn't claim the console." });
      }
    } catch {
      setNotice({ ok: false, text: "Couldn't reach the server." });
    } finally {
      setClaiming(false);
    }
  }

  const field =
    "w-full bg-[var(--sf-panel)] border border-white/10 rounded-xl px-3 py-2 text-[12px] text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/50";

  if (blocked) {
    return (
      <div className="p-4 space-y-3">
        <button onClick={onBack} className="text-slate-300 flex items-center gap-1 text-xs cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="rounded-2xl bg-[var(--sf-panel)] border border-amber-400/30 p-4 space-y-2">
          <AlertTriangle className="w-5 h-5 text-amber-300" />
          <p className="text-[12px] font-bold text-white">This account isn&apos;t an admin yet</p>
          <p className="text-[11px] text-slate-400 leading-snug">
            If no admin exists on this app, you can claim the console once with the button
            below. After that only an existing admin can add servers.
          </p>
          <button
            type="button"
            onClick={() => void claim()}
            disabled={claiming}
            className="w-full py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {claiming ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            Make this account the admin
          </button>
          <p className="text-[9.5px] text-slate-500 leading-snug">
            Owners can also be set server-side with the <span className="text-cyan-300">ADMIN_EMAILS</span>{" "}
            environment variable (comma separated addresses) in Vercel.
          </p>
          {notice && (
            <p className={`text-[10.5px] ${notice.ok ? "text-emerald-300" : "text-amber-300"}`}>
              {notice.text}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      <div className="shrink-0 flex items-center gap-2 px-3 py-2 border-b border-blue-400/15 bg-[var(--sf-panel)]">
        <button onClick={onBack} className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-slate-200 cursor-pointer" aria-label="Back">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <p className="text-[13px] font-extrabold text-white">Operator console</p>
          <p className="text-[10px] text-slate-400">Stream servers and support details</p>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-3">
        <form onSubmit={save} className="rounded-2xl bg-[var(--sf-panel)] border border-white/10 p-3 space-y-2">
          <p className="text-[11px] font-bold text-white flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5 text-cyan-300" /> Add a server link
          </p>

          {/* Where should this picture appear? */}
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: "all" as const, label: "Every live match" },
                { id: "league" as const, label: "One league" },
                { id: "match" as const, label: "One match" },
              ]
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setScope(option.id)}
                aria-pressed={scope === option.id}
                className={`rounded-lg px-2 py-1.5 text-[10px] font-bold border cursor-pointer ${
                  scope === option.id
                    ? "bg-cyan-500/20 border-cyan-300/50 text-cyan-100"
                    : "bg-[var(--sf-panel)] border-[var(--sf-line)] text-slate-300"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <input
            className={field}
            placeholder="Name it — e.g. SuperSport 3 HD, or YouTube live"
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
          />
          <input
            className={field}
            placeholder="https://www.youtube.com/live/… or https://your-server/live.m3u8"
            value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })}
          />

          {scope === "match" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <input
                  className={field}
                  placeholder="Home team"
                  value={form.homeTeam}
                  onChange={(e) => setForm({ ...form, homeTeam: e.target.value })}
                />
                <input
                  className={field}
                  placeholder="Away team"
                  value={form.awayTeam}
                  onChange={(e) => setForm({ ...form, awayTeam: e.target.value })}
                />
              </div>
              <input
                className={field}
                placeholder="Match id (optional — SportyBet event id)"
                value={form.matchId}
                onChange={(e) => setForm({ ...form, matchId: e.target.value })}
              />
            </>
          )}

          {scope === "league" && (
            <input
              className={field}
              placeholder="League name exactly as it appears — e.g. Bundesliga"
              value={form.league}
              onChange={(e) => setForm({ ...form, league: e.target.value })}
            />
          )}

          <p className="text-[9.5px] text-slate-500 leading-snug">
            {scope === "all" ? (
              <>
                One paste covers the whole board: every live match offers this picture in the
                watch sheet, in community rooms and in direct messages. A link set for a single
                match or a single league still wins over this one.
              </>
            ) : scope === "league" ? (
              <>
                Every game in that competition gets this picture. Spell the league the way the
                board does — <b className="text-slate-300">LaLiga</b>,{" "}
                <b className="text-slate-300">Serie A</b>, <b className="text-slate-300">Bundesliga</b>.
              </>
            ) : (
              <>
                One fixture only. Home + Away is enough; the SportyBet event id is even more exact.
              </>
            )}
          </p>
          <p className="text-[9.5px] text-slate-500 leading-snug">
            <b className="text-slate-300">YouTube</b> links play through YouTube&apos;s own player,
            with their controls and their ads — we never re-host the video. `.m3u8` / `.mp4` from a
            server you control play directly. Any other page opens in a new tab.
          </p>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            Save server
          </button>

          {notice && (
            <p className={`text-[10.5px] ${notice.ok ? "text-emerald-300" : "text-amber-300"}`}>
              {notice.text}
            </p>
          )}
        </form>

        <div className="flex items-center justify-between px-1">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
            {streams.length} link{streams.length === 1 ? "" : "s"} configured
          </p>
        </div>

        {loading && (
          <div className="flex justify-center py-6 text-cyan-300">
            <Loader2 className="w-4 h-4 animate-spin" />
          </div>
        )}

        {!loading && streams.length === 0 && (
          <div className="rounded-2xl bg-[var(--sf-panel)] border border-white/10 p-4 text-center space-y-1">
            <Tv className="w-5 h-5 text-cyan-300 mx-auto" />
            <p className="text-[11.5px] font-bold text-white">No servers yet</p>
            <p className="text-[10.5px] text-slate-400">
              Until you add one, Watch Now shows the official broadcaster links.
            </p>
          </div>
        )}

        {streams.map((s) => (
          <div
            key={s.id}
            className={`rounded-2xl border p-3 space-y-1.5 ${
              s.active ? "bg-[var(--sf-panel)] border-cyan-400/25" : "bg-[var(--sf-panel)]/50 border-white/10 opacity-70"
            }`}
          >
            <div className="flex items-start gap-2">
              <Radio className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${s.active ? "text-emerald-400" : "text-slate-500"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-extrabold text-white truncate">{s.label}</p>
                <p className="text-[9.5px] text-slate-400 truncate">{s.url}</p>
                <p className="text-[9px] text-slate-500">
                  {s.homeTeam && s.awayTeam
                    ? `${s.homeTeam} vs ${s.awayTeam}`
                    : s.league
                      ? `All ${s.league} matches`
                      : s.matchId
                        ? `Match ${s.matchId}`
                        : "No match attached"}
                  {" · "}
                  {s.kind.toUpperCase()}
                </p>
              </div>
              <button
                onClick={() => void toggle(s)}
                className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
                aria-label={s.active ? "Disable" : "Enable"}
              >
                {s.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => void remove(s.id)}
                className="w-7 h-7 rounded-lg bg-rose-500/15 flex items-center justify-center text-rose-300 cursor-pointer shrink-0"
                aria-label="Delete"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}

        {/* Who said they contributed, waiting for a human to check the account. */}
        <div className="pt-2">
          <ContributionsPanel />
        </div>

        {/* Donation details the support card shows — bank, crypto, or a hosted link. */}
        <div className="pt-2">
          <SupportSettingsPanel />
        </div>
      </div>
    </div>
  );
}
