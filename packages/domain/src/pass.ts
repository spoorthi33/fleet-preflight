import { PASS_MARGIN } from "./margins";
import type { Truck } from "./night";
import type { BlockingReason, RiskReason } from "./reason";
import type { TimeWindow } from "./time-window";
import { isShorterThan, minutesBetween } from "./time-window";

/** Time from the end of the window to the pass running out; negative if it runs out first. */
export function passMargin(truck: Truck, window: TimeWindow): Temporal.Duration {
  return minutesBetween(window.end, truck.passValidUntil);
}

/** R2: the pass runs out before the end. Running out exactly at the end is valid. */
export function passBlocking(truck: Truck, window: TimeWindow): BlockingReason[] {
  return passMargin(truck, window).sign < 0
    ? [
        {
          code: "pass-expires-before-end",
          passValidUntil: truck.passValidUntil,
          missionEnd: window.end,
        },
      ]
    : [];
}

/** R4b: the pass runs out less than PASS_MARGIN after the end. */
export function passRisks(truck: Truck, window: TimeWindow): RiskReason[] {
  const margin = passMargin(truck, window);
  return margin.sign >= 0 && isShorterThan(margin, PASS_MARGIN)
    ? [{ code: "pass-expires-soon", passValidUntil: truck.passValidUntil, margin }]
    : [];
}
