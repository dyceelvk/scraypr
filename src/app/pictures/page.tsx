"use client";
import { useMemo, useState } from "react";
import { PICTURES } from "@/lib/data";
import { SectionHead, cn } from "@/components/ui";
import { IconExternal, IconGrid, IconX } from "@/components/icons";

const SOURCES = ["All", "Matchday Wire", "Terrace Cam", "Away Days", "Stadium Frames", "Academy Lens"];

export default function PicturesPage() {
  const [filter, setFilter] = useState("All");
  const [open, setOpen] = useState<number | null>(null);

  const pics = useMemo(() => PICTURES.filter((p) => filter === "All" || p.source === filter), [filter]);
  const current = open !== null ? pics[open] : null;

  return (
    <div>
      <SectionHead icon={<IconGrid size={20} />} title="Pictures" sub={`${pics.length} frames crawled from the football internet`} />
      <div className="flex gap-2 overflow-x-auto pb-3 -mx-1 px-1">
        {SOURCES.map((s) => (
          <button key={s} className={cn("chip", filter === s && "chip-on")} onClick={() => setFilter(s)}>
            {s}
          </button>
        ))}
      </div>

      <div className="masonry stagger">
        {pics.map((p, i) => (
          <button key={p.id} className="panel panel-hover overflow-hidden block w-full text-left group relative cursor-pointer" onClick={() => setOpen(i)}>
            <img src={p.src} alt={p.caption} loading="lazy" className="w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-transparent to-transparent opacity-80 group-hover:opacity-100 transition-opacity" />
            <div className="absolute bottom-0 left-0 right-0 p-3">
              <span className="tag text-volt">{p.source}</span>
              <p className="text-xs font-semibold leading-snug mt-1">{p.caption}</p>
            </div>
          </button>
        ))}
      </div>

      {/* lightbox */}
      {current && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" onClick={() => setOpen(null)}>
          <div className="absolute inset-0 bg-ink/90 backdrop-blur-sm" />
          <div className="relative max-w-4xl w-full fadeup" onClick={(e) => e.stopPropagation()}>
            <div className="panel overflow-hidden">
              <img src={current.src} alt={current.caption} className="w-full max-h-[70vh] object-cover" />
              <div className="p-4 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <span className="tag text-volt">{current.source}</span>
                  <p className="font-display font-semibold text-sm mt-1">{current.caption}</p>
                  <p className="text-[10px] text-mute2 mt-0.5">Photo: {current.credit} · via Pexels</p>
                </div>
                <div className="flex gap-2">
                  <button className="btn btn-ghost !py-2 text-xs" onClick={() => setOpen((o) => (o! - 1 + pics.length) % pics.length)}>
                    Prev
                  </button>
                  <button className="btn btn-ghost !py-2 text-xs" onClick={() => setOpen((o) => (o! + 1) % pics.length)}>
                    Next
                  </button>
                  <a className="btn btn-volt !py-2 text-xs" href={current.src} target="_blank" rel="noreferrer">
                    Full frame <IconExternal size={13} />
                  </a>
                </div>
              </div>
            </div>
            <button className="absolute -top-3 -right-3 glass border border-line rounded-full p-2 text-fog hover:text-live" onClick={() => setOpen(null)} aria-label="Close">
              <IconX size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}