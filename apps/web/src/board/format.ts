// Times and durations as the board writes them. Every time is shown in UTC.

import type { TimeWindow } from "@fleet-preflight/domain";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function inUtc(instant: Temporal.Instant): Temporal.ZonedDateTime {
  return instant.toZonedDateTimeISO("UTC");
}

function twoDigits(value: number): string {
  return String(value).padStart(2, "0");
}

/** "21:30", in UTC. */
export function formatTime(instant: Temporal.Instant): string {
  const time = inUtc(instant);
  return `${twoDigits(time.hour)}:${twoDigits(time.minute)}`;
}

/** "21:00–03:00", in UTC. */
export function formatWindow(window: TimeWindow): string {
  return `${formatTime(window.start)}–${formatTime(window.end)}`;
}

/** "1 h 15 min", "45 min", "2 h", "0 min". The sign is ignored; the sentence says which way. */
export function formatDuration(duration: Temporal.Duration): string {
  const total = Math.round(Math.abs(duration.total("minutes")));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) {
    return `${minutes} min`;
  }
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

/** "Thu 17 Dec". */
function formatDay(instant: Temporal.Instant): string {
  const day = inUtc(instant);
  const weekday = WEEKDAYS[day.dayOfWeek - 1] ?? "";
  const month = MONTHS[day.month - 1] ?? "";
  return `${weekday} ${day.day} ${month}`;
}

/**
 * The night in the app bar: "Thu 17 Dec · 18:00–06:00 UTC · now 20:40", or without the hours,
 * "Thu 17 Dec · now 20:40", where there is less room.
 */
export function formatNightLine(
  span: TimeWindow,
  now: Temporal.Instant,
  { hours }: { readonly hours: boolean },
): string {
  const parts = [formatDay(span.start)];
  if (hours) {
    parts.push(`${formatWindow(span)} UTC`);
  }
  parts.push(`now ${formatTime(now)}`);
  return parts.join(" · ");
}

/** "Fri 14:00", in UTC: for times that may fall outside the night, such as a pass running out. */
export function formatDayTime(instant: Temporal.Instant): string {
  const weekday = WEEKDAYS[inUtc(instant).dayOfWeek - 1] ?? "";
  return `${weekday} ${formatTime(instant)}`;
}
