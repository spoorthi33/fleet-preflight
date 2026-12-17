import { describe, expect, it } from "vitest";

// Pins how Vitest compares Temporal values, because our tests rely on it: Instants with `.equals`,
// Durations by their ISO text. If an upgrade changes this, these fail before any other test can
// pass by accident. Not a test file itself: each test project imports it from its own
// temporal-equality.test.ts, so it runs under every project's config.

const earlier = Temporal.Instant.from("2026-12-17T21:30:00Z");
const later = Temporal.Instant.from("2026-12-17T22:00:00Z");

describe("toEqual on Temporal values", () => {
  it("tells different Instants apart, also inside objects and arrays", () => {
    expect(earlier).not.toEqual(later);
    expect({ start: earlier }).not.toEqual({ start: later });
    expect([earlier]).not.toEqual([later]);
  });

  it("matches equal Instants", () => {
    expect({ start: earlier }).toEqual({ start: Temporal.Instant.from("2026-12-17T21:30:00Z") });
  });

  it("tells different Durations apart", () => {
    expect({ delay: Temporal.Duration.from({ minutes: 30 }) }).not.toEqual({
      delay: Temporal.Duration.from({ minutes: 60 }),
    });
    expect(Temporal.Duration.from({ minutes: 60 })).toEqual(
      Temporal.Duration.from({ minutes: 60 }),
    );
  });

  it("compares Durations by ISO text, so PT60M is not PT1H", () => {
    expect(Temporal.Duration.from({ minutes: 60 })).not.toEqual(
      Temporal.Duration.from({ hours: 1 }),
    );
  });
});
