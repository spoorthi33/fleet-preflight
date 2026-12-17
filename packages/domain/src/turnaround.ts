import { TURNAROUND } from "./margins";
import type { Night } from "./night";
import { missionsOn } from "./night";
import type { BlockingReason } from "./reason";
import type { TimeWindow } from "./time-window";
import { gapBetween, isShorterThan } from "./time-window";

/**
 * R3: one reason per other mission on the truck less than TURNAROUND away from the window.
 * Overlapping missions count (negative gap). Where the truck is does not matter.
 */
export function turnaroundBlocking(
  night: Night,
  truckId: string,
  missionId: string,
  window: TimeWindow,
): BlockingReason[] {
  return missionsOn(night, truckId).flatMap((other): BlockingReason[] => {
    if (other.id === missionId) {
      return [];
    }
    const gap = gapBetween(other, window);
    return isShorterThan(gap, TURNAROUND)
      ? [{ code: "turnaround-too-short", otherMissionId: other.id, gap }]
      : [];
  });
}
