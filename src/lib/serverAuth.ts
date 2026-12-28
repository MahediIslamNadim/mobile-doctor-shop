import crypto from "crypto";
import { NextRequest } from "next/server";

export const SESSION_COOKIE_NAME = "md_owner_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function getOwnerPassword(): string {
  return (process.env.OWNER_PASSWORD || "").trim();
}

export function isPasswordConfigured(): boolean {
  return getOwnerPassword().length > 0;
}

function getSigningSecret(): string {
  const explicit = (process.env.SESSION_SECRET || "").trim();
  if (explicit.length >= 16) return explicit;
  const pwd = getOwnerPassword() || "mobile-doctor-local-dev";
  return crypto
    .createHash("sha256")
    .update(`mobile-doctor-session-v1:${pwd}`)
    .digest("hex");
}

function sha256Buf(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

export function verifyOwnerPassword(candidate: string): boolean {
  const expected = getOwnerPassword();
  if (!expected) return true;
  if (!candidate) return false;
  return crypto.timingSafeEqual(sha256Buf(candidate), sha256Buf(expected));
}

export function createSessionToken(): string {
  const exp = Date.now() + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(12).toString("hex");
  const payload = `${exp}.${nonce}`;
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expStr, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const payload = `${expStr}.${nonce}`;
  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("hex");
  try {
    return crypto.timingSafeEqual(
      Buffer.from(sig, "utf8"),
      Buffer.from(expectedSig, "utf8")
    );
  } catch {
    return false;
  }
}

export function isRequestAuthenticated(req: NextRequest): boolean {
  if (!isPasswordConfigured()) return true;
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
