import { NextResponse } from "next/server";
import { getLiveMatches } from "@/lib/sportybet";
import { streamsForMatch, type StreamLink } from "@/lib/streams";

export const dynamic = "force-dynamic";

/**
 * What a chat room should put on screen right now.
 *
 * The operator's board decides this, not us:
 *   • a link attached to this fixture,
 *   • a link attached to its competition,
 *   • or the catch-all link that covers every live match.
 *
 * We return the first live fixture plus the links that apply to it. If the board
 * has no live match, we still return the catch-all links with a null match, so a
 * "what's on" stream can play while the fixtures feed is quiet.
 */
export async function GET() {
  let match: { eventId: string; homeTeam: string; awayTeam: string; league: string; score: string | null } | null = null;

  try {
    const board = await getLiveMatches();
    const live = board.find((m) => m.live) ?? null;
    if (live) {
      match = {
        eventId: live.eventId,
        homeTeam: live.homeTeam,
        awayTeam: live.awayTeam,
        league: live.leagueName,
        score: null,
      };
    }
  } catch {
    // SportyBet being slow must not take the room's video with it.
  }

  let links: StreamLink[] = [];
  try {
    links = await streamsForMatch({
      matchId: match?.eventId ?? null,
      home: match?.homeTeam ?? null,
      away: match?.awayTeam ?? null,
      league: match?.league ?? null,
    });
  } catch {
    links = [];
  }

  const streams = links
    .filter((l) => l.active)
    .slice(0, 4)
    .map((l) => ({ label: l.label, url: l.url, kind: l.kind }));

  return NextResponse.json(
    { match, streams },
    { headers: { "cache-control": "no-store" } }
  );
}
