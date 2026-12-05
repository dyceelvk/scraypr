import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { getSupportSettings, saveSupportSettings } from "@/lib/support";

/**
 * GET/PUT /api/admin/support — the support (donation) details the app shows.
 *
 * Same two ways in as the rest of the admin surface: an admin session, or
 * `Authorization: Bearer $ADMIN_API_TOKEN` so the RielOS console can set them.
 * Bank account numbers and crypto addresses live here, never in the repo.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function authorised(req: NextRequest): Promise<boolean> {
  const token = process.env.ADMIN_API_TOKEN;
  const header = req.headers.get("authorization") ?? "";
  if (token && header === `Bearer ${token}`) return true;
  return isAdmin();
}

export async function GET(req: NextRequest) {
  if (!(await authorised(req))) {
    return NextResponse.json({ status: "error", message: "Not authorised." }, { status: 401 });
  }
  return NextResponse.json({ status: "ok", support: await getSupportSettings() });
}

export async function PUT(req: NextRequest) {
  if (!(await authorised(req))) {
    return NextResponse.json({ status: "error", message: "Not authorised." }, { status: 401 });
  }
  try {
    const body = await req.json();
    const support = await saveSupportSettings(body?.support ?? body);
    return NextResponse.json({ status: "ok", support });
  } catch (error) {
    console.error("admin support save failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ status: "error", message: "Could not save the support details." }, { status: 500 });
  }
}
