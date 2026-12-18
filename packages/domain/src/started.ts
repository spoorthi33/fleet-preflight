import type { Mission, Night } from "./night";
import type { MissionStarted } from "./reason";

/**
 * Set when the mission has started: its start is at or before `now` (exactly at `now` counts). A
 * mission that is running or has finished can't be moved, so suggestions and assign stop here.
 */
export function missionStarted(night: Night, mission: Mission): MissionStarted | undefined {
  return Temporal.Instant.compare(mission.start, night.now) <= 0
    ? { code: "mission-started", start: mission.start, end: mission.end, now: night.now }
    : undefined;
}
