"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { VIDEOS } from "@/lib/data";
import { useStore } from "@/components/store";
import { Avatar, Badge, EmptyState, SectionHead, cn } from "@/components/ui";
import { IconChat, IconSearch, IconSend, IconUsers, IconVideoCam, IconVolume, IconX } from "@/components/icons";

type Other = { id: number; handle: string; name: string; code: string; color: string; online: boolean };
type Thread = { id: number; other: Other | null; last: { body: string; createdAt: string } | null };
type Msg = { id: number; authorId: number | null; authorName: string; authorColor: string; kind: string; body: string; createdAt: string };

const fmtTime = (d: string) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function ChatPage() {
  const { toast } = useStore();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Other[]>([]);
  const [live, setLive] = useState(false);
  const [muted, setMuted] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const loadThreads = useCallback(() => {
    fetch("/api/dm")
      .then((r) => r.json())
      .then((rows: Thread[]) => {
        if (Array.isArray(rows)) {
          setThreads(rows);
          setActiveId((cur) => cur ?? rows[0]?.id ?? null);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => loadThreads(), [loadThreads]);

  const loadMsgs = useCallback(() => {
    if (!activeId) return;
    fetch(`/api/messages?scope=dm&channel=${activeId}`)
      .then((r) => r.json())
      .then((rows: Msg[]) => Array.isArray(rows) && setMsgs(rows))
      .catch(() => {});
  }, [activeId]);

  useEffect(() => {
    loadMsgs();
    const t = setInterval(loadMsgs, 4000);
    return () => clearInterval(t);
  }, [loadMsgs]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, live]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted, live]);

  useEffect(() => {
    const t = q.trim();
    if (!t) {
      setHits([]);
      return;
    }
    const h = setTimeout(() => {
      fetch(`/api/users?q=${encodeURIComponent(t)}`)
        .then((r) => r.json())
        .then((rows: Other[]) => Array.isArray(rows) && setHits(rows))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(h);
  }, [q]);

  const startThread = async (u: Other) => {
    try {
      const res = await fetch("/api/dm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ otherId: u.id }) });
      const data = (await res.json()) as { id: number };
      setQ("");
      setHits([]);
      loadThreads();
      setActiveId(data.id);
      toast(`Chat opened with ${u.name}`, "cyan");
    } catch {
      toast("Could not open the chat", "live");
    }
  };

  const send = async () => {
    const body = input.trim();
    if (!body || !activeId) return;
    setInput("");
    try {
      const res = await fetch("/api/messages", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ scope: "dm", channel: String(activeId), body }) });
      const data = (await res.json()) as { message: Msg };
      setMsgs((m) => [...m, data.message]);
      loadThreads();
    } catch {
      toast("Message failed", "live");
    }
  };

  const active = threads.find((t) => t.id === activeId) ?? null;

  return (
    <div className="grid lg:grid-cols-[320px_1fr] gap-5 items-start">
      {/* threads + search */}
      <aside className={cn("space-y-4", activeId !== null && "hidden lg:block")}>
        <div className="panel p-4">
          <SectionHead title="Find a user" sub="Search by username or profile code" />
          <div className="relative">
            <IconSearch size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute2" />
            <input className="input !pl-8 !py-2 text-xs" placeholder="e.g. adaeze or SCR-9D4Q" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {hits.length > 0 && (
            <div className="mt-2 space-y-1.5">
              {hits.map((u) => (
                <button key={u.id} className="w-full flex items-center gap-2 panel !bg-ink/50 p-2 hover:border-cyan/50 transition-colors text-left cursor-pointer" onClick={() => startThread(u)}>
                  <Avatar name={u.name} color={u.color} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">{u.name}</p>
                    <p className="font-mono text-[9px] text-mute2">@{u.handle} · {u.code}</p>
                  </div>
                  {u.online && <span className="volt-dot" />}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="panel p-3">
          <p className="tag text-mute2 px-1 pb-2">Conversations</p>
          <div className="space-y-1">
            {threads.map((t) => (
              <button
                key={t.id}
                className={cn("w-full flex items-center gap-2.5 rounded-xl p-2.5 text-left transition-colors cursor-pointer", activeId === t.id ? "bg-volt/10 border border-volt/30" : "hover:bg-panel2 border border-transparent")}
                onClick={() => setActiveId(t.id)}
              >
                {t.other && <Avatar name={t.other.name} color={t.other.color} size={34} />}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate flex items-center gap-1.5">
                    {t.other?.name ?? "Unknown"}
                    {t.other?.online && <span className="volt-dot" />}
                  </p>
                  <p className="text-[10px] text-mute truncate">{t.last?.body ?? "Start the conversation"}</p>
                </div>
              </button>
            ))}
            {threads.length === 0 && <p className="text-xs text-mute2 p-2">No chats yet — search a code above.</p>}
          </div>
        </div>
      </aside>

      {/* conversation */}
      <section className={cn(!activeId && "hidden lg:block")}>
        {!active || !active.other ? (
          <EmptyState icon={<IconChat size={34} />} title="Pick a conversation" sub="Search any user by their profile code (SCR-XXXX) or username to start a private chat." />
        ) : (
          <div className="panel flex flex-col h-[calc(100dvh-240px)] min-h-[460px]">
            <div className="px-4 py-3 border-b border-line flex items-center gap-3">
              <button className="lg:hidden text-mute hover:text-fog" onClick={() => setActiveId(null)} aria-label="Back">
                <IconX size={16} />
              </button>
              <Avatar name={active.other.name} color={active.other.color} size={36} />
              <div className="min-w-0 flex-1">
                <p className="font-display font-semibold text-sm flex items-center gap-2">
                  {active.other.name}
                  {active.other.online && <span className="volt-dot" />}
                </p>
                <p className="font-mono text-[10px] text-mute2">@{active.other.handle} · {active.other.code}</p>
              </div>
              <button className={cn("btn !py-1.5 text-xs", live ? "btn-sporty" : "btn-cyan")} onClick={() => { setLive((l) => !l); toast(live ? "Private stream ended" : "Watching together — private live stream on", live ? "cyan" : "live"); }}>
                <IconVideoCam size={14} /> {live ? "End live" : "Watch live together"}
              </button>
            </div>

            {live && (
              <div className="relative border-b border-line fadeup">
                <video ref={videoRef} src={VIDEOS[3].src} autoPlay loop muted playsInline className="w-full max-h-[260px] object-cover" />
                <div className="absolute top-2.5 left-2.5 flex items-center gap-2">
                  <Badge tone="live"><span className="live-dot" /> LIVE · JUST YOU TWO</Badge>
                  <span className="glass rounded-full px-2.5 py-1 font-mono text-[10px] inline-flex items-center gap-1.5"><IconUsers size={11} /> 2 watching</span>
                </div>
                <button className="absolute top-2.5 right-2.5 glass rounded-full p-2 text-fog hover:text-volt" onClick={() => setMuted((m) => !m)} aria-label="Toggle sound">
                  <IconVolume size={15} muted={muted} />
                </button>
              </div>
            )}

            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
              {msgs.map((m) => {
                const mine = m.authorName === "You";
                return (
                  <div key={m.id} className={cn("flex fadeup", mine ? "justify-end" : "justify-start")}>
                    <div className={cn("max-w-[78%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed", mine ? "bg-volt/12 border border-volt/30 rounded-br-md" : "bg-panel2 rounded-bl-md")}>
                      {m.body}
                      <span className="block font-mono text-[9px] text-mute2 mt-1">{fmtTime(m.createdAt)}</span>
                    </div>
                  </div>
                );
              })}
              {msgs.length === 0 && <p className="text-center text-mute2 text-xs py-8">Say hello — or flip on the live stream and watch a match together.</p>}
            </div>
            <div className="border-t border-line p-3 flex gap-2">
              <input className="input flex-1" placeholder={`Message ${active.other.name}…`} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
              <button className="btn btn-volt !px-4" onClick={send} aria-label="Send"><IconSend size={16} /></button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}