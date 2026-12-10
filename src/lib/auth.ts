import crypto from "crypto";
import { cookies } from "next/headers";

export type UserRole = "admin" | "promoter";

export const ADMIN_COOKIE_NAME = "cf_natal_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

function getSecret(): string {
  return process.env.AUTH_SECRET || "dev-secret-change-in-production";
}

function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD || "admin123";
}

function getPromoterPassword(): string | null {
  const configured = process.env.PROMOTER_PASSWORD?.trim();
  if (configured) return configured;
  return process.env.NODE_ENV !== "production" ? "promotora123" : null;
}

function timingSafeEqualStrings(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr);
  const b = Buffer.from(bStr);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signPayload(payload: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");
}

export function authenticatePassword(password: string): UserRole | null {
  if (!password) return null;
  if (timingSafeEqualStrings(password, getAdminPassword())) {
    return "admin";
  }
  const promoterPass = getPromoterPassword();
  if (promoterPass && timingSafeEqualStrings(password, promoterPass)) {
    return "promoter";
  }
  return null;
}

export function verifyPassword(password: string): boolean {
  return authenticatePassword(password) === "admin";
}

export function createSessionToken(role: UserRole = "admin"): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `${role}.${exp}`;
  const sig = signPayload(payload);
  return `${payload}.${sig}`;
}

export function getSessionRoleFromToken(
  token: string | undefined
): UserRole | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [role, expStr, sig] = parts;
  if (role !== "admin" && role !== "promoter") return null;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  const expectedSig = signPayload(`${role}.${expStr}`);
  if (!timingSafeEqualStrings(sig, expectedSig)) return null;
  return role;
}

export function verifySessionToken(token: string | undefined): boolean {
  return getSessionRoleFromToken(token) !== null;
}

export async function getSessionRole(): Promise<UserRole | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return getSessionRoleFromToken(token);
}

export async function isAuthenticated(): Promise<boolean> {
  return (await getSessionRole()) !== null;
}

export async function isAdminAuthenticated(): Promise<boolean> {
  return (await getSessionRole()) === "admin";
}
