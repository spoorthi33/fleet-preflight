/** A half-open span of time, [start, end). Windows that only touch do not overlap. */
export interface TimeWindow {
  readonly start: Temporal.Instant;
  readonly end: Temporal.Instant;
}

/** True when the two windows share any instant. */
export function overlaps(a: TimeWindow, b: TimeWindow): boolean {
  return (
    Temporal.Instant.compare(a.start, b.end) < 0 && Temporal.Instant.compare(b.start, a.end) < 0
  );
}

/**
 * Time from the end of the earlier window to the start of the later one, in minutes.
 * Zero when they touch, negative when they overlap.
 */
export function gapBetween(a: TimeWindow, b: TimeWindow): Temporal.Duration {
  return minutesBetween(earliest(a.end, b.end), latest(a.start, b.start));
}

/** `to - from` in minutes; negative when `to` is earlier. */
export function minutesBetween(from: Temporal.Instant, to: Temporal.Instant): Temporal.Duration {
  return from.until(to, { largestUnit: "minutes" });
}

export function latest(a: Temporal.Instant, b: Temporal.Instant): Temporal.Instant {
  return Temporal.Instant.compare(a, b) >= 0 ? a : b;
}

function earliest(a: Temporal.Instant, b: Temporal.Instant): Temporal.Instant {
  return Temporal.Instant.compare(a, b) <= 0 ? a : b;
}

export function isShorterThan(duration: Temporal.Duration, limit: Temporal.Duration): boolean {
  return Temporal.Duration.compare(duration, limit) < 0;
}
