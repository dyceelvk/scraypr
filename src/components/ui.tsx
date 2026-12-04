"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { fixtureById, fmtOdds, type Fixture } from "@/lib/data";
import { sportyLink } from "@/lib/analysis";
import { useStore } from "./store";
import { IconBot, IconCheck, IconCopy, IconExternal, IconRefresh, IconX } from "./icons";

export const cn = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/* ---------- avatar ---------- */
export function Avatar({ name, color, size = 34, ring }: { name: string; color: string; size?: number; ring?: boolean }) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span
      className={cn("inline-flex items-center justify-center rounded-full font-display font-bold flex-none", ring && "ring-2 ring-offset-2 ring-offset-ink")}
      style={{ width: size, height: size, background: `${color}22`, color, border: `1px solid ${color}55`, fontSize: size * 0.36, ...(ring ? { ["--tw-ring-color" as string]: `${color}66` } : {}) }}
    >
      {initials}
    </span>
  );
}

export function TeamCrest({ short, color, size = 30 }: { short: string; color: string; size?: number }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-lg font-display font-bold flex-none"
      style={{ width: size, height: size, background: `${color}1e`, color, border: `1px solid ${color}44`, fontSize: size * 0.3 }}
    >
      {short}
    </span>
  );
}

/* ---------- badges ---------- */
export function Badge({ tone = "volt", children }: { tone?: "volt" | "amber" | "live" | "cyan" | "mute"; children: ReactNode }) {
  const map = {
    volt: "bg-volt/10 text-volt border-volt/40",
    amber: "bg-amber/10 text-amber border-amber/40",
    live: "bg-live/10 text-live border-live/40",
    cyan: "bg-cyan/10 text-cyan border-cyan/40",
    mute: "bg-panel2 text-mute border-line",
  } as const;
  return <span className={cn("tag inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5", map[tone])}>{children}</span>;
}

export function LiveBadge({ minute }: { minute?: number }) {
  return (
    <span className="inline-flex items-center gap-2 text-live font-mono text-xs font-semibold">
      <span className="live-dot" />
      {minute ? `${minute}’` : "LIVE"}
    </span>
  );
}

