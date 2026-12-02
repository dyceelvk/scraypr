import { NextResponse } from "next/server";
import { answerChat, type ChatReply } from "@/lib/chat-brain";
import { getSession } from "@/lib/session";
import { consumeAiQuota, readAiQuota } from "@/lib/social";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/ai/chat
 *
 * Body: { message: string, stream?: boolean }
 *
 * The conversational agent. Answers in two shapes:
 *   • `stream: true`  → newline-delimited JSON (NDJSON). A `step` event is pushed
 *     as each stage of the research completes, then one `result` event with the
 *     finished reply, then `done`. This is what makes the chat feel like it is
 *     working instead of hanging.
 *   • default         → a single JSON `ChatReply`.
 *
 * Always 200 for a well-formed request: a failed search is a real answer, not an
 * HTTP error, and the UI shows it as a message rather than a broken screen.
 */
export async function POST(request: Request) {
  let body: {
    message?: unknown;
    stream?: unknown;
    refresh?: unknown;
    history?: unknown;
    excludeEventIds?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { status: "error", message: "Send JSON with a `message` field." },
      { status: 400 }
    );
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) {
    return NextResponse.json(
      { status: "error", message: "Ask me something — the message was empty." },
      { status: 400 }
    );
  }
  if (message.length > 600) {
    return NextResponse.json(
      { status: "error", message: "That's a long one — keep it under 600 characters." },
      { status: 400 }
    );
  }

  // 30 AI requests per account per day, enforced server-side.
  const session = await getSession();
  let quota = session ? await readAiQuota(session.userId) : null;
  if (session) {
    const gate = await consumeAiQuota(session.userId);
    if (!gate.allowed) {
      return NextResponse.json(
        {
          status: "limit",
          message: `You've used all ${gate.quota.limit} AI requests for today. It resets at midnight, or you can keep chatting with real people in Community.`,
          quota: gate.quota,
        },
        { status: 429 }
      );
    }
    quota = gate.quota;
  }

  const wantStream = body.stream === true;

  // Conversation context: recent turns (so follow-ups make sense) and the
  // fixtures already shown (so "other games" really means other games).
  const history = Array.isArray(body.history)
    ? (body.history as unknown[])
        .filter(
          (h): h is { role: "user" | "assistant"; content: string } =>
            !!h &&
            typeof h === "object" &&
            ((h as { role?: unknown }).role === "user" ||
              (h as { role?: unknown }).role === "assistant") &&
            typeof (h as { content?: unknown }).content === "string"
        )
        .slice(-6)
        .map((h) => ({ role: h.role, content: h.content.slice(0, 500) }))
    : [];
  const excludeEventIds = Array.isArray(body.excludeEventIds)
    ? (body.excludeEventIds as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 80)
    : [];

  if (!wantStream) {
    const reply = await answerChat(message, {
      forceRefresh: body.refresh === true,
      history,
      excludeEventIds,
    });
    return NextResponse.json({ status: "ok", reply, quota });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };

      try {
        // The agent emits each step the moment that stage finishes, so the chat
        // narrates its own research instead of showing a dead spinner.
        const reply: ChatReply = await answerChat(message, {
          forceRefresh: body.refresh === true,
          history,
          excludeEventIds,
          onStep: (step) => send({ type: "step", step }),
        });
        send({ type: "result", reply });
        send({ type: "quota", quota });
        send({ type: "done" });
      } catch (error) {
        send({
          type: "error",
          message:
            error instanceof Error
              ? error.message
              : "The agent hit an unexpected error. Try again.",
        });
        send({ type: "done" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function GET() {
  // The chat header shows "N of 30 AI requests left today", so it needs the
  // counter before the first message of the session.
  const session = await getSession();
  const quota = session
    ? await readAiQuota(session.userId)
    : { used: 0, limit: 30, remaining: 30, resetsAt: "" };
  return NextResponse.json({
    status: "ok",
    quota,
    usage: "POST { message } — ask about fixtures, analytics, or request a betting code.",
  });
}
