import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createSessionToken,
  isPasswordConfigured,
  revokeAllOwnerSessions,
  saveNewOwnerPassword,
  verifyOwnerPassword,
  verifySessionToken,
} from "../serverAuth";

describe("serverAuth", () => {
  let tmpDir: string;
  const origDataDir = process.env.DATA_DIR;
  const origOwnerPassword = process.env.OWNER_PASSWORD;
  const origSessionSecret = process.env.SESSION_SECRET;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "md-auth-test-"));
    process.env.DATA_DIR = tmpDir;
    process.env.OWNER_PASSWORD = "initial-shop-password";
    process.env.SESSION_SECRET = "0123456789abcdef0123456789abcdef";
  });

  afterEach(() => {
    if (origDataDir === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = origDataDir;
    if (origOwnerPassword === undefined) delete process.env.OWNER_PASSWORD;
    else process.env.OWNER_PASSWORD = origOwnerPassword;
    if (origSessionSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = origSessionSecret;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("creates, verifies, and rejects tampered or expired session tokens", () => {
    const token = createSessionToken();
    expect(verifySessionToken(token)).toBe(true);
    expect(verifySessionToken(`${token}x`)).toBe(false);
    expect(verifySessionToken("1000.deadbeef.badsignature")).toBe(false);
    expect(verifySessionToken("")).toBe(false);
  });

  it("revokes all active sessions across devices without breaking env OWNER_PASSWORD", () => {
    const beforeToken = createSessionToken();
    expect(verifySessionToken(beforeToken)).toBe(true);

    const nextVersion = revokeAllOwnerSessions();
    expect(nextVersion).toBe(1);

    // Old token must immediately fail verification
    expect(verifySessionToken(beforeToken)).toBe(false);

    // Env password still works because no password_hash override was written
    expect(isPasswordConfigured()).toBe(true);
    expect(verifyOwnerPassword("initial-shop-password")).toBe(true);
    expect(verifyOwnerPassword("wrong-password")).toBe(false);

    // Fresh token issued after revocation verifies cleanly
    const afterToken = createSessionToken();
    expect(verifySessionToken(afterToken)).toBe(true);
  });

  it("preserves scrypt password hash when revoking sessions after password change", () => {
    saveNewOwnerPassword("new-strong-password-99");
    expect(verifyOwnerPassword("new-strong-password-99")).toBe(true);
    expect(verifyOwnerPassword("initial-shop-password")).toBe(false);

    const tokenBeforeRevoke = createSessionToken();
    expect(verifySessionToken(tokenBeforeRevoke)).toBe(true);

    const nextVersion = revokeAllOwnerSessions();
    expect(nextVersion).toBe(2);
    expect(verifySessionToken(tokenBeforeRevoke)).toBe(false);
    expect(verifyOwnerPassword("new-strong-password-99")).toBe(true);
  });
});
