"use client";

import React, { useCallback, useEffect, useState } from "react";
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

export function AdminView({ onBack }: { onBack: () => void }) {
  const [streams, setStreams] = useState<Stream[]>([]);
  const [form, setForm] = useState(empty);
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
          matchId: form.matchId || null,
          homeTeam: form.homeTeam || null,
          awayTeam: form.awayTeam || null,
          league: form.league || null,
        }),
      });
      const data = await res.json();
      if (data.status === "ok") {
        setNotice({ ok: true, text: "Server saved. Watch Now will use it now." });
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
    "w-full bg-[#0B1230] border border-white/10 rounded-xl px-3 py-2 text-[12px] text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/50";

  if (blocked) {
    return (
      <div className="p-4 space-y-3">
        <button onClick={onBack} className="text-slate-300 flex items-center gap-1 text-xs cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="rounded-2xl bg-[#0B1230] border border-amber-400/30 p-4 space-y-2">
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
      <div className="shrink-0 flex items-center gap-2 px-3 py-2 border-b border-blue-400/15 bg-[#0A1030]">
        <button onClick={onBack} className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-slate-200 cursor-pointer" aria-label="Back">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <p className="text-[13px] font-extrabold text-white">Admin · Stream servers</p>
          <p className="text-[10px] text-slate-400">Paste your own match servers here</p>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-3">
        <form onSubmit={save} className="rounded-2xl bg-[#0B1230] border border-white/10 p-3 space-y-2">
          <p className="text-[11px] font-bold text-white flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5 text-cyan-300" /> Add a server link
          </p>

          <input
            className={field}
            placeholder="Name it — e.g. SuperSport 3 HD"
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
          />
          <input
            className={field}
            placeholder="https://your-server.example/live/stream.m3u8"
            value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })}
          />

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
          <div className="grid grid-cols-2 gap-2">
            <input
              className={field}
              placeholder="Match id (optional)"
              value={form.matchId}
              onChange={(e) => setForm({ ...form, matchId: e.target.value })}
            />
            <input
              className={field}
              placeholder="League (all matches)"
              value={form.league}
              onChange={(e) => setForm({ ...form, league: e.target.value })}
            />
          </div>

          <p className="text-[9.5px] text-slate-500 leading-snug">
            Match it by <b className="text-slate-300">Home + Away</b> for one fixture, or by{" "}
            <b className="text-slate-300">League</b> to cover every game in that competition.
            Leave both blank to make it a <b className="text-slate-300">default</b> server that
            any match without its own link falls back to. `.m3u8` / `.mp4` play in the app;
            anything else opens in the browser.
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
          <div className="rounded-2xl bg-[#0B1230] border border-white/10 p-4 text-center space-y-1">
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
              s.active ? "bg-[#0B1230] border-cyan-400/25" : "bg-[#0B1230]/50 border-white/10 opacity-70"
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
      </div>
    </div>
  );
}
