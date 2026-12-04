import { createHash } from "crypto";

const secret = () => process.env.ADMIN_SESSION_SECRET ?? "scraypr-dev-session";
export const adminEmail = () => (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();

export function adminToken(email: string) {
  return createHash("sha256").update(`${secret()}::${email.trim().toLowerCase()}`).digest("hex");
}

export function isAdminRequest(req: Request): boolean {
  const cookie = req.headers.get("cookie") ?? "";
  const m = cookie.match(/scraypr_admin=([a-f0-9]{64})/);
  const email = adminEmail();
  return Boolean(m && email && m[1] === adminToken(email));
}

export function sessionCookie(email: string) {
  return `scraypr_admin=${adminToken(email)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=21600`;
}

export const clearCookie = "scraypr_admin=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";