"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FIXTURES, matchLabel } from "@/lib/data";
import { useStore } from "@/components/store";
import { Badge, EmptyState, Modal, SectionHead, cn } from "@/components/ui";
import { IconArrowUR, IconHive, IconPlus, IconSearch, IconUsers, IconVideoCam } from "@/components/icons";

type Community = { id: number; name: string; topic: string; description: string; fixtureId: string | null; live: boolean; memberCount: number; joined: boolean };

export default function CommunitiesPage() {
  const { toast } = useStore();
  const [rooms, setRooms] = useState<Community[]>([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [desc, setDesc] = useState("");
  const [fixtureId, setFixtureId] = useState("");
  const [creating, setCreating] = useState(false);

  const load = () => {
    fetch("/api/communities")
      .then((r) => r.json())
      .then((rows: Community[]) => Array.isArray(rows) && setRooms(rows))
      .catch(() => {});
  };
  useEffect(load, []);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rooms.filter((r) => !t || r.name.toLowerCase().includes(t) || r.topic.toLowerCase().includes(t));
  }, [rooms, q]);

  const create = async () => {
    if (!name.trim()) {
      toast("Give the community a name", "live");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/communities", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, topic: topic || (fixtureId ? matchLabel(FIXTURES.find((f) => f.id === fixtureId)!) : ""), description: desc, fixtureId: fixtureId || undefined }),
      });
      const row = (await res.json()) as Community;
      setRooms((r) => [row, ...r]);
      setOpen(false);
      setName(""); setTopic(""); setDesc(""); setFixtureId("");
      toast(`Community “${row.name}” created — you’re the first member`, "volt");
    } catch {
      toast("Could not create the community", "live");
    }
    setCreating(false);
  };

  const join = async (id: number) => {
    await fetch(`/api/communities/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "join" }) }).catch(() => {});
    setRooms((r) => r.map((x) => (x.id === id ? { ...x, joined: true, memberCount: x.memberCount + 1 } : x)));
    toast("Joined — say hello in the room", "volt");
  };

  const liveCount = rooms.filter((r) => r.live).length;

  return (
    <div>
      <SectionHead
        icon={<IconHive size={20} />}
        title="Communities"
        sub={`${rooms.length} rooms · ${liveCount} streaming live · join by game, build your own`}
        right={
          <button className="btn btn-volt !py-2 text-xs" onClick={() => setOpen(true)}>
            <IconPlus size={15} /> Create community
          </button>
        }
      />
      <div className="relative max-w-md mb-5">
        <IconSearch size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute2" />
        <input className="input !pl-9" placeholder="Search rooms by name or game…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<IconHive size={32} />} title="No rooms match" sub="Create the first community for this game and others will find it." />
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4 stagger">
          {filtered.map((r) => (
            <div key={r.id} className={cn("panel panel-hover p-4 flex flex-col", r.live && "border-live/30")}>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-volt"><IconHive size={20} /></span>
                {r.live ? (
                  <Badge tone="live"><span className="live-dot" /> WATCH-ALONG LIVE</Badge>
                ) : (
                  <Badge tone="mute">ROOM</Badge>
                )}
              </div>
              <h3 className="font-display font-bold text-base">{r.name}</h3>
              {r.topic && <p className="text-[11px] text-cyan font-mono mt-0.5">{r.topic}</p>}
              <p className="text-xs text-mute leading-relaxed mt-2 flex-1 line-clamp-3">{r.description}</p>
              <div className="flex items-center gap-2 mt-3 text-mute text-xs">
                <IconUsers size={15} />
                <span className="font-mono">{r.memberCount}</span> members
                {r.live && <span className="inline-flex items-center gap-1 text-live ml-auto font-mono text-[10px]"><IconVideoCam size={13} /> streaming</span>}
              </div>
              <div className="flex gap-2 mt-3.5">
                {!r.joined && (
                  <button className="btn btn-ghost flex-1 !py-2 text-xs" onClick={() => join(r.id)}>
                    <IconPlus size={14} /> Join
                  </button>
                )}
                <Link href={`/communities/${r.id}`} className="btn btn-volt flex-1 !py-2 text-xs">
                  Enter room <IconArrowUR size={13} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create a community">
        <div className="space-y-3">
          <div>
            <label className="tag text-mute2 block mb-1.5">Name</label>
            <input className="input" placeholder="e.g. Anfield Night Shift" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="tag text-mute2 block mb-1.5">Link a game (optional)</label>
            <select className="input" value={fixtureId} onChange={(e) => setFixtureId(e.target.value)}>
              <option value="">No specific game</option>
              {FIXTURES.filter((f) => f.status !== "ft").map((f) => (
                <option key={f.id} value={f.id}>{matchLabel(f)} · {f.leagueTag}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="tag text-mute2 block mb-1.5">Topic</label>
            <input className="input" placeholder="What’s this room about?" value={topic} onChange={(e) => setTopic(e.target.value)} />
          </div>
          <div>
            <label className="tag text-mute2 block mb-1.5">Description</label>
            <textarea className="input min-h-[80px] resize-y" placeholder="Set the vibe — tactics, slips, watch-alongs…" value={desc} onChange={(e) => setDesc(e.target.value)} />
          </div>
          <button className="btn btn-volt w-full" onClick={create} disabled={creating}>
            <IconHive size={16} /> {creating ? "Creating…" : "Create & open room"}
          </button>
        </div>
      </Modal>
    </div>
  );
}