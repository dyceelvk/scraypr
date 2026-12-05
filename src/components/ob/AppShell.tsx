"use client";

/**
 * The option-A shell, wired to the live app.
 *
 * This is the frame the whole product now sits in — the design chosen on
 * 2 Dec 2026 (option A): a persistent sidebar on desktop grouped
 * Play / Talk / You, a quiet top bar with the screen's own title, and the
 * 5-destination bottom bar on mobile. Everything inside is the real app:
 * live fixtures, real SportyBet codes, real points, real chat.
 *
 * Rules kept from the original brand direction: the existing Sportykit logo is
 * used untouched, and no star or sparkle glyph appears anywhere.
 */

import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import {
  Bell,
  Calendar,
  Compass,
  Crown,
  Gift,
  Layers,
  MessageSquare,
  Search,
  Ticket,
  User as UserIcon,
  X,
} from "lucide-react";
import { AiOrb, PointsIcon } from "./icons";
import { SportykitLogo } from "../SportykitGraphics";
import { cn } from "@/lib/cn";
import type { ScreenId } from "../AuthScreens";
import { ThemeToggle } from "@/components/ThemeToggle";

export const SCREEN_META: Partial<Record<ScreenId, { title: string; subtitle: string }>> = {
  explore: { title: "Explore", subtitle: "Leagues, clubs and the fixtures worth a look" },
  aipicks: { title: "AI Picks", subtitle: "What the engine built from today's board" },
  home: { title: "Home", subtitle: "Today at a glance" },
  fixtures: { title: "Fixtures", subtitle: "Every priced match, with the model's read" },
  analysis: { title: "Match analysis", subtitle: "Probabilities, stats, prices and the AI brief" },
  booking: { title: "Booking slip", subtitle: "Build it, price it, mint the code" },
  chat: { title: "Chat", subtitle: "Ask the analyst or join the matchday rooms" },
  insights: { title: "Insights", subtitle: "Form, trends and the model's track record" },
  leagues: { title: "Leagues", subtitle: "Competitions and tables" },
  account: { title: "Account", subtitle: "Profile, preferences and the app install" },
  premium: { title: "Premium", subtitle: "Plans, limits and what they unlock" },
  settings: { title: "Settings", subtitle: "Notifications, privacy and your data" },
  admin: { title: "Operator console", subtitle: "Streams and delivery" },
  messages: { title: "Messages", subtitle: "Direct threads" },
};

interface NavItem {
  id: ScreenId;
  label: string;
  icon: ComponentType<{ className?: string }>;
  group: "play" | "talk" | "you";
  badge?: number;
}

export interface ShellProps {
  screen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  signedIn: boolean;
  username?: string;
  points?: number;
  premium?: boolean;
  slipCount?: number;
  unreadChat?: number;
  onOpenPremium?: () => void;
  onOpenAccount?: () => void;
  onOpenSlip?: () => void;
  onSearch?: (query: string) => void;
}

function navItems(props: ShellProps): NavItem[] {
  return [
    { id: "explore", label: "Kwov", icon: Compass, group: "play" },
    { id: "aipicks", label: "AI Picks", icon: AiOrb as unknown as NavItem["icon"], group: "play" },
    { id: "fixtures", label: "Fixtures", icon: Calendar, group: "play" },
    { id: "booking", label: "Board", icon: Ticket, group: "play", badge: props.slipCount },
    { id: "chat", label: "Chat", icon: MessageSquare, group: "talk", badge: props.unreadChat },
    { id: "account", label: "Account", icon: UserIcon, group: "you" },
    { id: "premium", label: "Premium", icon: Crown, group: "you" },
  ];
}

const GROUPS: { key: NavItem["group"]; label: string }[] = [
  { key: "play", label: "Play" },
  { key: "talk", label: "Talk" },
  { key: "you", label: "You" },
];

function isActive(screen: ScreenId, id: ScreenId): boolean {
  if (screen === id) return true;
  if (screen === "analysis" && id === "fixtures") return true;
  if (screen === "home" && id === "aipicks") return true;
  if ((screen === "settings" || screen === "admin") && id === "account") return true;
  return false;
}

/* ─────────────────────────────── Sidebar ─────────────────────────────── */

