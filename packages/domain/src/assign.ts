import type { Mission, Night, Reassignment } from "./night";
import { isAsPlanned, missionOf, truckOf } from "./night";
import type { BlockingReason, MissionStarted } from "./reason";
import { missionStarted } from "./started";
import { qualify } from "./suggestion";

export type Assignment =
  | { readonly ok: true; readonly night: Night }
  | {
      readonly ok: false;
      readonly reason: "mission-unknown" | "truck-unknown" | "same-truck";
    }
  | { readonly ok: false; readonly reason: "mission-started"; readonly started: MissionStarted }
  | {
      readonly ok: false;
      readonly reason: "not-qualified";
      readonly blocking: readonly BlockingReason[];
    };

/**
 * A new night with the mission moved to the truck, shifted by the same delay a suggestion shows.
 * The first move records the mission's original truck and window; later moves keep that record,
 * and moving it back to the original truck and window removes it. Works for any qualifying truck.
 * A mission that has started (start at or before `now`) is refused before the truck is looked at.
 * The input is not changed.
 */
export function assign(night: Night, missionId: string, truckId: string): Assignment {
  const mission = missionOf(night, missionId);
  if (mission === undefined) {
    return { ok: false, reason: "mission-unknown" };
  }
  const started = missionStarted(night, mission);
  if (started !== undefined) {
    return { ok: false, reason: "mission-started", started };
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
  const existing = night.reassignments.find((each) => each.missionId === missionId);
  const record: Reassignment = existing ?? {
    missionId,
    originalTruckId: mission.truckId,
    originalStart: mission.start,
    originalEnd: mission.end,
  };
  const reassignments = isAsPlanned(moved, record)
    ? night.reassignments.filter((each) => each.missionId !== missionId)
    : existing === undefined
      ? [...night.reassignments, record]
      : night.reassignments;
  return {
    ok: true,
    night: {
      ...night,
      missions: night.missions.map((each) => (each.id === missionId ? moved : each)),
      reassignments,
    },
  };
}
