import type { Night } from "./night";
import type { BlockingReason, RiskReason } from "./reason";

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

/** The verdict for one mission. */
export function evaluateMission(_night: Night, _missionId: string): MissionVerdict {
  return { ok: false, reason: "mission-unknown" };
}

/** One verdict per mission, in the night's order. */
export function evaluateNight(_night: Night): readonly Verdict[] {
  return [];
}
