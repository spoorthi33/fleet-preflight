import type { Corridor, Terminal } from "./night";
import type { TimeWindow } from "./time-window";

// Reasons are data: a code plus the facts behind it. The UI writes the words (ADR 0002).

export type BlockingReason =
  /** R1: rain overlaps the mission on its corridor and the truck is not rain-cleared. */
  | { readonly code: "rain-not-cleared"; readonly corridor: Corridor; readonly rain: TimeWindow }
  /** R2: the pass expires before the mission ends. */
  | {
      readonly code: "pass-expires-before-end";
      readonly passValidUntil: Temporal.Instant;
      readonly missionEnd: Temporal.Instant;
    }
  /** R3: another mission on the same truck is less than TURNAROUND away. Negative gap = overlap. */
  | {
      readonly code: "turnaround-too-short";
      readonly otherMissionId: string;
      readonly gap: Temporal.Duration;
    }
  /**
   * Suggestions and assign only: after the moved mission ends at `from`, the truck's next mission
   * starts at `to` sooner than TURNAROUND + REPOSITION. `gap` is the time between them.
   */
  | {
      readonly code: "next-mission-unreachable";
      readonly nextMissionId: string;
      readonly from: Terminal;
      readonly to: Terminal;
      readonly gap: Temporal.Duration;
    }
  /** The lane has no corridor in the night's data. */
  | { readonly code: "lane-unknown"; readonly from: Terminal; readonly to: Terminal }
  /** The mission's truck is not in the night's data. */
  | { readonly code: "truck-unknown"; readonly truckId: string };

export type RiskReason =
  /** R4a: rain on the corridor is less than RAIN_MARGIN away and the truck is not rain-cleared. */
  | {
      readonly code: "rain-near";
      readonly corridor: Corridor;
      readonly rain: TimeWindow;
      readonly gap: Temporal.Duration;
    }
  /** R4b: the pass expires less than PASS_MARGIN after the mission ends. */
  | {
      readonly code: "pass-expires-soon";
      readonly passValidUntil: Temporal.Instant;
      readonly margin: Temporal.Duration;
    };

/**
 * Suggestions and assign only: the mission started at or before `now` (running or finished), so it
 * can't be moved. The facts let the words say which.
 */
export interface MissionStarted {
  readonly code: "mission-started";
  readonly start: Temporal.Instant;
  readonly end: Temporal.Instant;
  readonly now: Temporal.Instant;
}
