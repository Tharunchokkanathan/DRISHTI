import { describe, expect, it } from "vitest";
import { buildNavicGgaSentence, parseNavicNmea } from "../src/core/navic.js";
import { createApiApp } from "../src/server/app.js";

describe("NavIC (IRNSS) NMEA Telemetry Parser", () => {
  it("encodes and decodes $GIGGA NavIC sentences with HDOP uncertainty modeling", () => {
    const raw = buildNavicGgaSentence({
      lat: 13.0124,
      lon: 80.2412,
      altitudeM: 120,
      hdop: 1.1,
      satellitesInView: 9,
      timestampIso: "2026-12-01T08:42:15Z",
    });

    expect(raw.startsWith("$GIGGA,")).toBe(true);
    const parsed = parseNavicNmea(raw);
    expect(parsed.talkerId).toBe("GI");
    expect(parsed.constellation).toBe("NavIC (IRNSS)");
    expect(parsed.checksumValid).toBe(true);
    expect(parsed.lat).toBeCloseTo(13.0124, 4);
    expect(parsed.lon).toBeCloseTo(80.2412, 4);
    expect(parsed.satellitesInView).toBe(9);
    expect(parsed.hdop).toBe(1.1);
    expect(parsed.modeledUncertaintyM).toBeLessThan(3.0);
    expect(parsed.benchmarkLabel).toBe("NavIC-modeled benchmark data");
  });

  it("parses standard multi-GNSS $GNRMC sentences", () => {
    const body = "GNRMC,084215.00,A,1300.7440,N,08014.4720,E,012.5,035.0,011226,,,A";
    let xor = 0;
    for (let i = 0; i < body.length; i += 1) {
      xor ^= body.charCodeAt(i);
    }
    const rmc = `$${body}*${xor.toString(16).toUpperCase().padStart(2, "0")}`;
    const parsed = parseNavicNmea(rmc);
    expect(parsed.sentenceType).toBe("RMC");
    expect(parsed.constellation).toBe("Multi-GNSS + NavIC");
    expect(parsed.checksumValid).toBe(true);
    expect(parsed.lat).toBeCloseTo(13.0124, 3);
    expect(parsed.lon).toBeCloseTo(80.2412, 3);
  });

  it("rejects malformed NMEA sentences safely via API and sets CSP headers", async () => {
    const app = createApiApp();
    const badRes = await app.request("/api/navic/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sentence: "not-a-valid-nmea-string" }),
    });
    expect(badRes.status).toBe(400);
    expect(badRes.headers.get("Content-Security-Policy")).toContain("default-src 'self'");

    const sentence = buildNavicGgaSentence({
      lat: 13.0124,
      lon: 80.2412,
      altitudeM: 120,
    });
    const okRes = await app.request("/api/navic/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sentence }),
    });
    expect(okRes.status).toBe(200);
    const data = (await okRes.json()) as { constellation: string };
    expect(data.constellation).toBe("NavIC (IRNSS)");
  });
});
