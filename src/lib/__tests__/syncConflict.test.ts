import { describe, expect, it } from "vitest";
import {
  buildLedgerSaveHeaders,
  classifyLedgerSaveResponse,
  LEDGER_EXPECTED_UPDATED_AT_HEADER,
} from "../syncConflict";

describe("syncConflict helpers", () => {
  it("attaches X-Ledger-Expected-Updated-At header when version is known and not forced", () => {
    const headers = buildLedgerSaveHeaders("2026-12-31T10:00:00.000Z");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(headers[LEDGER_EXPECTED_UPDATED_AT_HEADER]).toBe(
      "2026-12-31T10:00:00.000Z"
    );
  });

  it("omits concurrency header when force=true or version is absent", () => {
    const forced = buildLedgerSaveHeaders("2026-12-31T10:00:00.000Z", true);
    expect(forced[LEDGER_EXPECTED_UPDATED_AT_HEADER]).toBeUndefined();

    const empty = buildLedgerSaveHeaders(null, false);
    expect(empty[LEDGER_EXPECTED_UPDATED_AT_HEADER]).toBeUndefined();
  });

  it("classifies 200 OK, 409 Conflict, 401 Unauthorized, and 500 errors accurately", () => {
    expect(
      classifyLedgerSaveResponse(200, {
        ok: true,
        updated_at: "2026-12-31T11:00:00.000Z",
      })
    ).toEqual({
      kind: "synced",
      updatedAt: "2026-12-31T11:00:00.000Z",
    });

    expect(
      classifyLedgerSaveResponse(409, {
        error: "Conflict detected",
        server_updated_at: "2026-12-31T10:59:00.000Z",
      })
    ).toEqual({
      kind: "conflict",
      serverUpdatedAt: "2026-12-31T10:59:00.000Z",
      message: "Conflict detected",
    });

    expect(classifyLedgerSaveResponse(401, null)).toEqual({
      kind: "unauthorized",
    });

    expect(classifyLedgerSaveResponse(500, { error: "Disk full" })).toEqual({
      kind: "error",
      message: "Disk full",
    });
  });
});
