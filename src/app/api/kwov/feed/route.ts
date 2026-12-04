import { NextRequest, NextResponse } from "next/server";
import { getHomeFeed, groupBySection } from "@/lib/kwov-feed";
import { searchCategories } from "@/lib/kwov-search";

/** Kwov answers anyone: it is a browser tab, not an account feature. */
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status });

export const dynamic = "force-dynamic";

/**
 * What Kwov's home page shows: today's stories with their pictures, the
 * trending strip, and video previews for whatever is leading the news.
 */
export async function GET(request: NextRequest) {

  const stories = await getHomeFeed().catch(() => []);
  const sections = groupBySection(stories);
  const lead = stories.find((story) => story.image) ?? stories[0];

  // Video previews, searched for the biggest story of the moment.
  const videos = lead
    ? (await searchCategories(lead.title.split(/[-–—:]/)[0].trim().slice(0, 70)).catch(() => ({ videos: [] }))).videos
    : [];

  return reply({
    stories: stories.slice(0, 40),
    sections,
    lead: lead ?? null,
    videos: videos.slice(0, 8),
    trending: stories.slice(0, 12).map((story) => story.title),
  });
}