/* ---------- section head ---------- */
export function SectionHead({ icon, title, sub, right }: { icon?: ReactNode; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 mb-4">
      <div className="flex items-center gap-3">
        {icon && <span className="text-volt">{icon}</span>}
        <div>
          <h2 className="font-display font-bold text-lg leading-tight">{title}</h2>
          {sub && <p className="text-mute text-xs mt-0.5">{sub}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}

/* ---------- modal ---------- */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const fn = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-ink/80 backdrop-blur-sm" />
      <div className={cn("panel relative w-full p-5 fadeup max-h-[86vh] overflow-y-auto", wide ? "max-w-2xl" : "max-w-md")} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display font-bold text-base">{title}</h3>
          <button className="text-mute hover:text-fog transition-colors cursor-pointer" onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------- confidence ---------- */
export function ConfidenceBar({ value, tone }: { value: number; tone?: "volt" | "amber" | "live" | "cyan" }) {
  const t = tone ?? (value >= 72 ? "volt" : value >= 58 ? "amber" : "live");
  const color = { volt: "var(--color-volt)", amber: "var(--color-amber)", live: "var(--color-live)", cyan: "var(--color-cyan)" }[t];
  return (
    <div className="flex items-center gap-2.5 w-full">
      <div className="h-1.5 rounded-full bg-line flex-1 overflow-hidden">
        <div className="h-full rounded-full barfill" style={{ width: `${value}%`, background: color }} />
      </div>
      <span className="font-mono text-xs font-semibold w-9 text-right" style={{ color }}>
        {value}%
      </span>
    </div>
  );
}

export function ProbSplit({ h, d, a }: { h: number; d: number; a: number }) {
  const total = h + d + a;
  return (
    <div className="w-full">
      <div className="flex h-2 rounded-full overflow-hidden bg-line">
        <div className="barfill" style={{ width: `${(h / total) * 100}%`, background: "var(--color-volt)" }} />
        <div className="barfill" style={{ width: `${(d / total) * 100}%`, background: "var(--color-mute2)" }} />
        <div className="barfill" style={{ width: `${(a / total) * 100}%`, background: "var(--color-cyan)" }} />
      </div>
      <div className="flex justify-between font-mono text-[10px] text-mute mt-1">
        <span className="text-volt">H {Math.round((h / total) * 100)}%</span>
        <span>D {Math.round((d / total) * 100)}%</span>
        <span className="text-cyan">A {Math.round((a / total) * 100)}%</span>
      </div>
    </div>
  );
}

/* ---------- sporty code card ---------- */
export function CodeCard({ code, onRecheck, rechecking, note }: { code: string; onRecheck?: () => void; rechecking?: boolean; note?: string }) {
  const { toast } = useStore();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    toast(`Code ${code} copied — load it on SportyBet`, "amber");
    setTimeout(() => setCopied(false), 2200);
  };
  return (
    <div className="panel p-4 border-amber/30" style={{ background: "linear-gradient(150deg, rgba(242,178,62,0.08), rgba(12,19,15,0.4))" }}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="tag text-amber">SportyBet booking code</span>
        <span className="font-mono text-[10px] text-mute">expires at first kickoff</span>
      </div>
      <div className="font-mono text-3xl font-bold tracking-[0.3em] text-amber code-glow text-center py-2 select-all">{code}</div>
      {note && <p className="text-[11px] text-mute text-center mb-2">{note}</p>}
      <div className="grid grid-cols-3 gap-2 mt-2">
        <button className="btn btn-ghost !px-2 text-xs" onClick={copy}>
          {copied ? <IconCheck size={15} /> : <IconCopy size={15} />}
          {copied ? "Copied" : "Copy code"}
        </button>
        <a className="btn btn-sporty !px-2 text-xs" href={sportyLink(code)} target="_blank" rel="noreferrer" onClick={() => toast("Opening SportyBet with your code loaded", "live")}>
          Use on Sporty <IconExternal size={14} />
        </a>
        {onRecheck ? (
          <button className={cn("btn btn-cyan !px-2 text-xs spin-hover", rechecking && "opacity-60 pointer-events-none")} onClick={onRecheck}>
            <IconRefresh size={15} />
            {rechecking ? "Checking" : "Recheck"}
          </button>
        ) : (
          <span className="btn btn-ghost !px-2 text-xs opacity-40 pointer-events-none">
            <IconCheck size={15} /> Locked
          </span>
        )}
      </div>
    </div>
  );
}

/* ---------- match row with odds ---------- */
export function MatchRow({ f, compact }: { f: Fixture; compact?: boolean }) {
  const { add, has, toast } = useStore();
  const pick = (side: "h" | "d" | "a") => {
    const label = side === "h" ? `${f.home} win` : side === "d" ? "Draw" : `${f.away} win`;
    const p = { fixtureId: f.id, match: `${f.home} vs ${f.away}`, market: "1X2", pick: label, odds: f.odds[side] };
    add(p);
    toast(`${label} added to slip · ${fmtOdds(f.odds[side])}`, "volt");
  };
  return (
    <div className={cn("panel panel-hover p-3", compact && "!p-2.5")}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="tag text-mute2">{f.leagueTag}</span>
        {f.status === "live" ? <LiveBadge minute={f.minute} /> : f.status === "ft" ? <span className="font-mono text-[10px] text-mute">FT</span> : <span className="font-mono text-[10px] text-mute">{f.day === "tomorrow" ? "TMW " : ""}{f.kickoff}</span>}
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <TeamCrest short={f.homeShort} color={f.homeColor} size={26} />
          <span className="text-sm font-semibold truncate">{f.home}</span>
        </div>
        <span className="font-mono text-sm font-bold text-fog flex-none">{f.status === "upcoming" ? "–" : `${f.hs}`}</span>
      </div>
      <div className="flex items-center justify-between gap-2 mt-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <TeamCrest short={f.awayShort} color={f.awayColor} size={26} />
          <span className="text-sm font-semibold truncate">{f.away}</span>
        </div>
        <span className="font-mono text-sm font-bold text-fog flex-none">{f.status === "upcoming" ? "–" : `${f.as}`}</span>
      </div>
      {f.status !== "ft" && (
        <div className="grid grid-cols-3 gap-1.5 mt-2.5">
          {(["h", "d", "a"] as const).map((side) => {
            const label = side === "h" ? `${f.home} win` : side === "d" ? "Draw" : `${f.away} win`;
            return (
              <button key={side} className={cn("odds", has(f.id, label) && "odds-on")} onClick={() => pick(side)}>
                <small>{side === "h" ? "1" : side === "d" ? "X" : "2"}</small>
                <b>{fmtOdds(f.odds[side])}</b>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- bot avatar ---------- */
export function BotAvatar({ color, size = 34 }: { color: string; size?: number }) {
  return (
    <span className="inline-flex items-center justify-center rounded-xl flex-none" style={{ width: size, height: size, background: `${color}14`, color, border: `1px solid ${color}44` }}>
      <IconBot size={size * 0.62} />
    </span>
  );
}

/* ---------- count-up stat ---------- */
export function useCountUp(target: number, duration = 800) {
  const [val, setVal] = useState(0);
  const ref = useRef(target);
  useEffect(() => {
    ref.current = target;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(ref.current * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

export function StatCard({ label, value, icon, tone = "volt", suffix }: { label: string; value: number; icon: ReactNode; tone?: "volt" | "amber" | "live" | "cyan"; suffix?: string }) {
  const v = useCountUp(value);
  const color = { volt: "text-volt", amber: "text-amber", live: "text-live", cyan: "text-cyan" }[tone];
  return (
    <div className="panel panel-hover p-4">
      <div className={cn("flex items-center justify-between mb-2", color)}>
        <span className="tag text-mute">{label}</span>
        {icon}
      </div>
      <div className="font-display font-bold text-3xl">
        {v.toLocaleString()}
        {suffix && <span className="text-sm text-mute font-body font-normal ml-1">{suffix}</span>}
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, sub }: { icon: ReactNode; title: string; sub?: string }) {
  return (
    <div className="panel p-8 text-center">
      <div className="text-mute2 flex justify-center mb-3">{icon}</div>
      <p className="font-display font-semibold text-sm">{title}</p>
      {sub && <p className="text-mute text-xs mt-1 max-w-xs mx-auto">{sub}</p>}
    </div>
  );
}

export function ResponsibleNote() {
  return (
    <p className="text-[10px] text-mute2 leading-relaxed">
      18+ · Predictions are probabilities from statistical models — no outcome is ever guaranteed. Stake only what you can afford to lose. Play responsibly.
    </p>
  );
}

export function fixtureLabel(id: string) {
  const f = fixtureById(id);
  return f ? `${f.home} vs ${f.away}` : id;
}