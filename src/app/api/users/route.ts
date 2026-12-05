import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { findUserByCode, listThreads, openThread, profileFor, searchUsers } from "@/lib/social";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET  /api/users?q=<code|name>   search people, or ?me=1 for my own profile
 * POST /api/users { action: "open", userCode } → thread id for a 1:1 chat
 */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ status: "error", message: "Sign in first." }, { status: 401 });
  }

  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? "";

  try {
    if (url.searchParams.get("me") === "1") {
      const me = await profileFor(session.userId);
      const threads = await listThreads(session.userId);
      return NextResponse.json({ status: "ok", me, threads });
    }

    if (!q.trim()) {
      return NextResponse.json({ status: "ok", results: [], threads: await listThreads(session.userId) });
    }

    const results = await searchUsers(q, 15);
    return NextResponse.json({
      status: "ok",
      results: results.filter((u) => u.id !== session.userId),
      exact: results.find((u) => u.userCode === q.trim().toUpperCase()) ?? null,
    });
  } catch (error) {
    console.error("users GET failed", error);
    return NextResponse.json(
      { status: "error", message: "Couldn't look that up just now." },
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
    const body = (await request.json()) as { action?: string; userCode?: string };
    if (body.action !== "open") {
      return NextResponse.json({ status: "error", message: "Unknown action" }, { status: 400 });
    }

    const other = await findUserByCode(body.userCode ?? "");
    if (!other) {
      return NextResponse.json(
        { status: "error", message: "No Sportykit user has that code." },
        { status: 404 }
      );
    }
    if (other.id === session.userId) {
      return NextResponse.json(
        { status: "error", message: "That's your own code." },
        { status: 400 }
      );
    }

    const thread = await openThread(session.userId, other.id);
    return NextResponse.json({ status: "ok", thread, other });
  } catch (error) {
    console.error("users POST failed", error);
    return NextResponse.json(
      { status: "error", message: "Couldn't open that chat." },
      { status: 500 }
    );
  }
}
