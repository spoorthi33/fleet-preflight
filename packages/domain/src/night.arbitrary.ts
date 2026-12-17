// Test-only: small random nights, 18:00 to 06:00 UTC, on a 5-minute grid.

import fc from "fast-check";

import type {
  Corridor,
  LaneCorridor,
  Mission,
  Night,
  RainWindow,
  Reassignment,
  Terminal,
  Truck,
} from "./night";

const TERMINALS: readonly Terminal[] = [
  "Larkfield",
  "Stonebridge",
  "Willowmere",
  "Pinecrest",
  "Kettle Rock",
];
const CORRIDORS: readonly Corridor[] = ["A", "B", "C", "D", "E"];
/** Corridor A, the board's storm corridor, comes up most, so rain often hits a mission's lane. */
const corridorArbitrary: fc.Arbitrary<Corridor> = fc.oneof(
  { weight: 2, arbitrary: fc.constant<Corridor>("A") },
  { weight: 3, arbitrary: fc.constantFrom(...CORRIDORS) },
);
const NIGHT_START = Temporal.Instant.from("2026-12-16T18:00:00Z");

const TERMINAL_PAIRS: readonly (readonly [Terminal, Terminal])[] = TERMINALS.flatMap((from, i) =>
  TERMINALS.slice(i + 1).map((to) => [from, to] as const),
);

/** An instant `earliest` to `latest` minutes after 18:00, on a 5-minute grid. */
function instant(latest: number, earliest = 0): fc.Arbitrary<Temporal.Instant> {
  return fc
    .integer({ min: earliest / 5, max: latest / 5 })
    .map((steps) => NIGHT_START.add({ minutes: steps * 5 }));
}

function length(shortest: number, longest: number): fc.Arbitrary<Temporal.Duration> {
  return fc
    .integer({ min: shortest / 5, max: longest / 5 })
    .map((steps) => Temporal.Duration.from({ minutes: steps * 5 }));
}

/** Most lanes have a corridor; a few are missing, to exercise lane-unknown. */
const lanes: fc.Arbitrary<LaneCorridor[]> = fc
  .tuple(
    ...TERMINAL_PAIRS.map(([from, to]) =>
      fc
        .option(
          fc.record({
            corridor: corridorArbitrary,
            reversed: fc.boolean(),
          }),
          { nil: undefined, freq: 10 },
        )
        .map((lane) =>
          lane === undefined
            ? undefined
            : lane.reversed
              ? { from: to, to: from, corridor: lane.corridor }
              : { from, to, corridor: lane.corridor },
        ),
    ),
  )
  .map((all) => all.filter((lane) => lane !== undefined));

const rainWindow: fc.Arbitrary<RainWindow> = fc
  .record({ corridor: corridorArbitrary, start: instant(700), span: length(30, 360) })
  .map(({ corridor, start, span }) => ({ corridor, start, end: start.add(span) }));

function truck(id: string): fc.Arbitrary<Truck> {
  return fc.record({
    id: fc.constant(id),
    rainCleared: fc.boolean(),
    passValidUntil: instant(840, 240),
    startTerminal: fc.constantFrom(...TERMINALS),
  });
}

function missions(truckIds: readonly string[]): fc.Arbitrary<Mission[]> {
  const one = fc.record({
    truckId: fc.constantFrom(...truckIds),
    lane: fc.constantFrom(...TERMINAL_PAIRS),
    reversed: fc.boolean(),
    start: instant(600),
    span: length(30, 180),
  });
  return fc.array(one, { maxLength: 8 }).map((drafts) =>
    drafts.map(({ truckId, lane: [a, b], reversed, start, span }, index) => ({
      id: `M${index + 1}`,
      truckId,
      from: reversed ? b : a,
      to: reversed ? a : b,
      start,
      end: start.add(span),
    })),
  );
}

/** Some missions were moved tonight: an original truck, and a window up to 60 min earlier. */
function reassignments(
  of: readonly Mission[],
  truckIds: readonly string[],
): fc.Arbitrary<Reassignment[]> {
  const origin = fc.record({
    truckId: fc.constantFrom(...truckIds),
    earlier: length(0, 60),
  });
  return fc.subarray([...of]).chain((moved) =>
    fc.tuple(...moved.map(() => origin)).map((origins) =>
      moved.map((m, i) => {
        const from = origins[i] ?? { truckId: m.truckId, earlier: Temporal.Duration.from({}) };
        return {
          missionId: m.id,
          originalTruckId: from.truckId,
          originalStart: m.start.subtract(from.earlier),
          originalEnd: m.end.subtract(from.earlier),
        };
      }),
    ),
  );
}

/** 1-5 trucks, 0-8 missions, 0-3 rain windows, `now` between 18:00 and 00:00. */
export const nightArbitrary: fc.Arbitrary<Night> = fc
  .integer({ min: 1, max: 5 })
  .chain((truckCount) => {
    const truckIds = Array.from({ length: truckCount }, (_, i) => `T${i + 1}`);
    return fc
      .record({
        now: instant(360),
        trucks: fc.tuple(...truckIds.map(truck)),
        missions: missions(truckIds),
        lanes,
        rain: fc.array(rainWindow, { maxLength: 3 }),
      })
      .chain((partial) =>
        reassignments(partial.missions, truckIds).map((moved): Night => ({
          now: partial.now,
          trucks: partial.trucks,
          missions: partial.missions,
          lanes: partial.lanes,
          rain: partial.rain,
          reassignments: moved,
        })),
      );
  });
