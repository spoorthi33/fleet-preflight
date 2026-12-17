import type { Mission, Night } from "./night";
import { corridorOf, isAsPlanned, missionOf, truckOf } from "./night";
import { passBlocking, passRisks } from "./pass";
import type { BlockingReason, RiskReason } from "./reason";
import type { TimeWindow } from "./time-window";
import { turnaroundBlocking } from "./turnaround";
import { rainBlocking, rainRisks } from "./weather";

export type Status = "blocked" | "at-risk" | "reassigned" | "ready";

export interface Verdict {
  readonly missionId: string;
  readonly status: Status;
  readonly blocking: readonly BlockingReason[];
  readonly risks: readonly RiskReason[];
}

export type MissionVerdict =
  | { readonly ok: true; readonly verdict: Verdict }
  | { readonly ok: false; readonly reason: "mission-unknown" };

/**
 * Every rule for the mission run by the truck over the window. Risks are checked only when
 * nothing blocks. Status, suggestions and assign all check through here.
 */
export function checkPlacement(
  night: Night,
  mission: Mission,
  truckId: string,
  window: TimeWindow,
): { readonly blocking: BlockingReason[]; readonly risks: RiskReason[] } {
  const corridor = corridorOf(night, mission.from, mission.to);
  const truck = truckOf(night, truckId);
  const blocking: BlockingReason[] = [];
  if (corridor === undefined) {
    blocking.push({ code: "lane-unknown", from: mission.from, to: mission.to });
  }
  if (truck === undefined) {
    blocking.push({ code: "truck-unknown", truckId });
  } else {
    if (corridor !== undefined) {
      blocking.push(...rainBlocking(night, corridor, truck, window));
    }
    blocking.push(...passBlocking(truck, window));
  }
  blocking.push(...turnaroundBlocking(night, truckId, mission.id, window));

  if (blocking.length > 0 || truck === undefined || corridor === undefined) {
    return { blocking, risks: [] };
  }
  return {
    blocking,
    risks: [...rainRisks(night, corridor, truck, window), ...passRisks(truck, window)],
  };
}

function verdictFor(night: Night, mission: Mission): Verdict {
  const { blocking, risks } = checkPlacement(night, mission, mission.truckId, mission);
  const reassigned = night.reassignments.some(
    (record) => record.missionId === mission.id && !isAsPlanned(mission, record),
  );
  const status: Status =
    blocking.length > 0
      ? "blocked"
      : risks.length > 0
        ? "at-risk"
        : reassigned
          ? "reassigned"
          : "ready";
  return { missionId: mission.id, status, blocking, risks };
}

/** The verdict for one mission. */
export function evaluateMission(night: Night, missionId: string): MissionVerdict {
  const mission = missionOf(night, missionId);
  return mission === undefined
    ? { ok: false, reason: "mission-unknown" }
    : { ok: true, verdict: verdictFor(night, mission) };
}

/** One verdict per mission, in the night's order. */
export function evaluateNight(night: Night): readonly Verdict[] {
  return night.missions.map((mission) => verdictFor(night, mission));
}
