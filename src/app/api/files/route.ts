import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { presignUpload, mediaUrl } from "@/lib/r2";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
  // Voice notes recorded in the app.
  "audio/webm": ".webm",
  "audio/mp4": ".m4a",
  "audio/mpeg": ".mp3",
  "audio/ogg": ".ogg",
  "audio/wav": ".wav",
};

/** Upload purposes map to their own R2 prefix. */
const PURPOSES: Record<string, string> = {
  chat: "scraypr/chat",
  voice: "scraypr/voice",
  avatar: "scraypr/avatar",
};

/**
 * Issues a short-lived presigned URL so the browser can upload a predictor
 * photo straight into Cloudflare R2, then returns the app-route URL that
 * serves it back.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const filename: string = String(body.filename || "photo");
    const contentType: string = String(body.contentType || "");

    const ext = ALLOWED_TYPES[contentType];
    if (!ext) {
      return NextResponse.json(
        {
          status: "error",
          message: "Unsupported file type. Use JPEG, PNG, WEBP, GIF, AVIF or an audio format.",
        },
        { status: 400 }
      );
    }

    const purpose = PURPOSES[String(body.purpose ?? "chat")] ?? PURPOSES.chat;
    const key = `${purpose}/${crypto.randomUUID()}${ext}`;
    const uploadUrl = await presignUpload(key, contentType);

    return NextResponse.json({
      status: "ok",
      key,
      uploadUrl,
      url: mediaUrl(key),
      filename,
    });
  } catch (error) {
    console.error("Error creating R2 upload:", error);
    return NextResponse.json(
      { status: "error", message: "Could not prepare upload" },
      { status: 500 }
    );
  }
}
