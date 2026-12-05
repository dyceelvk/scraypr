import { NextResponse } from "next/server";
import { S3Client, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * /download — the single link every user is given.
 *
 * The APK lives in a private R2 bucket, so a plain `Location:` to the object
 * would hand the user a 400. Instead we sign a short-lived GET and redirect to
 * that: the bytes stream straight from R2 to the phone, the bucket stays private,
 * and the link cannot be hot-linked indefinitely.
 *
 * Version comes from APK_VERSION so shipping a build is an env change, not a
 * redeploy of the app.
 */
function r2(): S3Client | null {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) return null;
  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

export async function GET(req: Request) {
  /* An iPhone cannot install an APK. Old links, cached banners and shared URLs
     still point here, so those visitors get the Add to Home Screen steps instead
     of a file their phone has no idea what to do with. The app's own shell is
     Android-only, so it keeps receiving what it asked for. */
  const ua = req.headers.get("user-agent") ?? "";
  const wantsAndroid = new URL(req.url).searchParams.get("device") === "android";
  const isIOS = /iPhone|iPad|iPod/.test(ua) && !/ SportykitApp\//.test(ua);
  if (isIOS && !wantsAndroid) return NextResponse.redirect(new URL("/?install=home-screen", req.url), 302);

  const version = (process.env.APK_VERSION ?? "").trim();
  const bucket = process.env.R2_BUCKET?.trim() || "sportykit";
  /* The release object moved with the rename. A build is uploaded to
     `sportykit/releases/sportykit.apk`; until one is, the old object still
     answers, so the download link never breaks. */
  const legacyKey = "scraypr/releases/scraypr.apk";
  const key = process.env.APK_KEY?.trim() || "sportykit/releases/sportykit.apk";

  if (!version) {
    // Nothing published yet — say so honestly instead of a broken redirect.
    return NextResponse.redirect(new URL("/download/status", req.url), 302);
  }

  const client = r2();
  if (!client) {
    return NextResponse.redirect(new URL("/download/status", req.url), 302);
  }

  try {
    // Pick whichever object actually exists, newest first.
    let objectKey = key;
    try {
      await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    } catch {
      try {
        await client.send(new HeadObjectCommand({ Bucket: bucket, Key: legacyKey }));
        objectKey = legacyKey;
      } catch {
        return NextResponse.redirect(new URL("/download/status", req.url), 302);
      }
    }

    // 10 minutes is plenty for a phone to start the transfer.
    const signed = await getSignedUrl(
      client,
      new GetObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        ResponseContentDisposition: `attachment; filename="sportykit-${version}.apk"`,
        ResponseContentType: "application/vnd.android.package-archive",
      }),
      { expiresIn: 600 }
    );
    return NextResponse.redirect(signed, 302);
  } catch {
    return NextResponse.redirect(new URL("/download/status", req.url), 302);
  }
}

/** Update check: HEAD /download reports the published version. */
export async function HEAD() {
  const version = (process.env.APK_VERSION ?? "").trim();
  return new NextResponse(null, {
    status: version ? 200 : 404,
    headers: version ? { "x-apk-version": version } : {},
  });
}
