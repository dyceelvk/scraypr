"use client";

import { useState } from "react";
import { Activity, Ticket, Trophy } from "lucide-react";
import {
  Button,
  Chip,
  ConfidenceRing,
  CopyButton,
  EmptyState,
  FormPills,
  ProbBar,
  SectionHeader,
  Segmented,
  Stat,
  Toggle,
} from "@/components/ob/ui";
import { AiOrb, PointsIcon, PulseIcon, RadarIcon, RobotIcon } from "@/components/ob/icons";

/**
 * /design — the option-B design system, rendered by the real app.
 *
 * This is not a mock: every primitive here is the component the converted
 * screens will use, on the real Tailwind theme. It exists so the look can be
 * checked (and changed) in one place before a hundred screens depend on it.
 * It is deliberately not in the navigation.
 */
export default function DesignPage() {
  const [tab, setTab] = useState<"all" | "live" | "today">("all");
  const [on, setOn] = useState(true);

  return (
    <main className="min-h-screen bg-ink-950 px-4 py-8 text-slate-100 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="space-y-2">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
            <AiOrb size={14} /> Sportykit design system
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            The option-B look, on live components
          </h1>
          <p className="max-w-2xl text-[13.5px] leading-relaxed text-slate-400">
            Ink surfaces, the S-ribbon gradient, tabular numerals and the animated AI orb (never a star or
            sparkle). Every screen in the app is being rebuilt on these pieces.
          </p>
        </header>

        <section className="panel rounded-2xl p-5">
          <SectionHeader
            title="Buttons"
            subtitle="Primary is the gradient; secondary is the ink chip"
            action={<Chip tone="cyan">5 variants</Chip>}
          />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="primary">Generate code</Button>
            <Button variant="secondary">Recheck</Button>
            <Button variant="soft">Copy code</Button>
            <Button variant="ghost">Cancel</Button>
            <Button variant="danger">Remove leg</Button>
            <Button variant="primary" size="sm">
              Small
            </Button>
            <Button variant="primary" size="lg">
              Large
            </Button>
          </div>
        </section>

        <div className="grid gap-5 md:grid-cols-2">
          <section className="panel rounded-2xl p-5">
            <SectionHeader title="Chips" subtitle="Status, value and risk" />
            <div className="mt-4 flex flex-wrap gap-2">
              <Chip tone="neutral">Neutral</Chip>
              <Chip tone="cyan">Live</Chip>
              <Chip tone="emerald">Sure</Chip>
              <Chip tone="amber">Value</Chip>
              <Chip tone="rose">Risk</Chip>
              <Chip tone="violet">AI</Chip>
              <Chip tone="gold">Featured</Chip>
            </div>
            <div className="mt-5">
              <Segmented
                options={[
                  { value: "all", label: "All" },
                  { value: "live", label: "Live", badge: <span className="num text-[10px] text-emerald-300">6</span> },
                  { value: "today", label: "Today" },
                ]}
                value={tab}
                onChange={setTab}
              />
            </div>
            <div className="mt-5">
              <FormPills form={["W", "W", "D", "L", "W"]} />
            </div>
          </section>

          <section className="panel rounded-2xl p-5">
            <SectionHeader title="Probabilities" subtitle="The model's read, not a promise" />
            <div className="mt-4 space-y-4">
              <ProbBar home={48} draw={27} away={25} homeLabel="Arsenal" awayLabel="Chelsea" />
              <ProbBar home={31} draw={29} away={40} homeLabel="Home" awayLabel="Away" compact />
            </div>
            <div className="mt-5 flex items-center gap-5">
              <ConfidenceRing value={72} label="Confidence" />
              <ConfidenceRing value={54} tone="emerald" size={56} />
              <ConfidenceRing value={38} tone="amber" size={56} />
              <ConfidenceRing value={81} tone="violet" size={56} />
            </div>
          </section>
        </div>

        <section className="panel grid gap-5 rounded-2xl p-5 sm:grid-cols-4">
          <Stat label="On the app now" value="128" hint="12 signed in" />
          <Stat label="Legs priced" value="6" tone="emerald" hint="real bookmaker odds" />
          <Stat label="Codes today" value="41" tone="violet" hint="SportyBet" />
          <Stat label="Strike rate" value="67%" tone="amber" hint="last 30 days" />
        </section>

        <div className="grid gap-5 md:grid-cols-2">
          <section className="panel space-y-3 rounded-2xl p-5">
            <SectionHeader title="Code + copy" subtitle="Copy is one tap, never a redirect" />
            <div className="flex items-center gap-3 rounded-xl bg-ink-800/80 p-4 ring-1 ring-white/8">
              <Ticket className="h-5 w-5 text-cyan-300" />
              <span className="num font-mono text-lg font-bold tracking-[0.18em] text-white">9K2L4M</span>
              <CopyButton value="9K2L4M" className="ml-auto" />
            </div>
            <Toggle
              checked={on}
              onChange={setOn}
              label="Live scores in this slip"
              hint="Only affects what you see, never the code"
            />
          </section>

          <section className="panel rounded-2xl p-5">
            <SectionHeader title="Icons" subtitle="The AI orb, points hex, pulses and the help robot" />
            <div className="mt-4 flex items-center gap-6">
              <div className="flex flex-col items-center gap-1 text-[11px] text-slate-400">
                <AiOrb size={30} />
                AI
              </div>
              <div className="flex flex-col items-center gap-1 text-[11px] text-slate-400">
                <PointsIcon size={26} />
                Points
              </div>
              <div className="flex flex-col items-center gap-1 text-[11px] text-slate-400">
                <PulseIcon size={26} />
                Pulse
              </div>
              <div className="flex flex-col items-center gap-1 text-[11px] text-slate-400">
                <RadarIcon size={26} />
                Radar
              </div>
              <div className="flex flex-col items-center gap-1 text-[11px] text-slate-400">
                <RobotIcon size={26} />
                Help
              </div>
            </div>
          </section>
        </div>

        <section className="panel rounded-2xl p-5">
          <SectionHeader title="Empty state" subtitle="What a screen says when there is nothing honest to show" />
          <div className="mt-4">
            <EmptyState
              icon={<Activity className="h-5 w-5" />}
              title="No live matches in this league"
              body="We only list matches the feeds actually have. Try another league or come back at kick-off."
              action={<Button variant="secondary" size="sm"><Trophy className="h-3.5 w-3.5" /> Other leagues</Button>}
            />
          </div>
        </section>
      </div>
    </main>
  );
}
