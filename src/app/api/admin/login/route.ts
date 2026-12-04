import { adminEmail, sessionCookie, clearCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  const email = adminEmail();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email || !password) return Response.json({ error: "Admin credentials not configured on server" }, { status: 503 });
  if ((body.email ?? "").trim().toLowerCase() === email && body.password === password) {
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "content-type": "application/json", "set-cookie": sessionCookie(email) },
    });
  }
  return Response.json({ error: "Invalid credentials" }, { status: 401 });
}

export async function DELETE() {
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "content-type": "application/json", "set-cookie": clearCookie },
  });
}