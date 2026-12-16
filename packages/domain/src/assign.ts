import type { Night } from "./night";
import type { BlockingReason } from "./reason";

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

/** A new night with the mission moved to the truck, shifted by its delay, and recorded. */
export function assign(_night: Night, _missionId: string, _truckId: string): Assignment {
  return { ok: false, reason: "mission-unknown" };
}
