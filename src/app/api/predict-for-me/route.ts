import { NextRequest } from "next/server";
import { getBoard } from "@/lib/football/board";
import { getFixtureDetail, detailFromFixtureOnly } from "@/lib/football/detail";
import { bestMarketFor, scoreFixture, whyLine } from "@/lib/research";
import type { Fixture } from "@/lib/football/types";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * POST /api/predict-for-me
 *
 * Runs the research pass and streams it, stage by stage, as newline-delimited
 * JSON. The client renders the same stages it is told about, so the animation on
 * screen is the work actually happening — not a fake progress bar.
 *
 * Events:
 *   { t: "stage", id, label, state: "run" | "done", note? }
 *   { t: "pick",  pick: {...} }
 *   { t: "done",  picks, combined }
 *   { t: "error", message }
 */

type Stage = { t: "stage"; id: string; label: string; state: "run" | "done"; note?: string };
type Pick = {
  matchId: string;
  market: string;
  marketLabel: string;
  home: string;
  away: string;
  league: string;
  kickoff: string;
  odds: number | null;
  probability: number;
  score: number;
  why: string;
  notes: string[];
  formation: string | null;
};

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { legCount?: number; minScore?: number };
  const want = Math.max(2, Math.min(6, Number(body.legCount) || 3));
  const minScore = Math.max(40, Math.min(90, Number(body.minScore) || 55));

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      const stage = (id: string, label: string, state: "run" | "done", note?: string) =>
        send({ t: "stage", id, label, state, note } satisfies Stage);

      try {
        // ---------------------------------------------------------------- board
        stage("board", "Reading every fixture on the board", "run");
        const board = await getBoard({ ahead: 3 });
        const now = Date.now();
        const upcoming = board.fixtures.filter(
          (f: Fixture) =>
            f.status === "scheduled" &&
            Date.parse(f.kickoff) > now + 10 * 60 * 1000 &&
            Date.parse(f.kickoff) < now + 72 * 60 * 60 * 1000 &&
            !!f.forecast &&
            !!f.sportyId
        );
        stage(
          "board",
          "Reading every fixture on the board",
          "done",
          `${board.fixtures.length} fixtures read · ${upcoming.length} not started and bookable`
        );

        if (upcoming.length === 0) {
          send({ t: "error", message: "Nothing bookable in the next three days — the board is quiet." });
          controller.close();
          return;
        }

        // ------------------------------------------------------------ shortlist
        stage("shortlist", "Pricing every market the board offers", "run");
        const candidates = upcoming
          .map((fixture) => {
            const choice = bestMarketFor(fixture);
            return choice ? { fixture, choice } : null;
          })
          .filter((c): c is { fixture: Fixture; choice: NonNullable<ReturnType<typeof bestMarketFor>> } => c !== null)
          .sort((a, b) => b.choice.probability - a.choice.probability);

        const shortlist = [];
        const seenLeagues = new Map<string, number>();
        for (const candidate of candidates) {
          const league = candidate.fixture.league.name;
          // At most two from one competition, so a slip is not one league in disguise.
          if ((seenLeagues.get(league) ?? 0) >= 2) continue;
          seenLeagues.set(league, (seenLeagues.get(league) ?? 0) + 1);
          shortlist.push(candidate);
          if (shortlist.length >= 10) break;
        }
        stage(
          "shortlist",
          "Pricing every market the board offers",
          "done",
          `${candidates.length} priced · ${shortlist.length} worth a closer look`
        );

        // ------------------------------------------------------------- research
        const picks: Pick[] = [];
        for (let i = 0; i < shortlist.length; i += 1) {
          const { fixture, choice } = shortlist[i];
          stage(
            "research",
            "Researching clubs, squads and form",
            "run",
            `${i + 1}/${shortlist.length} · ${fixture.home.short} v ${fixture.away.short}`
          );

          /**
           * ESPN-covered fixtures get the full read — results, table, line-ups,
           * head-to-head and the feed's written notes. SportyBet-only fixtures
           * have no such feed, so they get the free slice; the score is honest
           * about the thinner evidence because fewer signals move it.
           */
          let detail = null;
          try {
            detail = fixture.espnId ? await getFixtureDetail(fixture.id) : detailFromFixtureOnly(fixture);
          } catch {
            detail = detailFromFixtureOnly(fixture);
          }

          const signals = scoreFixture(fixture, choice, detail);
          if (signals.score < minScore) continue;

          picks.push({
            matchId: fixture.id,
            market: choice.market,
            marketLabel: choice.label,
            home: fixture.home.name,
            away: fixture.away.name,
            league: fixture.league.name,
            kickoff: fixture.kickoff,
            odds: signals.odds,
            probability: Math.round(signals.probability * 100),
            score: signals.score,
            why: whyLine(fixture, signals),
            notes: signals.notes,
            formation: signals.lineups?.homeFormation
              ? `${signals.lineups.homeFormation} v ${signals.lineups.awayFormation ?? "—"}`
              : null,
          });

          send({ t: "pick", pick: picks[picks.length - 1] });
        }

        stage(
          "research",
          "Researching clubs, squads and form",
          "done",
          `${shortlist.length} clubs researched · ${picks.length} cleared the ${minScore}% floor`
        );

        // -------------------------------------------------------------- select
        stage("select", "Choosing the strongest combination", "run");
        picks.sort((a, b) => b.score - a.score);
        const chosen = picks.slice(0, want);

        if (chosen.length === 0) {
          stage("select", "Choosing the strongest combination", "done", "nothing cleared the floor");
          send({
            t: "error",
            message:
              "Nothing on the board cleared the confidence floor just now. That is the honest answer — better none than a guess dressed up as a pick.",
          });
          controller.close();
          return;
        }

        const combinedOdds = chosen.reduce((acc, p) => acc * (p.odds ?? 1), 1);
        const combinedChance = chosen.reduce((acc, p) => acc * (p.probability / 100), 1) * 100;
        stage(
          "select",
          "Choosing the strongest combination",
          "done",
          `${chosen.length} picks · ${combinedOdds.toFixed(2)} combined · ${combinedChance.toFixed(1)}% model chance`
        );

        send({
          t: "done",
          picks: chosen,
          combined: {
            odds: Number(combinedOdds.toFixed(2)),
            chance: Number(combinedChance.toFixed(1)),
            legs: chosen.length,
          },
        });
        controller.close();
      } catch (error) {
        send({ t: "error", message: (error as Error)?.message ?? "The research pass failed." });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
