import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * /download — the single link every user is given.
 *
 * It does not serve bytes itself. It redirects (302, so no browser caches a stale
 * build) to the current APK in the Cloudflare R2 bucket, and it reads the version
 * from one environment variable so shipping a new build is an env change, not a
 * redeploy of the app.
 *
 *   APK_VERSION=1.0.0
 *
 * If APK_VERSION is unset the route still answers honestly instead of 404ing in
 * a way that looks like the app is broken.
 */
export async function GET(req: Request) {
  const version = (process.env.APK_VERSION ?? "").trim();
  const bucket = process.env.R2_PUBLIC_BASE?.trim();
  const key = process.env.APK_KEY?.trim() || "scraypr/releases/scraypr.apk";

  const base =
    bucket ||
    (process.env.R2_ACCOUNT_ID && process.env.R2_BUCKET
      ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${process.env.R2_BUCKET}`
      : "");

  if (req.method === "HEAD") {
    return new NextResponse(null, {
      status: version ? 200 : 404,
      headers: version ? { "x-apk-version": version } : {},
    });
  }

  if (!base || !version) {
    const fallback = new URL("/download/status", req.url);
    return NextResponse.redirect(fallback, 302);
  }

  const target = `${base.replace(/\/$/, "")}/${key.replace(/^\//, "")}?v=${encodeURIComponent(version)}`;
  return NextResponse.redirect(target, 302);
}

/** Kept for the update check: HEAD /download reports the published version. */
export async function HEAD() {
  const version = (process.env.APK_VERSION ?? "").trim();
  return new NextResponse(null, {
    status: version ? 200 : 404,
    headers: version ? { "x-apk-version": version } : {},
  });
}
