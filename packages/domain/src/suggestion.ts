import type { Mission, Night, Terminal, Truck } from "./night";
import { missionOf } from "./night";
import { passMargin } from "./pass";
import { nextMissionBlocking, placeOnTruck } from "./placement";
import type { BlockingReason, MissionStarted, RiskReason } from "./reason";
import { missionStarted } from "./started";
import { checkPlacement } from "./verdict";

/** The facts that make a truck qualify for a mission. */
export interface Qualification {
  readonly location: Terminal;
  readonly freeAt: Temporal.Instant;
  readonly repositioned: boolean;
  readonly rainCleared: boolean;
  readonly passValidUntil: Temporal.Instant;
  readonly passMargin: Temporal.Duration;
}

export interface Suggestion {
  readonly truckId: string;
  readonly delay: Temporal.Duration;
  readonly start: Temporal.Instant;
  readonly end: Temporal.Instant;
  readonly risks: readonly RiskReason[];
  readonly qualifies: Qualification;
}

export type Suggestions =
  | { readonly ok: true; readonly suggestions: readonly Suggestion[] }
  | { readonly ok: false; readonly reason: "mission-unknown" }
  | { readonly ok: false; readonly reason: "mission-started"; readonly started: MissionStarted };

const MOST_SUGGESTIONS = 3;

/**
 * Places the mission on the truck and checks R1-R3 there, plus that the truck can still reach its
 * next mission. At-risk reasons are kept.
 */
export function qualify(
  night: Night,
  mission: Mission,
  truck: Truck,
):
  | { readonly ok: true; readonly suggestion: Suggestion }
  | { readonly ok: false; readonly blocking: readonly BlockingReason[] } {
  const placement = placeOnTruck(night, mission, truck);
  const checked = checkPlacement(night, mission, truck.id, placement.window);
  const blocking = [
    ...checked.blocking,
    ...nextMissionBlocking(night, mission, truck.id, placement.window),
  ];
  const risks = checked.risks;
  if (blocking.length > 0) {
    return { ok: false, blocking };
  }
  return {
    ok: true,
    suggestion: {
      truckId: truck.id,
      delay: placement.delay,
      start: placement.window.start,
      end: placement.window.end,
      risks,
      qualifies: {
        location: placement.location,
        freeAt: placement.freeAt,
        repositioned: placement.repositioned,
        rainCleared: truck.rainCleared,
        passValidUntil: truck.passValidUntil,
        passMargin: passMargin(truck, placement.window),
      },
    },
  };
}

/** Shortest delay first, then longest pass margin, then truck id. */
function byRank(a: Suggestion, b: Suggestion): number {
  return (
    Temporal.Duration.compare(a.delay, b.delay) ||
    Temporal.Duration.compare(b.qualifies.passMargin, a.qualifies.passMargin) ||
    (a.truckId < b.truckId ? -1 : a.truckId > b.truckId ? 1 : 0)
  );
}

/** Up to 3 other trucks that could take the mission, best first. None once it has started. */
export function suggestTrucks(night: Night, missionId: string): Suggestions {
  const mission = missionOf(night, missionId);
  if (mission === undefined) {
    return { ok: false, reason: "mission-unknown" };
  }
  const started = missionStarted(night, mission);
  if (started !== undefined) {
    return { ok: false, reason: "mission-started", started };
  }
  const suggestions = night.trucks
    .filter((truck) => truck.id !== mission.truckId)
    .flatMap((truck) => {
      const result = qualify(night, mission, truck);
      return result.ok ? [result.suggestion] : [];
    })
    .toSorted(byRank)
    .slice(0, MOST_SUGGESTIONS);
  return { ok: true, suggestions };
}
