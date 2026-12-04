import { NextRequest, NextResponse } from "next/server";

/** Kwov answers anyone: it is a browser tab, not an account feature. */
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status });

export const dynamic = "force-dynamic";

/**
 * Reader mode: fetch a page and return readable text. Used by a Kwov tab and
 * by the agent when it browses, so both see the same thing.
 */
export async function GET(request: NextRequest) {

  const target = request.nextUrl.searchParams.get("url") ?? "";
  let parsed: URL;
  try { parsed = new URL(target); } catch { return reply({ error: "That link isn’t valid." }, 400); }
  if (!/^https?:$/.test(parsed.protocol)) return reply({ error: "Only http and https links can be read." }, 400);

  try {
    const res = await fetch(parsed.toString(), {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Kwovit/1.0)", Accept: "text/html" },
      signal: AbortSignal.timeout(14_000),
      redirect: "follow",
    });
    if (!res.ok) return reply({ error: `That page replied ${res.status}.`, url: parsed.toString() }, 502);
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("html")) return reply({ error: "That link is not a readable page.", url: parsed.toString() }, 415);

    const html = (await res.text()).slice(0, 900_000);
    return reply({ url: parsed.toString(), ...extract(html) });
  } catch {
    return reply({ error: "Couldn’t reach that page.", url: parsed.toString() }, 502);
  }
}

/** Strip a page down to a title, description, headings and readable text. */
export function extract(html: string) {
  const title = pick(html, /<title[^>]*>([\s\S]*?)<\/title>/i) || "";
  const description =
    pick(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
    pick(html, /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) || "";
  // Inline markup lives inside headings on most sites (<span class="…">). Strip
  // the tags first, or the contents list shows the site's HTML instead of words.
  const headings = [...html.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi)]
    .map((m) => clean(m[1].replace(/<[^>]*>/g, " ")))
    .filter((h) => h.length > 1 && h.length < 120)
    .slice(0, 8);

  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  const text = clean(body).slice(0, 7000);

  return { title: clean(title).slice(0, 180), description: clean(description).slice(0, 300), headings, text };
}

function pick(html: string, pattern: RegExp) {
  return html.match(pattern)?.[1] ?? "";
}

function clean(value: string) {
  return value.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ").trim();
}
