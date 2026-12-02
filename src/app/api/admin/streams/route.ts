import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { claimAdmin, isAdmin } from "@/lib/admin";
import { addStream, deleteStream, listStreams, updateStream } from "@/lib/streams";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET    /api/admin/streams            → every configured stream link
 * POST   /api/admin/streams            → add one
 * PATCH  /api/admin/streams { id, … }  → edit / enable / disable
 * DELETE /api/admin/streams?id=1       → remove
 */
export async function GET(request: Request) {
  // First-run bootstrap: POST { action: "claim" } before anyone is an admin.
  if (new URL(request.url).searchParams.get("claim") === "1") {
    return NextResponse.json(await claimAdmin());
  }
  if (!(await isAdmin())) {
    return NextResponse.json({ status: "error", message: "Admin only." }, { status: 403 });
  }
  try {
    return NextResponse.json({ status: "ok", streams: await listStreams() });
  } catch (error) {
    console.error("streams GET failed", error);
    return NextResponse.json({ status: "error", message: "Could not load streams." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (body.action === "claim") {
    return NextResponse.json(await claimAdmin());
  }
  if (!(await isAdmin())) {
    return NextResponse.json({ status: "error", message: "Admin only." }, { status: 403 });
  }
  try {
    const label = String(body.label ?? "").trim();
    const url = String(body.url ?? "").trim();

    if (!label) {
      return NextResponse.json({ status: "error", message: "Give the link a name." }, { status: 400 });
    }
    if (!url) {
      return NextResponse.json({ status: "error", message: "Paste the server URL." }, { status: 400 });
    }
    if (!/^https?:\/\//i.test(url)) {
      return NextResponse.json(
        { status: "error", message: "The URL must start with http:// or https://" },
        { status: 400 }
      );
    }

    const stream = await addStream({
      matchId: body.matchId ? String(body.matchId) : null,
      homeTeam: body.homeTeam ? String(body.homeTeam) : null,
      awayTeam: body.awayTeam ? String(body.awayTeam) : null,
      league: body.league ? String(body.league) : null,
      label,
      url,
      kind: (body.kind as "hls" | "mp4" | "iframe" | "external") ?? undefined,
      isPrimary: body.isPrimary !== false,
    });

    return NextResponse.json({ status: "ok", stream });
  } catch (error) {
    console.error("streams POST failed", error);
    return NextResponse.json(
      { status: "error", message: error instanceof Error ? error.message : "Could not save." },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ status: "error", message: "Admin only." }, { status: 403 });
  }
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = Number(body.id);
    if (!Number.isFinite(id)) {
      return NextResponse.json({ status: "error", message: "Missing id." }, { status: 400 });
    }
    const updated = await updateStream(id, {
      label: body.label ? String(body.label) : undefined,
      url: body.url ? String(body.url) : undefined,
      active: typeof body.active === "boolean" ? body.active : undefined,
      isPrimary: typeof body.isPrimary === "boolean" ? body.isPrimary : undefined,
    });
    if (!updated) {
      return NextResponse.json({ status: "error", message: "Not found." }, { status: 404 });
    }
    return NextResponse.json({ status: "ok", stream: updated });
  } catch (error) {
    console.error("streams PATCH failed", error);
    return NextResponse.json({ status: "error", message: "Could not update." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ status: "error", message: "Admin only." }, { status: 403 });
  }
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isFinite(id)) {
    return NextResponse.json({ status: "error", message: "Missing id." }, { status: 400 });
  }
  await deleteStream(id);
  return NextResponse.json({ status: "ok" });
}

export async function OPTIONS() {
  const session = await getSession();
  return NextResponse.json({ signedIn: !!session });
}
