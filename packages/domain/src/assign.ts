import type { Mission, Night } from "./night";
import { missionOf, truckOf } from "./night";
import type { BlockingReason } from "./reason";
import { qualify } from "./suggestion";

export type Assignment =
  | { readonly ok: true; readonly night: Night }
  | {
      readonly ok: false;
      readonly reason: "mission-unknown" | "truck-unknown" | "same-truck";
    }
  | {
      readonly ok: false;
      readonly reason: "not-qualified";
      readonly blocking: readonly BlockingReason[];
    };

/**
 * A new night with the mission moved to the truck, shifted by the same delay a suggestion shows,
 * and recorded with the truck it left. Works for any qualifying truck. The input is not changed.
 */
export function assign(night: Night, missionId: string, truckId: string): Assignment {
  const mission = missionOf(night, missionId);
  if (mission === undefined) {
    return { ok: false, reason: "mission-unknown" };
  }
  const truck = truckOf(night, truckId);
  if (truck === undefined) {
    return { ok: false, reason: "truck-unknown" };
  }
  if (truck.id === mission.truckId) {
    return { ok: false, reason: "same-truck" };
  }
  const qualified = qualify(night, mission, truck);
  if (!qualified.ok) {
    return { ok: false, reason: "not-qualified", blocking: qualified.blocking };
  }
  const moved: Mission = {
    ...mission,
    truckId: truck.id,
    start: qualified.suggestion.start,
    end: qualified.suggestion.end,
  };
  return {
    ok: true,
    night: {
      ...night,
      missions: night.missions.map((each) => (each.id === missionId ? moved : each)),
      reassignments: [
        ...night.reassignments.filter((record) => record.missionId !== missionId),
        { missionId, previousTruckId: mission.truckId },
      ],
    },
  };
}
