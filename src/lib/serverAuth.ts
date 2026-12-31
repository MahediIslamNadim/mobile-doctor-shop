import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextRequest } from "next/server";
import { hashPasswordScrypt, verifyPasswordScrypt } from "./security";
import { getDataDir, writeFileAtomic } from "./serverStore";

export const SESSION_COOKIE_NAME = "md_owner_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const HEX_64_RE = /^[a-f0-9]{64}$/;

interface OwnerAuthOverride {
  password_hash: string;
  session_version: number;
  updated_at: string;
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
    if (
      typeof parsed.password_hash === "string" &&
      parsed.password_hash.startsWith("scrypt$")
    ) {
      return {
        password_hash: parsed.password_hash,
        session_version: Number(parsed.session_version) || 1,
        updated_at: parsed.updated_at || new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function getOwnerPassword(): string {
  return (process.env.OWNER_PASSWORD || "").trim();
}

export function isPasswordConfigured(): boolean {
  return readOwnerAuthOverride() !== null || getOwnerPassword().length > 0;
}

/**
 * Safely updates the owner password via a salted scrypt hash in ./data/owner-auth.json
 * and increments session_version to invalidate prior sessions.
 */
export function saveNewOwnerPassword(newPassword: string): void {
  const dir = getDataDir();
  fs.mkdirSync(dir, { recursive: true });
  const existing = readOwnerAuthOverride();
  const next: OwnerAuthOverride = {
    password_hash: hashPasswordScrypt(newPassword),
    session_version: (existing?.session_version || 0) + 1,
    updated_at: new Date().toISOString(),
  };
  const filePath = getOwnerAuthFilePath();
  writeFileAtomic(filePath, JSON.stringify(next, null, 2), { mode: 0o600 });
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
  if (override) {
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
  if (!nonce || !HEX_64_RE.test(sig)) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const payload = `${expStr}.${nonce}`;
  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("hex");
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

export function isRequestAuthenticated(req: NextRequest): boolean {
  if (!isPasswordConfigured()) return true;
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