export function Sidebar(props: ShellProps) {
  const items = navItems(props);
  const progress = Math.min(100, Math.round(((props.points ?? 0) / 2600) * 100));

  return (
    <aside
      aria-label="Sportykit navigation"
      className="hidden lg:flex lg:w-[258px] lg:shrink-0 lg:flex-col lg:min-h-0 lg:overflow-y-auto no-scrollbar border-r border-white/6 bg-ink-950/60"
    >
      <div className="flex h-14 items-center gap-2 px-4">
        <button
          type="button"
          onClick={() => props.onNavigate("explore")}
          className="flex items-center gap-2.5 cursor-pointer"
          aria-label="Sportykit — go to Explore"
        >
          <SportykitLogo size={26} />
          <span className="font-display text-[15.5px] font-bold tracking-tight text-white">Sportykit</span>
        </button>
      </div>

      <nav className="space-y-4 px-2.5 py-1.5">
        {GROUPS.map((group) => (
          <div key={group.key}>
            <div className="px-2.5 pb-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {items
                .filter((item) => item.group === group.key)
                .map((item) => {
                  const Icon = item.icon;
                  const active = isActive(props.screen, item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => props.onNavigate(item.id)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium transition-colors cursor-pointer",
                        active ? "text-white" : "text-slate-400 hover:bg-white/[0.03] hover:text-slate-100"
                      )}
                    >
                      {active && (
                        <span className="absolute inset-0 rounded-xl bg-gradient-to-r from-cyan-400/14 via-blue-500/12 to-violet-500/10 ring-1 ring-cyan-300/20" />
                      )}
                      <Icon className={cn("relative z-10 h-4 w-4", active && "text-cyan-200")} />
                      <span className="relative z-10 truncate">{item.label}</span>
                      {item.badge ? (
                        <span className="num relative z-10 ml-auto rounded-full bg-rose-500/90 px-1.5 text-[10.5px] font-bold text-white">
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </nav>

      <div className="mt-1.5 space-y-1.5 px-2.5 pb-3">
        {props.signedIn && (
          <div className="panel rounded-xl p-3">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">Points</span>
              <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-200 ring-1 ring-violet-400/30">
                {(props.points ?? 0) >= 5000 ? "Elite" : (props.points ?? 0) >= 2600 ? "Analyst" : "Starter"}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <PointsIcon size={16} />
              <span className="num font-display text-xl font-bold text-white">{(props.points ?? 0).toLocaleString()}</span>
              <span className="text-[11px] text-slate-500">pts</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/8">
              <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-500" style={{ width: `${progress}%` }} />
            </div>
            <div className="mt-1 text-[10.5px] text-slate-500">{Math.max(0, 2600 - (props.points ?? 0))} to Analyst</div>
          </div>
        )}

        {/* Sportykit is free while it is being built. No plan, no upgrade path —
            the whole product is unlocked for everybody who signs in. */}
        <div className="rounded-xl bg-brand-soft p-3 ring-1 ring-[var(--sf-line)]">
          <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-white">
            <Crown className="h-3.5 w-3.5 text-emerald-300" />
            Free while we build
          </div>
          <p className="mt-1 text-[10.5px] leading-snug text-slate-300">
            Every code band, the research pass and the whole board — no plan, no card, no limit to buy.
          </p>
        </div>

        <button
          type="button"
          onClick={() => props.onNavigate("chat")}
          className="flex w-full items-center gap-2 rounded-xl border border-white/8 px-2.5 py-2 text-left cursor-pointer hover:border-cyan-300/30"
        >
          <Gift className="h-4 w-4 text-cyan-300" />
          <span className="min-w-0">
            <span className="block text-[12.5px] font-semibold text-slate-100">Need help?</span>
            <span className="block truncate text-[11px] text-slate-500">Ask the analyst in chat</span>
          </span>
        </button>
      </div>
    </aside>
  );
}

/* ─────────────────────────────── Top bar ─────────────────────────────── */

export function TopBar(props: ShellProps) {
  const meta = SCREEN_META[props.screen] ?? { title: "Sportykit", subtitle: "Predict • Win • Enjoy" };
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  // ⌘K / Ctrl-K focuses search — the same shortcut the design advertises.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
      if (event.key === "Escape") inputRef.current?.blur();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const submit = () => {
    const q = query.trim();
    if (!q) return;
    // Real behaviour: hand the query to the app, which opens Fixtures filtered.
    props.onSearch?.(q);
  };

  return (
    <header className="z-40 flex shrink-0 items-center gap-2.5 border-b border-white/6 bg-ink-950/80 px-4 py-2 backdrop-blur-xl sm:px-5">
      <div className="flex items-center gap-3 lg:hidden">
        <button
          type="button"
          onClick={() => props.onNavigate("explore")}
          aria-label="Sportykit home"
          className="cursor-pointer"
        >
          <SportykitLogo size={28} />
        </button>
      </div>

      {/* Screen title lives here on desktop; on mobile the screen's own hero
          already carries the title, so the bar stays quiet. */}
      <div className="hidden min-w-0 lg:block">
        <h1 className="truncate font-display text-[15px] font-bold tracking-tight text-white">{meta.title}</h1>
        <p className="truncate text-[11px] text-slate-500">{meta.subtitle}</p>
      </div>

      <div className="ml-auto flex min-w-0 items-center gap-2">
        <ThemeToggle compact />
        {props.signedIn && (
        <div className="hidden items-center gap-2 rounded-xl bg-ink-800/80 px-3 py-2 ring-1 ring-white/8 sm:flex sm:w-[260px] lg:w-[300px] focus-within:ring-cyan-300/40">
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
            }}
            placeholder="Search clubs, leagues, matches…"
            aria-label="Search fixtures"
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-slate-100 outline-none placeholder:text-slate-500"
          />
          {query ? (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="cursor-pointer text-slate-500">
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="rounded border border-white/10 px-1 text-[10px] text-slate-500">⌘K</kbd>
          )}
        </div>
        )}

        {props.signedIn && (
          <>
            <button
              type="button"
              onClick={props.onOpenAccount}
              aria-label={`${(props.points ?? 0).toLocaleString()} points`}
              className="flex h-8 items-center gap-1.5 rounded-full border border-[var(--sf-line)] bg-[var(--sf-field)] px-2.5 text-[11.5px] text-[var(--sf-ink)] cursor-pointer"
            >
              <PointsIcon size={13} />
              <span className="font-mono text-[11px] tabular-nums">{(props.points ?? 0).toLocaleString()}</span>
              <span className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-[var(--sf-quiet)]">pts</span>
            </button>

            <button
              type="button"
              onClick={props.onOpenPremium}
              className={cn(
                "hidden h-8 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-semibold ring-1 sm:flex cursor-pointer",
                props.premium
                  ? "bg-emerald-500/12 text-emerald-200 ring-emerald-400/35"
                  : "bg-ink-700/80 text-slate-200 ring-white/10 hover:ring-white/20"
              )}
            >
              <Crown className="h-3.5 w-3.5" />
              {props.premium ? "Premium" : "Upgrade"}
            </button>

            <button
              type="button"
              onClick={props.onOpenAccount}
              className="flex h-8 items-center gap-1.5 rounded-full bg-ink-800 pl-1 pr-2 text-[11.5px] ring-1 ring-white/10 cursor-pointer"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--sf-line2)] bg-[var(--sf-raise)] text-[11px] font-semibold text-[var(--sf-ink)]">
                {(props.username ?? "S").charAt(0).toUpperCase()}
              </span>
              <span className="hidden max-w-[92px] truncate text-[12.5px] font-semibold text-slate-200 sm:inline">
                {props.username ?? "You"}
              </span>
            </button>
          </>
        )}
      </div>
    </header>
  );
}

/* ────────────────────────────── Bottom nav ────────────────────────────── */

export function BottomNav(props: ShellProps) {
  const items = useMemo(
    () =>
      [
        { id: "explore" as ScreenId, label: "Kwov", icon: Compass },
        { id: "fixtures" as ScreenId, label: "Fixtures", icon: Calendar },
        { id: "booking" as ScreenId, label: "Board", icon: Ticket, badge: props.slipCount },
        { id: "chat" as ScreenId, label: "Chat", icon: MessageSquare, badge: props.unreadChat },
        { id: "account" as ScreenId, label: "Account", icon: UserIcon },
      ] satisfies { id: ScreenId; label: string; icon: NavItem["icon"]; badge?: number }[],
    [props.slipCount, props.unreadChat]
  );

  return (
    <nav
      aria-label="Primary"
      className="z-30 w-full shrink-0 border-t border-white/8 bg-ink-950/95 px-2 py-1 backdrop-blur-xl lg:hidden"
      style={{ paddingBottom: "max(0.375rem, env(safe-area-inset-bottom))" }}
    >
      <div className="grid grid-cols-5 items-center">
        {items.map((item) => {
          const Icon = item.icon;
          const active = isActive(props.screen, item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => props.onNavigate(item.id)}
              aria-current={active ? "page" : undefined}
              className="relative flex cursor-pointer flex-col items-center gap-0.5 py-1"
            >
              <span
                className={cn(
                  "relative flex h-7 w-11 items-center justify-center rounded-lg transition-colors",
                  active
                    ? "bg-[var(--sf-raise)] text-[var(--sf-ink)] ring-1 ring-inset ring-[var(--sf-line2)]"
                    : "text-slate-400"
                )}
              >
                <Icon className="h-[18px] w-[18px]" />
                {item.badge ? (
                  <span className="num absolute -right-1 -top-1 min-w-[16px] rounded-full bg-rose-500 px-1 text-[10px] font-extrabold leading-4 text-white">
                    {item.badge}
                  </span>
                ) : null}
              </span>
              <span className={cn("text-[10px] font-semibold", active ? "text-cyan-300" : "text-slate-400")}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Desktop-only hint strip under the content (kept minimal on purpose). */
export function ShellFooter({ children }: { children?: ReactNode }) {
  return (
    <div className="hidden lg:flex items-center gap-2 px-6 py-3 text-[11px] text-slate-600">
      <Layers className="h-3 w-3" />
      {children ?? "Real fixtures · real bookmaker odds · codes you can load in SportyBet · 18+"}
      <Bell className="ml-auto h-3 w-3" />
    </div>
  );
}
