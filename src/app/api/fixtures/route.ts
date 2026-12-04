import { FIXTURES } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET() {
  const drift = Math.floor(Date.now() / 60000) % 18;
  return Response.json(
    FIXTURES.map((f) => (f.status === "live" ? { ...f, minute: Math.min(90, f.minute + drift) } : f))
  );
}