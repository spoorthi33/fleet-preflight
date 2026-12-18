import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { assign } from "./assign";
import type { Night } from "./night";
import { nightArbitrary } from "./night.arbitrary";
import { nextMissionBlocking } from "./placement";
import { codes, deepFreeze, plain, verdictOf } from "./night.fixture";
import type { Suggestion } from "./suggestion";
import { suggestTrucks } from "./suggestion";
import type { Status } from "./verdict";
import { evaluateNight } from "./verdict";

// fast-check picks a random seed and prints { seed, path } on failure; pass them to fc.assert to replay.

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Every public answer about a night, keyed by ids rather than by the order the night lists things in. */
function answersById(of: Night): unknown {
  const missionIds = of.missions.map((m) => m.id).toSorted(compareIds);
  const truckIds = of.trucks.map((t) => t.id).toSorted(compareIds);
  const verdicts = (tonight: Night) =>
    evaluateNight(tonight).toSorted((a, b) => compareIds(a.missionId, b.missionId));
  return plain({
    verdicts: verdicts(of),
    suggestions: missionIds.map((id) => suggestTrucks(of, id)),
    assignments: missionIds.flatMap((missionId) =>
      truckIds.map((truckId) => {
        const result = assign(of, missionId, truckId);
        return result.ok ? { ok: true, verdicts: verdicts(result.night) } : result;
      }),
    ),
  });
}

const SEVERITY: Record<Status, number> = { ready: 0, reassigned: 0, "at-risk": 1, blocked: 2 };

function suggestionsFor(of: Night, missionId: string): readonly Suggestion[] {
  const result = suggestTrucks(of, missionId);
  return result.ok ? result.suggestions : [];
}

/** Every public answer about a night: verdicts, suggestions, and every possible assignment. */
function everything(of: Night): unknown {
  return {
    verdicts: evaluateNight(of),
    suggestions: of.missions.map((m) => suggestTrucks(of, m.id)),
    assignments: of.missions.flatMap((m) => of.trucks.map((t) => assign(of, m.id, t.id))),
  };
}

