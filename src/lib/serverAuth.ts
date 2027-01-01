import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextRequest } from "next/server";
import { hashPasswordScrypt, verifyPasswordScrypt } from "./security";
import { getDataDir, writeFileAtomically } from "./serverStore";

export const SESSION_COOKIE_NAME = "md_owner_session";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

interface OwnerAuthOverride {
  password_hash?: string;
  session_version: number;
  updated_at: string;
}

export function getSessionCookieOptions(maxAgeSeconds: number = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

function getOwnerAuthFilePath(): string {
  return path.join(getDataDir(), "owner-auth.json");
}

function readOwnerAuthOverride(): OwnerAuthOverride | null {
  try {
    const filePath = getOwnerAuthFilePath();
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<OwnerAuthOverride>;
    const hasValidHash =
      typeof parsed.password_hash === "string" &&
      parsed.password_hash.startsWith("scrypt$");
    const parsedVersion = Number(parsed.session_version);
    const hasValidVersion =
      Number.isFinite(parsedVersion) && parsedVersion >= 1;

    if (hasValidHash || hasValidVersion) {
      return {
        ...(hasValidHash ? { password_hash: parsed.password_hash } : {}),
        session_version: hasValidVersion ? Math.floor(parsedVersion) : 1,
        updated_at: parsed.updated_at || new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeOwnerAuthOverride(next: OwnerAuthOverride): void {
  const dir = getDataDir();
  fs.mkdirSync(dir, { recursive: true });
  const filePath = getOwnerAuthFilePath();
  writeFileAtomically(filePath, JSON.stringify(next, null, 2));
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Best-effort owner-only permissions on POSIX filesystems
  }
}

export function getOwnerPassword(): string {
  return (process.env.OWNER_PASSWORD || "").trim();
}

export function isPasswordConfigured(): boolean {
  return (
    Boolean(readOwnerAuthOverride()?.password_hash) ||
    getOwnerPassword().length > 0
  );
}

/**
 * Safely updates the owner password via a salted scrypt hash in ./data/owner-auth.json
 * using a crash-safe atomic write and increments session_version to invalidate prior sessions.
 */
export function saveNewOwnerPassword(newPassword: string): void {
  const existing = readOwnerAuthOverride();
  const next: OwnerAuthOverride = {
    password_hash: hashPasswordScrypt(newPassword),
    session_version: (existing?.session_version || 0) + 1,
    updated_at: new Date().toISOString(),
  };
  writeOwnerAuthOverride(next);
}

/**
 * Increments session_version atomically without changing the owner password,
 * immediately revoking all active session cookies across all devices/browsers.
 */
export function revokeAllOwnerSessions(): number {
  const existing = readOwnerAuthOverride();
  const nextVersion = (existing?.session_version || 0) + 1;
  const next: OwnerAuthOverride = {
    ...(existing?.password_hash ? { password_hash: existing.password_hash } : {}),
    session_version: nextVersion,
    updated_at: new Date().toISOString(),
  };
  writeOwnerAuthOverride(next);
  return nextVersion;
}

function getSigningSecret(): string {
  const override = readOwnerAuthOverride();
  const versionSuffix = override ? `:v${override.session_version}` : "";
  const explicit = (process.env.SESSION_SECRET || "").trim();
  if (explicit.length >= 16) {
    return `${explicit}${versionSuffix}`;
  }
  const base =
    override?.password_hash || getOwnerPassword() || "mobile-doctor-local-dev";
  return crypto
    .createHash("sha256")
    .update(`mobile-doctor-session-v1:${base}${versionSuffix}`)
    .digest("hex");
}

function sha256Buf(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

export function verifyOwnerPassword(candidate: string): boolean {
  const override = readOwnerAuthOverride();
  if (override?.password_hash) {
    return verifyPasswordScrypt(candidate, override.password_hash);
  }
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
