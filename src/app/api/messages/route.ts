import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { listMessages, listThreads, markThreadRead, sendMessage } from "@/lib/social";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET  /api/messages                 → my threads
 * GET  /api/messages?thread=<id>     → that thread's messages (marks read)
 * POST /api/messages { threadId, kind, body, mediaUrl?, durationSeconds? }
 */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ status: "error", message: "Sign in first." }, { status: 401 });
  }

  const url = new URL(request.url);
  const thread = url.searchParams.get("thread");

  try {
    if (!thread) {
      return NextResponse.json({ status: "ok", threads: await listThreads(session.userId) });
    }

    const messages = await listMessages(session.userId, thread);
    await markThreadRead(session.userId, thread);
    return NextResponse.json({ status: "ok", thread, messages });
  } catch (error) {
    console.error("messages GET failed", error);
    return NextResponse.json(
      { status: "error", message: "Couldn't load those messages." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ status: "error", message: "Sign in first." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      threadId?: string;
      kind?: string;
      body?: string;
      mediaUrl?: string | null;
      durationSeconds?: number | null;
    };

    const threadId = String(body.threadId ?? "");
    const kind = body.kind === "voice" || body.kind === "image" ? body.kind : "text";
    const text = String(body.body ?? "").slice(0, 2000);

    if (!threadId) {
      return NextResponse.json({ status: "error", message: "Missing thread." }, { status: 400 });
    }
    if (kind === "text" && !text.trim()) {
      return NextResponse.json({ status: "error", message: "Type something first." }, { status: 400 });
    }
    if ((kind === "voice" || kind === "image") && !body.mediaUrl) {
      return NextResponse.json({ status: "error", message: "Upload finished without a file." }, { status: 400 });
    }

    // Voice notes are capped at 30 seconds, and they exist for people, not the
    // AI — nothing here is ever fed into the chat model.
    const rawSeconds =
      typeof body.durationSeconds === "number" ? Math.round(body.durationSeconds) : null;
    if (kind === "voice" && rawSeconds !== null && rawSeconds > 30) {
      return NextResponse.json(
        { status: "error", message: "Voice notes are capped at 30 seconds." },
        { status: 400 }
      );
    }

    const message = await sendMessage({
      userId: session.userId,
      threadId,
      kind,
      body: text,
      mediaUrl: body.mediaUrl ?? null,
      durationSeconds: rawSeconds === null ? null : Math.min(rawSeconds, 30),
    });

    if (!message) {
      return NextResponse.json(
        { status: "error", message: "That conversation isn't yours." },
        { status: 403 }
      );
    }

    return NextResponse.json({ status: "ok", message });
  } catch (error) {
    console.error("messages POST failed", error);
    return NextResponse.json(
      { status: "error", message: "Couldn't send that message." },
      { status: 500 }
    );
  }
}
