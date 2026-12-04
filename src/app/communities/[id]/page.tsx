"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { fixtureById } from "@/lib/data";
import { useStore } from "@/components/store";
import { Avatar, Badge, BotAvatar, MatchRow, SectionHead, cn } from "@/components/ui";
import { IconArrowUR, IconPlus, IconSearch, IconSend, IconUsers, IconVideoCam, IconVolume } from "@/components/icons";

type Member = { id: number; handle: string; name: string; code: string; color: string; online: boolean };
type Community = { id: number; name: string; topic: string; description: string; fixtureId: string | null; live: boolean; streamSrc: string | null; members: Member[]; memberCount: number; joined: boolean };
type Msg = { id: number; authorName: string; authorColor: string; kind: string; body: string; createdAt: string };
type UserHit = { id: number; name: string; handle: string; code: string; color: string };

const fmtTime = (d: string) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function CommunityRoomPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useStore();
  const [room, setRoom] = useState<Community | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [muted, setMuted] = useState(true);
  const [addQ, setAddQ] = useState("");
  const [hits, setHits] = useState<UserHit[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const loadRoom = useCallback(() => {
    fetch(`/api/communities/${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setRoom)
      .catch(() => {});
  }, [id]);

  const loadMsgs = useCallback(() => {
    fetch(`/api/messages?scope=community&channel=${id}`)
      .then((r) => r.json())
      .then((rows: Msg[]) => Array.isArray(rows) && setMsgs(rows))
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    loadRoom();
    loadMsgs();
    const t = setInterval(loadMsgs, 4000);
    return () => clearInterval(t);
  }, [loadRoom, loadMsgs]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted, room?.live]);

  useEffect(() => {
    const t = addQ.trim();
    if (!t) {
      setHits([]);
      return;
    }
    const h = setTimeout(() => {
      fetch(`/api/users?q=${encodeURIComponent(t)}`)
        .then((r) => r.json())
        .then((rows: UserHit[]) => Array.isArray(rows) && setHits(rows))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(h);
  }, [addQ]);

  const send = async () => {
    const body = input.trim();
    if (!body) return;
    setInput("");
    try {
      const res = await fetch("/api/messages", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ scope: "community", channel: id, body }) });
      const data = (await res.json()) as { message: Msg; bot: Msg | null };
      setMsgs((m) => [...m, data.message, ...(data.bot ? [data.bot] : [])]);
    } catch {
      toast("Message failed to send", "live");
    }
  };

  const toggleLive = async () => {
    const next = !room?.live;
    await fetch(`/api/communities/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "live", live: next }) }).catch(() => {});
    loadRoom();
    toast(next ? "Watch-along is LIVE — the room is watching together" : "Stream ended", next ? "live" : "cyan");
  };

  const addMember = async (u: UserHit) => {
    await fetch(`/api/communities/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "addMember", userId: u.id }) }).catch(() => {});
    setAddQ("");
    setHits([]);
    loadRoom();
    toast(`${u.name} added via ${u.code}`, "volt");
  };

  const join = async () => {
    await fetch(`/api/communities/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "join" }) }).catch(() => {});
    loadRoom();
    toast("You joined the room", "volt");
  };

  if (!room)
    return <div className="panel p-10 text-center text-mute text-sm">Opening room…</div>;

  const fixture = room.fixtureId ? fixtureById(room.fixtureId) : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <Link href="/communities" className="btn btn-ghost !py-1.5 text-xs">All rooms</Link>
          <div>
            <h1 className="font-display font-bold text-xl flex items-center gap-2.5">
              {room.name}
              {room.live && <Badge tone="live"><span className="live-dot" /> LIVE</Badge>}
            </h1>
            <p className="text-xs text-mute">{room.topic || room.description}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!room.joined && (
            <button className="btn btn-ghost !py-2 text-xs" onClick={join}><IconPlus size={14} /> Join</button>
          )}
          <button className={cn("btn !py-2 text-xs", room.live ? "btn-sporty" : "btn-cyan")} onClick={toggleLive}>
            <IconVideoCam size={15} /> {room.live ? "End stream" : "Go live together"}
          </button>
        </div>
      </div>

      <div className={cn("grid gap-4 items-start", room.live ? "xl:grid-cols-[1fr_380px]" : "lg:grid-cols-[1fr_290px]")}>
        <div className="space-y-4">
          {room.live && room.streamSrc && (
            <div className="panel overflow-hidden fadeup">
              <div className="relative">
                <video ref={videoRef} src={room.streamSrc} autoPlay loop muted playsInline className="w-full aspect-video object-cover" />
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <Badge tone="live"><span className="live-dot" /> LIVE WATCH-ALONG</Badge>
                  <span className="glass rounded-full px-2.5 py-1 font-mono text-[10px] text-fog inline-flex items-center gap-1.5">
                    <IconUsers size={12} /> {Math.max(3, room.memberCount)} watching
                  </span>
                </div>
                <button className="absolute top-3 right-3 glass rounded-full p-2 text-fog hover:text-volt" onClick={() => setMuted((m) => !m)} aria-label="Toggle sound">
                  <IconVolume size={16} muted={muted} />
                </button>
                <div className="absolute bottom-3 left-3 glass rounded-lg px-3 py-1.5 text-[11px] text-mute">
                  Shared stream · everyone in the room watches the same feed
                </div>
              </div>
            </div>
          )}

          {/* chat */}
          <div className="panel flex flex-col h-[480px]">
            <div className="px-4 py-3 border-b border-line flex items-center justify-between">
              <span className="font-display font-semibold text-sm">Room chat</span>
              <span className="font-mono text-[10px] text-mute2">type /predict to summon Tactico</span>
            </div>
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {msgs.length === 0 && <p className="text-center text-mute2 text-xs py-8">No messages yet — kick it off.</p>}
              {msgs.map((m) => (
                <div key={m.id} className="flex gap-2.5 fadeup">
                  {m.kind === "bot" ? <BotAvatar color={m.authorColor} size={30} /> : <Avatar name={m.authorName} color={m.authorColor} size={30} />}
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] mb-0.5">
                      <span className="font-semibold" style={{ color: m.authorColor }}>{m.authorName}</span>
                      <span className="text-mute2 font-mono ml-2">{fmtTime(m.createdAt)}</span>
                    </p>
                    <div className={cn("text-sm leading-relaxed rounded-xl rounded-tl-sm px-3 py-2 inline-block max-w-full", m.kind === "bot" ? "bg-cyan/8 border border-cyan/25 text-fog" : "bg-panel2")}>{m.body}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t border-line p-3 flex gap-2">
              <input className="input flex-1" placeholder={`Message ${room.name}…`} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
              <button className="btn btn-volt !px-4" onClick={send} aria-label="Send"><IconSend size={16} /></button>
            </div>
          </div>
        </div>

        {/* side */}
        <aside className="space-y-4">
          {fixture && (
            <div>
              <SectionHead title="Room match" />
              <MatchRow f={fixture} />
            </div>
          )}
          <div className="panel p-4">
            <SectionHead title="Add a member" sub="Search by username or profile code" />
            <div className="relative">
              <IconSearch size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute2" />
              <input className="input !pl-8 !py-2 text-xs" placeholder="e.g. kwame_b or SCR-7K2F" value={addQ} onChange={(e) => setAddQ(e.target.value)} />
            </div>
            {hits.length > 0 && (
              <div className="mt-2 space-y-1.5">
                {hits.map((u) => (
                  <button key={u.id} className="w-full flex items-center gap-2 panel !bg-ink/50 p-2 hover:border-volt/40 transition-colors text-left cursor-pointer" onClick={() => addMember(u)}>
                    <Avatar name={u.name} color={u.color} size={26} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{u.name}</p>
                      <p className="font-mono text-[9px] text-mute2">@{u.handle} · {u.code}</p>
                    </div>
                    <IconPlus size={14} className="text-volt" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="panel p-4">
            <SectionHead title={`Members · ${room.memberCount}`} />
            <div className="space-y-2.5">
              {room.members.map((m) => (
                <div key={m.id} className="flex items-center gap-2.5">
                  <Avatar name={m.name} color={m.color} size={30} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate flex items-center gap-1.5">
                      {m.name}
                      {m.online && <span className="volt-dot" />}
                    </p>
                    <p className="font-mono text-[9px] text-mute2">@{m.handle} · {m.code}</p>
                  </div>
                  <Link href="/chat" className="text-mute2 hover:text-cyan" aria-label={`Chat with ${m.name}`}>
                    <IconArrowUR size={14} />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}