describe("night properties", () => {
  it("never mutates its input, and the same input gives the same output", () => {
    fc.assert(
      fc.property(nightArbitrary, (generated) => {
        const before = plain(generated);
        const frozen = deepFreeze(generated);
        const first = plain(everything(frozen));
        const second = plain(everything(frozen));
        expect(plain(frozen)).toEqual(before);
        expect(second).toEqual(first);
      }),
    );
  });

  it("the order a night lists its missions and trucks in never changes an answer", () => {
    fc.assert(
      fc.property(
        nightArbitrary.chain((generated) =>
          fc.tuple(
            fc.constant(generated),
            fc.shuffledSubarray([...generated.missions], { minLength: generated.missions.length }),
            fc.shuffledSubarray([...generated.trucks], { minLength: generated.trucks.length }),
          ),
        ),
        ([generated, missions, trucks]) => {
          const reordered = { ...generated, missions, trucks };
          expect(answersById(reordered)).toEqual(answersById(generated));
        },
      ),
    );
  });

  it("removing a rain window never makes any mission's status worse", () => {
    fc.assert(
      fc.property(
        nightArbitrary.filter((generated) => generated.rain.length > 0),
        fc.nat(),
        (generated, pick) => {
          const removed = pick % generated.rain.length;
          const drier = { ...generated, rain: generated.rain.filter((_, i) => i !== removed) };
          const wetVerdicts = evaluateNight(generated);
          const dryVerdicts = evaluateNight(drier);
          wetVerdicts.forEach((wet, i) => {
            const dry = dryVerdicts[i];
            expect(dry?.missionId).toBe(wet.missionId);
            expect(SEVERITY[dry?.status ?? "blocked"]).toBeLessThanOrEqual(SEVERITY[wet.status]);
          });
        },
      ),
    );
  });

  it("rain-cleared trucks never get weather reasons", () => {
    fc.assert(
      fc.property(nightArbitrary, (generated) => {
        const clearedTrucks = new Set(
          generated.trucks.filter((t) => t.rainCleared).map((t) => t.id),
        );
        const clearedMissions = new Set(
          generated.missions.filter((m) => clearedTrucks.has(m.truckId)).map((m) => m.id),
        );
        const weatherCodes = evaluateNight(generated)
          .flatMap((verdict) =>
            clearedMissions.has(verdict.missionId)
              ? codes(verdict.blocking).concat(codes(verdict.risks))
              : [],
          )
          .filter((code) => code === "rain-not-cleared" || code === "rain-near");
        expect(weatherCodes).toEqual([]);
      }),
    );
  });

  it("status is blocked if and only if there is a blocking reason", () => {
    fc.assert(
      fc.property(nightArbitrary, (generated) => {
        for (const verdict of evaluateNight(generated)) {
          expect(verdict.status === "blocked").toBe(verdict.blocking.length > 0);
        }
      }),
    );
  });

  it("assigning any suggestion leaves the mission not blocked, reachable both ways, no R3 conflict", () => {
    fc.assert(
      fc.property(nightArbitrary, (generated) => {
        for (const m of generated.missions) {
          for (const suggestion of suggestionsFor(generated, m.id)) {
            const result = assign(generated, m.id, suggestion.truckId);
            expect(result.ok).toBe(true);
            if (!result.ok) continue;
            expect(verdictOf(result.night, m.id).status).not.toBe("blocked");
            const moved = result.night.missions.find((each) => each.id === m.id);
            expect(
              moved && nextMissionBlocking(result.night, moved, suggestion.truckId, moved),
            ).toEqual([]);
            for (const other of result.night.missions) {
              if (other.truckId !== suggestion.truckId) continue;
              const conflicts = verdictOf(result.night, other.id).blocking.filter(
                (reason) =>
                  reason.code === "turnaround-too-short" &&
                  (other.id === m.id || reason.otherMissionId === m.id),
              );
              expect(conflicts).toEqual([]);
            }
          }
        }
      }),
    );
  });

  it("suggestions start no earlier than now, from where the truck really is", () => {
    fc.assert(
      fc.property(nightArbitrary, (generated) => {
        for (const m of generated.missions) {
          for (const suggestion of suggestionsFor(generated, m.id)) {
            expect(
              Temporal.Instant.compare(suggestion.start, generated.now),
            ).toBeGreaterThanOrEqual(0);
            const before = generated.missions
              .filter(
                (other) =>
                  other.truckId === suggestion.truckId &&
                  Temporal.Instant.compare(other.start, suggestion.start) <= 0,
              )
              .toSorted(
                (a, b) =>
                  Temporal.Instant.compare(a.start, b.start) ||
                  Temporal.Instant.compare(a.end, b.end) ||
                  (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
              )
              .at(-1);
            const startTerminal = generated.trucks.find(
              (t) => t.id === suggestion.truckId,
            )?.startTerminal;
            expect(suggestion.qualifies.location).toBe(before?.to ?? startTerminal);
          }
        }
      }),
    );
  });

  it("a mission that has started (start <= now) gets no suggestion and no successful assign", () => {
    fc.assert(
      fc.property(nightArbitrary, (generated) => {
        for (const m of generated.missions) {
          if (Temporal.Instant.compare(m.start, generated.now) > 0) continue;
          const suggestions = suggestTrucks(generated, m.id);
          expect(suggestions.ok ? "ok" : suggestions.reason).toBe("mission-started");
          for (const t of generated.trucks) {
            const result = assign(generated, m.id, t.id);
            expect(result.ok ? "ok" : result.reason).toBe("mission-started");
          }
        }
      }),
    );
  });

  it("suggestions: at most 3, sorted as ranked, never the current truck", () => {
    fc.assert(
      fc.property(nightArbitrary, (generated) => {
        for (const m of generated.missions) {
          const suggestions = suggestionsFor(generated, m.id);
          expect(suggestions.length).toBeLessThanOrEqual(3);
          expect(suggestions.map((s) => s.truckId)).not.toContain(m.truckId);
          for (let i = 1; i < suggestions.length; i += 1) {
            const [a, b] = [suggestions[i - 1], suggestions[i]];
            if (a === undefined || b === undefined) continue;
            const byDelay = Temporal.Duration.compare(a.delay, b.delay);
            const byMargin = Temporal.Duration.compare(
              b.qualifies.passMargin,
              a.qualifies.passMargin,
            );
            const byId = a.truckId < b.truckId ? -1 : 1;
            expect(byDelay !== 0 ? byDelay : byMargin !== 0 ? byMargin : byId).toBe(-1);
          }
        }
      }),
    );
  });
});
