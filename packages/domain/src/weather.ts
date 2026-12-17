import { RAIN_MARGIN } from "./margins";
import type { Corridor, Night, RainWindow, Truck } from "./night";
import type { BlockingReason, RiskReason } from "./reason";
import type { TimeWindow } from "./time-window";
import { gapBetween, isShorterThan, overlaps } from "./time-window";

function rainOn(night: Night, corridor: Corridor): readonly RainWindow[] {
  return night.rain.filter((rain) => rain.corridor === corridor);
}

/** R1: one reason per rain window on the corridor that overlaps, unless the truck is rain-cleared. */
export function rainBlocking(
  night: Night,
  corridor: Corridor,
  truck: Truck,
  window: TimeWindow,
): BlockingReason[] {
  if (truck.rainCleared) {
    return [];
  }
  return rainOn(night, corridor)
    .filter((rain) => overlaps(rain, window))
    .map((rain) => ({
      code: "rain-not-cleared",
      corridor,
      rain: { start: rain.start, end: rain.end },
    }));
}

/** R4a: one reason per rain window on the corridor less than RAIN_MARGIN away, without overlap. */
export function rainRisks(
  night: Night,
  corridor: Corridor,
  truck: Truck,
  window: TimeWindow,
): RiskReason[] {
  if (truck.rainCleared) {
    return [];
  }
  return rainOn(night, corridor).flatMap((rain): RiskReason[] => {
    const gap = gapBetween(rain, window);
    return gap.sign >= 0 && isShorterThan(gap, RAIN_MARGIN)
      ? [{ code: "rain-near", corridor, rain: { start: rain.start, end: rain.end }, gap }]
      : [];
  });
}
