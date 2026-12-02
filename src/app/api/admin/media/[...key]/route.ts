import { NextRequest, NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { r2, r2Bucket } from "@/lib/r2";
import { isAdmin } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/admin/media/scraypr/art/stadium.jpg  (body = raw bytes)
 *
 * Uploads club crests and other artwork into R2 from the operator's machine,
 * because the app is the only thing holding the bucket credentials. Admin only.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ key: string[] }> }
) {
  if (!(await isAdmin())) {
    return NextResponse.json({ status: "error", message: "Admins only." }, { status: 403 });
  }

  const { key: segments } = await params;
  const key = (segments || [])
    .map((s) => decodeURIComponent(s))
    .join("/")
    .replace(/\.\.+/g, "")
    .replace(/^\/+|\/+$/g, "");
  if (!key || !key.startsWith("scraypr/")) {
    return NextResponse.json({ status: "error", message: "Bad key." }, { status: 400 });
  }

  const body = Buffer.from(await req.arrayBuffer());
  if (body.length === 0 || body.length > 4_000_000) {
    return NextResponse.json({ status: "error", message: "Empty or too large." }, { status: 400 });
  }

  const contentType =
    req.headers.get("content-type") ||
    (key.endsWith(".png") ? "image/png" : key.endsWith(".jpg") ? "image/jpeg" : "application/octet-stream");

  await r2.send(
    new PutObjectCommand({
      Bucket: r2Bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=604800",
    })
  );

  return NextResponse.json({ status: "ok", key, bytes: body.length, url: `/api/media/${key}` });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ key: string[] }> }
) {
  const { key: segments } = await params;
  return NextResponse.json({
    status: "ok",
    usage: `POST raw bytes to /api/admin/media/${(segments || []).join("/")} as an admin.`,
  });
}
