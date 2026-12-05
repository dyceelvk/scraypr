import { NextRequest, NextResponse } from "next/server";
import { getLiveMatches } from "@/lib/sportybet";
import { analyseFixture } from "@/lib/prediction-engine";
import { streamsForMatch } from "@/lib/streams";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * /api/live-watch?code=K1T0U2
 *
 * Answers the only question a "watch live" button can honestly answer: is this
 * match on right now, and where can this user legally watch it?
 *
 * WHAT WE WILL NOT DO
 * Football streams are rights-managed. There is no free API that legally
 * rebroadcasts them, so we do not embed a stream, scrape one, or link to a
 * pirate feed. We resolve the match, report whether it is live and the score,
 * and hand over an official broadcaster search for the user's country. That is
 * the difference between a shortcut and a takedown.
 */
export async function GET(req: NextRequest) {
  const params = new URL(req.url).searchParams;
  const eventId = params.get("eventId") ?? "";
  const homeQuery = params.get("home") ?? "";
  const awayQuery = params.get("away") ?? "";
  const leagueQuery = params.get("league") ?? "";

  /**
   * Streams the operator attached in the admin console. When one exists it is
   * what the play button uses — that was the whole "watch now does nothing" bug:
   * the sheet had nothing to play.
   */
  const operatorStreams = async () => {
    try {
      return await streamsForMatch({
        matchId: eventId || null,
        home: homeQuery || null,
        away: awayQuery || null,
        league: leagueQuery || null,
      });
    } catch {
      return [];
    }
  };

  /** Official watch routes, built from whatever names we have. */
  const officialFor = (home: string, away: string) => {
    const q = encodeURIComponent(`${home} vs ${away} live stream`.trim());
    return [
      {
        label: "SuperSport (DSTV/GOtv) — official African rights",
        url: `https://supersport.com/search?q=${q}`,
      },
      {
        label: "LiveSoccerTV — official broadcaster list by country",
        url: `https://www.livesoccertv.com/search/?q=${q}`,
      },
      {
        label: "SportyBet live scores & markets for this match",
        url: "https://www.sportybet.com/ng/sport/football",
      },
    ];
  };
  const NOT_STREAM = "We link to official broadcasters. We don't host or restream matches.";

  /**
   * SportyBet's own event page. When their feed carries a live source for the
   * event, that page is where the video lives — it needs their login, so we
   * hand the user over instead of trying to restream it.
   */
  const sportyEvent = (eventId: string, hasLiveFeed: boolean) => ({
    eventPageUrl: `https://www.sportybet.com/ng/sport/football/sr:sport:1/${eventId}`,
    hasLiveFeed,
    label: hasLiveFeed
      ? "SportyBet has a live feed for this match"
      : "Open this match on SportyBet",
  });

  let matches;
  try {
    matches = await getLiveMatches();
  } catch {
    return NextResponse.json({
      status: "ok",
      state: "unknown",
      message: "Couldn't reach the live feed just now.",
    });
  }

  const match = eventId
    ? matches.find((m) => m.eventId === eventId || m.id === eventId)
    : matches.find((m) => m.live) ?? null;

  const operator = await operatorStreams();

  if (!match) {
    return NextResponse.json({
      status: "ok",
      state: "not_found",
      // Admin-configured servers win, even when the fixture isn't on the odds board.
      streams: operator.map((s) => ({
        id: s.id,
        label: s.label,
        url: s.url,
        kind: s.kind,
        primary: s.isPrimary,
      })),
      playable: operator.length > 0,
      message: eventId || homeQuery
        ? "This fixture isn't on the live odds board right now, so there's no live state to report."
        : "No match is live at this moment.",
      // Still useful: the user can check the official broadcaster themselves.
      official:
        homeQuery || awayQuery
          ? officialFor(homeQuery || "football", awayQuery || "today")
          : officialFor("football", "today"),
      note: NOT_STREAM,
    });
  }

  const insight = analyseFixture(match);

  return NextResponse.json({
    status: "ok",
    state: match.live ? "live" : "upcoming",
    match: {
      eventId: match.eventId,
      homeTeam: match.homeTeam,
      awayTeam: match.awayTeam,
      league: match.leagueName,
      kickoffLabel: match.kickoffLabel,
      kickoff: match.kickoff,
      live: match.live,
      read: insight
        ? {
            homePct: Math.round(insight.home * 100),
            drawPct: Math.round(insight.draw * 100),
            awayPct: Math.round(insight.away * 100),
            scoreline: insight.scoreline,
            verdict: insight.verdict,
          }
        : null,
    },
    // A server the operator configured, if any — this is what plays.
    streams: operator.map((s) => ({
      id: s.id,
      label: s.label,
      url: s.url,
      kind: s.kind,
      primary: s.isPrimary,
    })),
    playable: operator.length > 0,
    // Their own feed, when they have one for this event.
    sportybet: sportyEvent(match.eventId, match.hasLiveFeed),
    // Otherwise: official places to watch. Their page comes first when live.
    official: match.live
      ? [
          {
            label: match.hasLiveFeed
              ? "SportyBet — live feed for this match (opens in SportyBet)"
              : "SportyBet — live scores, markets and any feed for this match",
            url: `https://www.sportybet.com/ng/sport/football/sr:sport:1/${match.eventId}`,
          },
          ...officialFor(match.homeTeam, match.awayTeam).filter((o) => !o.label.startsWith("SportyBet")),
        ]
      : officialFor(match.homeTeam, match.awayTeam),
    note: operator.length
      ? "Playing the stream server configured by Sportykit."
      : NOT_STREAM,
  });
}
