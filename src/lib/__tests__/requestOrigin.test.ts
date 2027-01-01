import { describe, expect, it } from "vitest";
import {
  checkContentLengthLimit,
  MAX_AUTH_BODY_BYTES,
  MAX_LEDGER_BODY_BYTES,
  verifySameOrigin,
} from "../requestOrigin";

function makeHeaders(entries: Record<string, string>): Headers {
  return new Headers(entries);
}

describe("verifySameOrigin", () => {
  it("allows matching Origin and Host (including default ports)", () => {
    expect(
      verifySameOrigin(
        makeHeaders({
          host: "shop.mobiledoctor.bd",
          origin: "https://shop.mobiledoctor.bd",
          "sec-fetch-site": "same-origin",
        })
      ).ok
    ).toBe(true);

    expect(
      verifySameOrigin(
        makeHeaders({
          host: "shop.mobiledoctor.bd:443",
          origin: "https://shop.mobiledoctor.bd",
        })
      ).ok
    ).toBe(true);

    expect(
      verifySameOrigin(
        makeHeaders({
          host: "127.0.0.1:3000",
          origin: "http://127.0.0.1:3000",
        })
      ).ok
    ).toBe(true);
  });

  it("supports Nginx/Caddy X-Forwarded-Host reverse proxy headers", () => {
    expect(
      verifySameOrigin(
        makeHeaders({
          host: "127.0.0.1:3000",
          "x-forwarded-host": "ledger.mobiledoctor.bd, proxy.internal",
          origin: "https://ledger.mobiledoctor.bd",
        })
      ).ok
    ).toBe(true);
  });

  it("blocks cross-site Origin or Sec-Fetch-Site: cross-site", () => {
    const crossSite = verifySameOrigin(
      makeHeaders({
        host: "shop.mobiledoctor.bd",
        origin: "https://evil.example.com",
      })
    );
    expect(crossSite.ok).toBe(false);

    const fetchCross = verifySameOrigin(
      makeHeaders({
        host: "shop.mobiledoctor.bd",
        "sec-fetch-site": "cross-site",
      })
    );
    expect(fetchCross.ok).toBe(false);
  });

  it("falls back to Referer when Origin is absent and rejects invalid origins", () => {
    expect(
      verifySameOrigin(
        makeHeaders({
          host: "shop.mobiledoctor.bd",
          referer: "https://shop.mobiledoctor.bd/settings",
        })
      ).ok
    ).toBe(true);

    expect(
      verifySameOrigin(
        makeHeaders({
          host: "shop.mobiledoctor.bd",
          referer: "https://attacker.test/phish",
        })
      ).ok
    ).toBe(false);

    expect(
      verifySameOrigin(
        makeHeaders({
          host: "shop.mobiledoctor.bd",
          origin: "null",
        })
      ).ok
    ).toBe(false);
  });

  it("allows non-browser requests with no Origin or Referer", () => {
    expect(
      verifySameOrigin(makeHeaders({ host: "127.0.0.1:3000" })).ok
    ).toBe(true);
  });
});

describe("checkContentLengthLimit", () => {
  it("allows missing or within-limit Content-Length and rejects oversized payloads", () => {
    expect(checkContentLengthLimit(makeHeaders({}), MAX_LEDGER_BODY_BYTES).ok).toBe(
      true
    );
    expect(
      checkContentLengthLimit(
        makeHeaders({ "content-length": "2048" }),
        MAX_LEDGER_BODY_BYTES
      ).ok
    ).toBe(true);

    const tooBig = checkContentLengthLimit(
      makeHeaders({ "content-length": String(MAX_LEDGER_BODY_BYTES + 1) }),
      MAX_LEDGER_BODY_BYTES
    );
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) {
      expect(tooBig.reason).toContain("15 MB");
    }

    const authTooBig = checkContentLengthLimit(
      makeHeaders({ "content-length": String(MAX_AUTH_BODY_BYTES + 1) }),
      MAX_AUTH_BODY_BYTES
    );
    expect(authTooBig.ok).toBe(false);
    if (!authTooBig.ok) {
      expect(authTooBig.reason).toContain("8 KB");
    }

    const invalid = checkContentLengthLimit(
      makeHeaders({ "content-length": "not-a-number" }),
      MAX_LEDGER_BODY_BYTES
    );
    expect(invalid.ok).toBe(false);
  });
});
