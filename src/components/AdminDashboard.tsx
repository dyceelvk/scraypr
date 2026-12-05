"use client";

/**
 * The admin board. Reads /api/admin/overview (admin session or ADMIN_API_TOKEN),
 * so the RielOS console can use the same endpoint later.
 *
 * Shows: how many people are on the app right now, where they are from, totals
 * and growth, device split, what they are doing, and every user with their last
 * seen / country / IP (IPs age out after the retention window).
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, Clock, Globe2, Loader2, RefreshCw, Search, ShieldCheck, Ticket, Trash2, Users,
} from "lucide-react";
import type { OverviewData, UserRow } from "@/lib/analytics";
import { RielosLockup } from "./brand/Rielos";
import { SupportSettingsPanel } from "./admin/SupportSettings";
import { ContributionsPanel } from "./admin/ContributionsPanel";

type Payload = {
  status: "ok";
  overview: OverviewData;
  users: UserRow[];
  events: { id: number; at: string; kind: string; detail: string | null; path: string | null; country: string | null; who: string }[];
  retentionDays: number;
  purged?: number;
};

const COUNTRY_NAMES = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    return null;
  }
})();

const countryName = (code: string) => {
  if (!code || code === "Unknown") return "Unknown";
  try {
    return COUNTRY_NAMES?.of(code) ?? code;
  } catch {
    return code;
  }
};

const ago = (iso: string | null, now: number) => {
  if (!iso) return "never";
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86_400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86_400)}d ago`;
};

function Kpi({ label, value, hint, accent = "text-white" }: { label: string; value: string | number; hint?: string; accent?: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[var(--sf-panel)]/90 p-3.5">
      <div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400">{label}</div>
      <div className={`mt-1 text-[26px] font-extrabold leading-none tabular-nums ${accent}`}>{value}</div>
      {hint && <div className="mt-1 text-[10.5px] text-slate-500">{hint}</div>}
    </div>
  );
}

function Bar({ label, value, max, sub }: { label: string; value: number; max: number; sub?: string }) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-[12px]">
        <span className="min-w-0 truncate text-slate-200">{label}</span>
        <span className="shrink-0 tabular-nums font-bold text-white">{value}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500" style={{ width: `${pct}%` }} />
      </div>
      {sub && <div className="text-[10px] text-slate-500">{sub}</div>}
    </div>
  );
}

function Card({ title, icon, children, className = "" }: { title: string; icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-white/10 bg-[var(--sf-panel)]/90 p-4 ${className}`}>
      <h2 className="mb-3 flex items-center gap-2 text-[13px] font-extrabold text-white">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

export function AdminDashboard({ viewer }: { viewer: string }) {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"overview" | "users" | "activity" | "support" | "contributions">("overview");
  const [q, setQ] = useState("");
  // One clock for the whole board: relative times must not call Date.now() in render.
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async (purge = false) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/overview${purge ? "?purge=1" : ""}`, { cache: "no-store" });
      const json = (await res.json()) as Payload | { message?: string };
      if (!res.ok || (json as Payload).status !== "ok") {
        throw new Error((json as { message?: string }).message ?? "Could not load the data.");
      }
      setData(json as Payload);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the data.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  // Refresh every 30 s so "online now" stays true; pauses when the tab is hidden.
  useEffect(() => {
    // Kick the first fetch off after paint (a synchronous setState inside an
    // effect cascades renders), then poll only while the tab is visible.
    const first = setTimeout(() => void load(), 0);
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [load]);

  const users = useMemo(() => {
    const list = data?.users ?? [];
    const term = q.trim().toLowerCase();
    if (!term) return list;
    return list.filter((u) =>
      [u.username, u.email, u.country ?? "", u.city ?? "", u.ip ?? ""].some((v) => String(v).toLowerCase().includes(term))
    );
  }, [data, q]);

  const o = data?.overview;
  const maxCountry = Math.max(1, ...(o?.countries.map((c) => c.visitors) ?? [1]));
  const maxCity = Math.max(1, ...(o?.cities.map((c) => c.visitors) ?? [1]));
  const maxPath = Math.max(1, ...(o?.busy.map((c) => c.hits) ?? [1]));

  return (
    <div className="min-h-[100dvh] bg-[var(--sf-shell)] text-slate-100">
      <header className="sticky top-0 z-10 border-b border-white/10 bg-[var(--sf-shell)]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="min-w-0">
            {/* This board is RielOS's, not Sportykit's, so it wears the RielOS
                identity and names Sportykit as the product being watched. */}
            <h1 className="flex min-w-0 items-center gap-2">
              <RielosLockup height={22} className="shrink-0 text-white" title="RielOS" />
              <span className="rounded-full border border-white/15 px-1.5 py-px text-[9.5px] font-bold uppercase tracking-wider text-slate-300">
                Console
              </span>
            </h1>
            <p className="mt-0.5 truncate text-[11px] text-slate-400">
              Sportykit · {viewer} · {o ? `updated ${ago(o.generatedAt, now)}` : "loading…"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={busy}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 text-[12px] font-bold text-cyan-200 cursor-pointer disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Refresh
          </button>
        </div>
        <div className="mx-auto mt-3 flex max-w-5xl gap-1.5">
          {(
            [
              ["overview", "Overview"],
              ["users", `Users${data ? ` (${data.users.length})` : ""}`],
              ["activity", "Activity"],
              ["contributions", "Contributions"],
              ["support", "Support"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className={`h-9 rounded-xl px-3.5 text-[12.5px] font-bold cursor-pointer ${
                tab === id ? "bg-[linear-gradient(135deg,var(--sf-accent),var(--sf-accent))] text-white" : "bg-white/[0.06] text-slate-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-3 px-4 py-4 pb-16">
        {error && (
          <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-200">
            {error}{" "}
            <button type="button" onClick={() => void load()} className="font-bold underline">
              retry
            </button>
          </div>
        )}
        {!data && !error && (
          <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[var(--sf-panel)]/90 p-6 text-[13px] text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading the board…
          </div>
        )}

        {o && tab === "overview" && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Kpi
                label="On the app now"
                value={o.online.now}
                hint={`${o.online.signedIn} signed in · ${o.online.visitors} visitors`}
                accent="text-emerald-300"
              />
              <Kpi label="Users" value={o.totals.users} hint={`+${o.totals.new7d} this week`} />
              <Kpi label="Visits today" value={o.totals.visitsToday} hint={`${o.totals.visits7d} in 7 days`} />
              <Kpi label="Codes today" value={o.codesToday} hint="SportyBet codes generated" accent="text-cyan-300" />
            </div>

            {/* Bets helped — the honest version of "how often people bet with us". */}
            <Card title="Bets helped (codes, not stakes)" icon={<Ticket className="h-4 w-4 text-cyan-300" />}>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Kpi label="Codes · 7 days" value={o.funnel.generated7d} hint={`${o.funnel.generated30d} in 30 days`} accent="text-cyan-300" />
                <Kpi label="People · 7 days" value={o.funnel.peopleGenerating7d} hint={`${o.funnel.peopleGenerating30d} in 30 days`} />
                <Kpi label="Repeat users" value={o.funnel.repeatUsers7d} hint={`${o.funnel.repeatUsers30d} in 30 days`} accent="text-emerald-300" />
                <Kpi label="Opened on SportyBet" value={o.funnel.opened30d} hint={`${o.funnel.rechecked30d} re-checks`} />
              </div>
              {o.funnel.daily.length > 0 && (
                <div className="mt-3">
                  <div className="flex h-16 items-end gap-1">
                    {o.funnel.daily.map((d) => {
                      const peak = Math.max(...o.funnel.daily.map((x) => x.generated), 1);
                      return (
                        <div key={d.day} className="group relative w-full max-w-[26px] flex-1">
                          <div
                            className="w-full rounded-t bg-gradient-to-t from-cyan-600/60 to-cyan-300"
                            style={{ height: `${Math.max(6, Math.round((d.generated / peak) * 56))}px` }}
                            title={`${d.day}: ${d.generated} codes · ${d.people} people`}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-500">
                    Codes generated per day, last 14 days. A code is the end of what we can see — we never
                    learn whether a bet was placed, or for how much.
                  </p>
                </div>
              )}
            </Card>

            <div className="grid gap-3 md:grid-cols-2">
              <Card title="Where users are from" icon={<Globe2 className="h-4 w-4 text-cyan-300" />}>
                {o.countries.length === 0 ? (
                  <p className="text-[12px] text-slate-500">No geo data yet — it fills in as people open the app.</p>
                ) : (
                  <div className="space-y-2.5">
                    {o.countries.map((c) => (
                      <Bar
                        key={c.country}
                        label={countryName(c.country)}
                        value={c.visitors}
                        max={maxCountry}
                        sub={`${c.signedIn} signed in${c.online ? ` · ${c.online} online now` : ""}`}
                      />
                    ))}
                  </div>
                )}
              </Card>

              <div className="space-y-3">
                <Card title="Cities" icon={<Globe2 className="h-4 w-4 text-cyan-300" />}>
                  {o.cities.length === 0 ? (
                    <p className="text-[12px] text-slate-500">No city data yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {o.cities.map((c) => (
                        <Bar key={`${c.city}-${c.country}`} label={`${c.city}${c.country ? `, ${c.country}` : ""}`} value={c.visitors} max={maxCity} />
                      ))}
                    </div>
                  )}
                </Card>
                <Card title="Device" icon={<Users className="h-4 w-4 text-cyan-300" />}>
                  <div className="flex flex-wrap gap-2">
                    {o.devices.map((d) => (
                      <span key={d.device} className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11.5px] text-slate-200">
                        {d.device} <b className="text-white">{d.visits}</b>
                      </span>
                    ))}
                  </div>
                </Card>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <Card title="Most viewed screens" icon={<Activity className="h-4 w-4 text-cyan-300" />}>
                {o.busy.length === 0 ? (
                  <p className="text-[12px] text-slate-500">No screen views recorded yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {o.busy.map((b) => (
                      <Bar key={b.path} label={b.path} value={b.hits} max={maxPath} />
                    ))}
                  </div>
                )}
              </Card>
              <Card title="What people do" icon={<Activity className="h-4 w-4 text-cyan-300" />}>
                {o.events.length === 0 ? (
                  <p className="text-[12px] text-slate-500">No actions recorded yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {o.events.map((e) => (
                      <span key={e.kind} className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11.5px] text-slate-200">
                        {e.kind.replace(/_/g, " ")} <b className="text-white">{e.hits}</b>
                      </span>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            <Card title="Latest activity" icon={<Clock className="h-4 w-4 text-cyan-300" />}>
              <div className="space-y-1.5">
                {o.recent.map((r) => (
                  <div key={r.id} className="flex items-center gap-2 rounded-xl bg-white/[0.04] px-2.5 py-1.5 ">
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${now - Date.parse(r.at) < 5 * 60_000 ? "bg-emerald-400" : "bg-slate-600"}`} />
                    <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-white">{r.who}</span>
                    <span className="hidden shrink-0 text-[11px] text-slate-400 sm:inline">
                      {countryName(r.country ?? "")}{r.city ? ` · ${r.city}` : ""}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-slate-500">{ago(r.at, now)}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card title="Data retention" icon={<ShieldCheck className="h-4 w-4 text-cyan-300" />}>
              <p className="text-[12px] leading-relaxed text-slate-300">
                IP addresses and referrers are deleted automatically after <b className="text-white">{data?.retentionDays ?? 90} days</b>;
                country, city and the salted hash stay for aggregate reporting. This is disclosed in{" "}
                <a href="/privacy" className="text-cyan-300 underline" target="_blank" rel="noopener noreferrer">/privacy</a>.
              </p>
              <button
                type="button"
                onClick={() => void load(true)}
                disabled={busy}
                className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/10 px-3 text-[12px] font-bold text-amber-200 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete expired IPs now
              </button>
              {typeof data?.purged === "number" && (
                <p className="mt-2 text-[11.5px] text-emerald-300">{data.purged} row(s) anonymised.</p>
              )}
            </Card>
          </>
        )}

        {o && tab === "users" && (
          <Card title="Users" icon={<Users className="h-4 w-4 text-cyan-300" />}>
            <label className="mb-3 flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-3">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search name, email, country, IP…"
                className="w-full bg-transparent text-[12.5px] text-white placeholder:text-slate-500 focus:outline-none"
              />
              <span className="shrink-0 text-[11px] text-slate-500">{users.length}</span>
            </label>
            {users.length === 0 ? (
              <p className="text-[12px] text-slate-500">No users match.</p>
            ) : (
              <div className="space-y-1.5">
                {users.map((u) => (
                  <div key={u.id} className="rounded-xl bg-white/[0.04] px-2.5 py-2">
                    <div className="flex items-center gap-2">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${u.online ? "bg-emerald-400" : "bg-slate-600"}`} />
                      <span className="min-w-0 flex-1 truncate text-[12.5px] font-bold text-white">{u.username}</span>
                      <span className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-300">{u.tier}</span>
                      <span className="shrink-0 text-[11px] tabular-nums text-slate-400">{u.points.toLocaleString()} pts</span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-3.5 text-[11px] text-slate-400">
                      <span className="truncate">{u.email}</span>
                      <span>{countryName(u.country ?? "")}{u.city ? ` · ${u.city}` : ""}</span>
                      <span className="font-mono">{u.ip ?? "—"}</span>
                      <span>last seen {ago(u.lastSeen, now)}</span>
                      <span>joined {u.joined.slice(0, 10)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === "contributions" && <ContributionsPanel />}

        {tab === "support" && <SupportSettingsPanel />}

        {o && tab === "activity" && (
          <Card title="Recent actions" icon={<Activity className="h-4 w-4 text-cyan-300" />}>
            {!data?.events.length ? (
              <p className="text-[12px] text-slate-500">Nothing recorded yet.</p>
            ) : (
              <div className="space-y-1.5">
                {data.events.map((e) => (
                  <div key={e.id} className="flex items-center gap-2 rounded-xl bg-white/[0.04] px-2.5 py-1.5">
                    <span className="shrink-0 rounded-md bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">{e.kind}</span>
                    <span className="min-w-0 flex-1 truncate text-[12px] text-slate-200">
                      {e.who}
                      {e.detail ? ` · ${e.detail}` : ""}
                    </span>
                    <span className="hidden shrink-0 text-[11px] text-slate-500 sm:inline">{e.path}</span>
                    <span className="shrink-0 text-[11px] tabular-nums text-slate-500">{ago(e.at, now)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </main>
    </div>
  );
}
