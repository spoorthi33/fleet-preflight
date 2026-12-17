// Where a time falls on the timeline, as a percentage of the track's width.

import type { TimeWindow } from "@fleet-preflight/domain";

function minutesFrom(start: Temporal.Instant, to: Temporal.Instant): number {
  return start.until(to, { largestUnit: "minutes" }).total("minutes");
}

/** 0 at the span's start, 100 at its end; times outside the span are clamped to the edges. */
export function xPercent(time: Temporal.Instant, span: TimeWindow): number {
  const percent = (minutesFrom(span.start, time) / minutesFrom(span.start, span.end)) * 100;
  return Math.min(100, Math.max(0, percent));
}

/** Left edge and width of a window on the track, both in percent, clamped to the span. */
export function placeOnTrack(
  window: TimeWindow,
  span: TimeWindow,
): { readonly left: number; readonly width: number } {
  const left = xPercent(window.start, span);
  return { left, width: xPercent(window.end, span) - left };
}

/** Every whole hour from the span's start to its end, both included when on the hour. */
export function wholeHours(span: TimeWindow): readonly Temporal.Instant[] {
  const first = span.start.round({ smallestUnit: "hour", roundingMode: "ceil" });
  const hours: Temporal.Instant[] = [];
  for (
    let hour = first;
    Temporal.Instant.compare(hour, span.end) <= 0;
    hour = hour.add({ hours: 1 })
  ) {
    hours.push(hour);
  }
  return hours;
}

/**
 * The night, widened to whole hours when a mission runs outside it (Assign can move one past the
 * end), so every bar is drawn in full.
 */
export function timelineSpan(night: TimeWindow, missions: readonly TimeWindow[]): TimeWindow {
  let start = night.start;
  let end = night.end;
  for (const mission of missions) {
    if (Temporal.Instant.compare(mission.start, start) < 0) {
      start = mission.start;
    }
    if (Temporal.Instant.compare(mission.end, end) > 0) {
      end = mission.end;
    }
  }
  return {
    start: start.round({ smallestUnit: "hour", roundingMode: "floor" }),
    end: end.round({ smallestUnit: "hour", roundingMode: "ceil" }),
  };
}
