"use client";
import { useCallback, useEffect, useState } from "react";
import { Avatar, Badge, SectionHead, StatCard, cn } from "@/components/ui";
import { IconBot, IconGlobe, IconHive, IconLock, IconLogout, IconRefresh, IconShield, IconSignal, IconTicket, IconTrace, IconTrophy, IconUsers } from "@/components/icons";

type AdminUser = { id: number; handle: string; name: string; code: string; color: string; city: string; country: string; region: string; ip: string; online: boolean; lastSeen: string };
type Tele = { id: number; handle: string; ip: string; city: string; country: string; region: string; path: string; ua: string; createdAt: string };
type Job = { id: number; agent: string; kind: string; label: string; status: string; createdAt: string };
type AdminSlip = { id: number; code: string; status: string; stake: number; totalOdds: number; legs: { pick: string; status: string }[] };
type Overview = {
  stats: { totalUsers: number; onlineNow: number; countries: number; communities: number; slipsTraced: number; slipsWon: number; slipsCut: number; slipsLost: number; pageViews: number };
  regions: { country: string; count: number }[];
  users: AdminUser[];
  telemetry: Tele[];
  jobs: Job[];
  slips: AdminSlip[];
};

const TABS = ["Overview", "Users", "Telemetry", "Bots & traces"] as const;
const fmtAgo = (d: string) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h`;
  return `${Math.floor(mins / 1440)}d`;
};

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [shake, setShake] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401) {
        setAuthed(false);
        return;
      }
      const json = (await res.json()) as Overview;
      setData(json);
      setAuthed(true);
    } catch {
      setAuthed(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!authed) return;
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [authed, load]);

  const login = async () => {
    setLoading(true);
    setErr("");
    try {
      const res = await fetch("/api/admin/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
      if (res.ok) {
        await load();
      } else {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setErr(j.error ?? "Invalid credentials");
        setShake(true);
        setTimeout(() => setShake(false), 450);
      }
    } catch {
      setErr("Login failed — try again");
    }
    setLoading(false);
  };

  const logout = async () => {
    await fetch("/api/admin/login", { method: "DELETE" }).catch(() => {});
    setAuthed(false);
    setData(null);
    setPassword("");
  };

  if (authed === null) return <div className="panel p-10 text-center text-mute text-sm">Checking clearance…</div>;

  if (!authed)
    return (
      <div className="max-w-sm mx-auto mt-10">
        <div className={cn("panel p-6", shake && "shake")}>
          <div className="text-live flex justify-center mb-3"><IconShield size={44} /></div>
          <h1 className="font-display font-bold text-xl text-center">Admin console</h1>
          <p className="text-mute text-xs text-center mt-1 mb-5 flex items-center justify-center gap-1.5">
            <IconLock size={12} /> Restricted — owner access only
          </p>
          <div className="space-y-3">
            <input className="input" type="email" placeholder="Admin email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
            <input className="input" type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && login()} autoComplete="current-password" />
            {err && <p className="text-live text-xs font-semibold">{err}</p>}
            <button className="btn btn-volt w-full" onClick={login} disabled={loading}>
              <IconShield size={16} /> {loading ? "Verifying…" : "Enter console"}
            </button>
          </div>
        </div>
      </div>
    );

  if (!data) return <div className="panel p-10 text-center text-mute text-sm">Loading console…</div>;

  const maxRegion = Math.max(...data.regions.map((r) => r.count), 1);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="text-live"><IconShield size={26} /></span>
          <div>
            <h1 className="font-display font-bold text-xl">SCRAYPR Admin</h1>
            <p className="font-mono text-[10px] text-mute2">rielinos console · server-side request analytics · admin-only visibility</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-ghost !py-1.5 text-xs spin-hover" onClick={load}><IconRefresh size={14} /> Refresh</button>
          <button className="btn btn-ghost !py-1.5 text-xs hover:!border-live/50 hover:!text-live" onClick={logout}><IconLogout size={14} /> Sign out</button>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button key={t} className={cn("chip", tab === t && "chip-on")} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>

      {tab === "Overview" && (
        <div className="space-y-5 fadeup">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <StatCard label="Total users" value={data.stats.totalUsers} icon={<IconUsers size={18} />} tone="volt" />
            <StatCard label="Online now" value={data.stats.onlineNow} icon={<IconSignal size={18} />} tone="cyan" />
            <StatCard label="Countries" value={data.stats.countries} icon={<IconGlobe size={18} />} tone="amber" />
            <StatCard label="Communities" value={data.stats.communities} icon={<IconHive size={18} />} tone="cyan" />
            <StatCard label="Slips traced" value={data.stats.slipsTraced} icon={<IconTicket size={18} />} tone="volt" />
            <StatCard label="Won" value={data.stats.slipsWon} icon={<IconTrophy size={18} />} tone="volt" />
            <StatCard label="Cut" value={data.stats.slipsCut} icon={<IconTrace size={18} />} tone="amber" />
            <StatCard label="Lost" value={data.stats.slipsLost} icon={<IconTrace size={18} />} tone="live" />
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="panel p-4">
              <SectionHead icon={<IconGlobe size={17} />} title="Where users are from" sub="Derived from request geo + profile region" />
              <div className="space-y-2.5">
                {data.regions.map((r) => (
                  <div key={r.country} className="flex items-center gap-3">
                    <span className="text-xs font-semibold w-32 truncate">{r.country}</span>
                    <div className="flex-1 h-2 rounded-full bg-line overflow-hidden">
                      <div className="h-full bg-volt rounded-full barfill" style={{ width: `${(r.count / maxRegion) * 100}%` }} />
                    </div>
                    <span className="font-mono text-xs text-mute w-6 text-right">{r.count}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="panel p-4 bg-ink/70">
              <SectionHead icon={<IconBot size={17} />} title="Bot activity" sub="Latest agent jobs" />
              <div className="space-y-1.5 font-mono text-[10px]">
                {data.jobs.slice(0, 8).map((j) => (
                  <p key={j.id} className="console-line truncate">
                    <span className="text-mute2">{fmtAgo(j.createdAt)} </span>
                    <span className={j.agent === "scout" ? "text-volt" : j.agent === "tactico" ? "text-cyan" : j.agent === "closer" ? "text-amber" : "text-live"}>[{j.agent}]</span>{" "}
                    <span className="text-mute">{j.label}</span>
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "Users" && (
        <div className="panel overflow-hidden fadeup">
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[760px]">
              <thead>
                <tr className="border-b border-line text-left">
                  {["User", "Profile code", "Region", "IP", "Last seen", "Status"].map((h) => (
                    <th key={h} className="tag text-mute2 font-semibold px-4 py-3">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id} className="border-b border-line/60 last:border-0 hover:bg-panel2/50 transition-colors">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={u.name} color={u.color} size={28} />
                        <div>
                          <p className="font-semibold">{u.name}</p>
                          <p className="font-mono text-[9px] text-mute2">@{u.handle}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-amber">{u.code}</td>
                    <td className="px-4 py-2.5 text-mute">{u.city ? `${u.city}, ` : ""}{u.country || "—"}</td>
                    <td className="px-4 py-2.5 font-mono text-mute2">{u.ip || "—"}</td>
                    <td className="px-4 py-2.5 font-mono text-mute2">{fmtAgo(u.lastSeen)}</td>
                    <td className="px-4 py-2.5">{u.online ? <Badge tone="volt">ONLINE</Badge> : <Badge tone="mute">AWAY</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "Telemetry" && (
        <div className="space-y-3 fadeup">
          <p className="text-[11px] text-mute2 font-mono">Standard server-side request log — IP, coarse geo, path. {data.stats.pageViews} recent events.</p>
          <div className="panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[720px]">
                <thead>
                  <tr className="border-b border-line text-left">
                    {["When", "User", "Path", "IP", "Region", "Agent"].map((h) => (
                      <th key={h} className="tag text-mute2 font-semibold px-4 py-3">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.telemetry.map((t) => (
                    <tr key={t.id} className="border-b border-line/60 last:border-0 hover:bg-panel2/50 transition-colors">
                      <td className="px-4 py-2 font-mono text-mute2">{fmtAgo(t.createdAt)}</td>
                      <td className="px-4 py-2 font-semibold">@{t.handle}</td>
                      <td className="px-4 py-2 font-mono text-cyan">{t.path}</td>
                      <td className="px-4 py-2 font-mono text-mute2">{t.ip || "—"}</td>
                      <td className="px-4 py-2 text-mute">{t.city ? `${t.city}, ` : ""}{t.country || "—"}</td>
                      <td className="px-4 py-2 text-mute2 max-w-[220px] truncate">{t.ua}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "Bots & traces" && (
        <div className="grid lg:grid-cols-[1fr_340px] gap-4 items-start fadeup">
          <div className="panel p-4 bg-ink/80">
            <SectionHead icon={<IconBot size={17} />} title="Agent console" sub="Live job stream from Scout, Tactico, Closer and Tracer" />
            <div className="space-y-2 font-mono text-[11px] max-h-[480px] overflow-y-auto">
              {data.jobs.map((j) => (
                <div key={j.id} className="console-line flex gap-2 items-start">
                  <span className="text-mute2 flex-none w-8">{fmtAgo(j.createdAt)}</span>
                  <span className={cn("flex-none w-16", j.agent === "scout" ? "text-volt" : j.agent === "tactico" ? "text-cyan" : j.agent === "closer" ? "text-amber" : "text-live")}>[{j.agent}]</span>
                  <span className="text-mute flex-1">{j.label}</span>
                  <span className={cn("flex-none tag", j.status === "done" ? "text-volt" : j.status === "running" ? "text-amber" : "text-mute2")}>{j.status}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="panel p-4">
            <SectionHead icon={<IconTrace size={17} />} title="Slip traces" />
            <div className="space-y-2.5">
              {data.slips.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2 panel !bg-ink/50 p-2.5">
                  <div>
                    <p className="font-mono text-amber text-xs font-bold tracking-widest">{s.code}</p>
                    <p className="text-[9px] text-mute2 font-mono">{s.legs.length} legs · {s.totalOdds.toFixed(2)} odds</p>
                  </div>
                  <Badge tone={s.status === "won" ? "volt" : s.status === "cut" ? "amber" : s.status === "lost" ? "live" : s.status === "live" ? "live" : "cyan"}>{s.status.toUpperCase()}</Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}