import { NextRequest, NextResponse } from "next/server";
import { readObject } from "@/lib/r2";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const dynamic = "force-dynamic";

/**
 * Streams a media object out of Cloudflare R2. Keys are relative to the
 * bucket root (e.g. `scraypr/stadium-hero.jpg`).
 *
 * Fallback: a bundle may also ship art under `public/media/<key>`. That is how
 * the crest library works before (or without) an R2 upload — the club
 * directory never has to hotlink a third-party logo host.
 */
const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  webm: "video/webm",
  json: "application/json",
  m4a: "audio/mp4",
  webm2: "audio/webm",
};

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ key: string[] }> }
) {
  const { key: segments } = await params;
  const key = (segments || [])
    .map((s) => decodeURIComponent(s))
    .join("/")
    .replace(/\.\.+/g, "")
    .replace(/^\/+|\/+$/g, "");

  if (!key) {
    return new NextResponse("Not found", { status: 404 });
  }

  const ext = (key.split(".").pop() || "").toLowerCase();
  const headers = {
    "Content-Type": TYPES[ext] ?? "application/octet-stream",
    "Cache-Control": "public, max-age=31536000, immutable",
  };

  // Bundled copy first: it is on the same server, so it is always the fastest.
  try {
    // Resolved at runtime (not a literal join) so the bundler does not trace
    // every crest in public/media into the server bundle.
    const root = process.env.SCRAYPR_MEDIA_ROOT ?? join(process.cwd(), "public", "media");
    const local = await readFile(join(root, key));
    if (local?.byteLength) {
      return new NextResponse(new Uint8Array(local), { status: 200, headers });
    }
  } catch {
    // Not bundled — fall through to R2.
  }

  try {
    const { bytes, contentType } = await readObject(key);
    if (!bytes) {
      return new NextResponse("Not found", { status: 404 });
    }

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: { ...headers, "Content-Type": contentType },
    });
  } catch (err) {
    console.error("Error streaming media from R2:", err);
    return new NextResponse("Not found", { status: 404 });
  }
}
