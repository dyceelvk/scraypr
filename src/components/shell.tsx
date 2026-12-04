"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { FIXTURES } from "@/lib/data";
import { useStore } from "./store";
import { Avatar, cn } from "./ui";
import { IconBall, IconBot, IconChat, IconGrid, IconHive, IconPlay, IconRadar, IconSearch, IconShield, IconTicket } from "./icons";

const NAV = [
  { href: "/", label: "Explore", Icon: IconRadar },
  { href: "/videos", label: "Videos", Icon: IconPlay },
  { href: "/pictures", label: "Pictures", Icon: IconGrid },
  { href: "/bots", label: "Bots", Icon: IconBot },
  { href: "/slips", label: "Slips", Icon: IconTicket },
  { href: "/communities", label: "Communities", Icon: IconHive },
  { href: "/chat", label: "Chat", Icon: IconChat },
];

const MOBILE_NAV = NAV.slice(0, 5);

function Ticker() {
  const items = FIXTURES.filter((f) => f.status !== "upcoming").concat(FIXTURES.filter((f) => f.status === "upcoming" && f.day === "today"));
  const row = (key: string) => (
    <div className="flex gap-10 items-center" key={key}>
      {items.map((f) => (
        <span key={`${key}-${f.id}`} className="inline-flex items-center gap-2 font-mono text-[11px] text-mute whitespace-nowrap">
          <span className="tag text-mute2">{f.leagueTag}</span>
          <span className="text-fog font-semibold">{f.homeShort}</span>
          {f.status === "upcoming" ? <span className="text-mute2">{f.kickoff}</span> : <span className={f.status === "live" ? "text-volt font-bold" : "text-fog"}>{f.hs}–{f.as}</span>}
          <span className="text-fog font-semibold">{f.awayShort}</span>
          {f.status === "live" && (
            <span className="inline-flex items-center gap-1.5 text-live">
              <span className="live-dot" />
              {f.minute}’
            </span>
          )}
          {f.status === "ft" && <span className="text-mute2">FT</span>}
        </span>
      ))}
    </div>
  );
  return (
    <div className="tickerwrap border-b border-line bg-pitch/60 py-1.5">
      <div className="ticker">
        {row("a")}
        {row("b")}
      </div>
    </div>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { legs, toasts } = useStore();
  const [q, setQ] = useState("");
  const [online, setOnline] = useState(137);

  useEffect(() => {
    fetch("/api/telemetry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: pathname }) }).catch(() => {});
  }, [pathname]);

  useEffect(() => {
    const t = setInterval(() => setOnline((n) => Math.max(120, n + (Math.random() > 0.5 ? 1 : -1) * Math.ceil(Math.random() * 3))), 7000);
    return () => clearInterval(t);
  }, []);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const title = NAV.find((n) => isActive(n.href))?.label ?? (pathname.startsWith("/admin") ? "Admin Console" : "Scraypr");

  return (
    <div className="min-h-dvh lg:pl-[76px]">
      {/* desktop rail */}
      <aside className="hidden lg:flex fixed left-0 top-0 bottom-0 w-[76px] flex-col items-center border-r border-line bg-pitch/80 z-50 py-4">
        <Link href="/" className="text-volt mb-6" aria-label="Scraypr home">
          <IconBall size={34} />
        </Link>
        <nav className="flex flex-col gap-1.5 flex-1">
          {NAV.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "relative group flex flex-col items-center gap-1 rounded-xl px-2.5 py-2 transition-colors",
                isActive(href) ? "text-volt bg-volt/10" : "text-mute hover:text-fog hover:bg-panel2"
              )}
            >
              {isActive(href) && <span className="absolute left-[-13px] top-2 bottom-2 w-[3px] rounded-full bg-volt" />}
              <span className="relative">
                <Icon size={21} />
                {href === "/slips" && legs.length > 0 && (
                  <span className="absolute -top-1.5 -right-2 bg-amber text-ink text-[9px] font-bold rounded-full min-w-[15px] h-[15px] flex items-center justify-center px-0.5">{legs.length}</span>
                )}
              </span>
              <span className="text-[9px] font-semibold tracking-wide">{label}</span>
            </Link>
          ))}
        </nav>
        <Link href="/admin" className={cn("flex flex-col items-center gap-1 rounded-xl px-2.5 py-2 mt-2", pathname.startsWith("/admin") ? "text-live bg-live/10" : "text-mute2 hover:text-live")} aria-label="Admin console">
          <IconShield size={20} />
          <span className="text-[9px] font-semibold">Admin</span>
        </Link>
      </aside>

      {/* topbar */}
      <header className="sticky top-0 z-40 glass border-b border-line">
        <div className="flex items-center gap-3 px-4 lg:px-6 h-[58px] max-w-[1440px] mx-auto">
          <Link href="/" className="lg:hidden text-volt flex items-center gap-2" aria-label="Scraypr home">
            <IconBall size={26} />
          </Link>
          <div className="hidden sm:block">
            <span className="font-display font-bold tracking-tight text-lg leading-none">
              SCRAY<span className="text-volt">PR</span>
            </span>
            <span className="block text-[9px] text-mute2 tracking-[0.22em] uppercase">Football internet, decoded</span>
          </div>
          <span className="hidden md:inline text-mute2 text-sm">/</span>
          <span className="hidden md:inline font-display font-semibold text-sm text-mute">{title}</span>
          <form
            className="flex-1 max-w-md ml-auto relative"
            onSubmit={(e) => {
              e.preventDefault();
              router.push(q.trim() ? `/?q=${encodeURIComponent(q.trim())}` : "/");
            }}
          >
            <IconSearch size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute2" />
            <input className="input !py-2 !pl-9 text-xs" placeholder="Explore the football internet…" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
          <span className="hidden md:inline-flex items-center gap-2 font-mono text-[11px] text-mute border border-line rounded-full px-3 py-1.5">
            <span className="volt-dot" />
            {online} online
          </span>
          <Link href="/communities" className="lg:hidden text-mute hover:text-volt" aria-label="Communities">
            <IconHive size={20} />
          </Link>
          <Link href="/chat" className="text-mute hover:text-volt" aria-label="Chat">
            <IconChat size={20} />
          </Link>
          <Link href="/chat" className="hidden sm:flex items-center gap-2 border border-line rounded-full pl-1 pr-3 py-1 hover:border-volt/40 transition-colors">
            <Avatar name="You" color="#c9f24f" size={26} />
            <span className="font-mono text-[10px] text-mute">SCR-0001</span>
          </Link>
          <Link href="/admin" className="lg:hidden text-mute2 hover:text-live" aria-label="Admin">
            <IconShield size={19} />
          </Link>
        </div>
        <Ticker />
      </header>

      <main className="max-w-[1440px] mx-auto px-4 lg:px-6 py-5 pb-24 lg:pb-8">{children}</main>

      {/* mobile bottom nav */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-50 glass border-t border-line">
        <div className="grid grid-cols-5">
          {MOBILE_NAV.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className={cn("flex flex-col items-center gap-0.5 py-2.5", isActive(href) ? "text-volt" : "text-mute")}>
              <span className="relative">
                <Icon size={20} />
                {href === "/slips" && legs.length > 0 && (
                  <span className="absolute -top-1.5 -right-2 bg-amber text-ink text-[9px] font-bold rounded-full min-w-[15px] h-[15px] flex items-center justify-center px-0.5">{legs.length}</span>
                )}
              </span>
              <span className="text-[9px] font-semibold">{label}</span>
            </Link>
          ))}
        </div>
      </nav>

      {/* toasts */}
      <div className="fixed bottom-20 lg:bottom-6 right-4 z-[90] flex flex-col gap-2 items-end">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "fadeup panel px-4 py-2.5 text-xs font-semibold max-w-xs shadow-xl",
              t.tone === "volt" && "border-volt/50 text-volt",
              t.tone === "amber" && "border-amber/50 text-amber",
              t.tone === "live" && "border-live/50 text-live",
              t.tone === "cyan" && "border-cyan/50 text-cyan"
            )}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}