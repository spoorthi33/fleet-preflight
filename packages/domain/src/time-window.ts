/** A half-open span of time, [start, end). Windows that only touch do not overlap. */
export interface TimeWindow {
  readonly start: Temporal.Instant;
  readonly end: Temporal.Instant;
}

/** True when the two windows share any instant. */
export function overlaps(_a: TimeWindow, _b: TimeWindow): boolean {
  return false;
}

/**
 * Time from the end of the earlier window to the start of the later one, in minutes.
 * Zero when they touch, negative when they overlap.
 */
export function gapBetween(_a: TimeWindow, _b: TimeWindow): Temporal.Duration {
  return Temporal.Duration.from({ minutes: 0 });
}
