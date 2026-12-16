import type { Night, Terminal } from "./night";
import type { RiskReason } from "./reason";

/** The facts that make a truck qualify for a mission. */
export interface Qualification {
  readonly location: Terminal;
  readonly freeAt: Temporal.Instant;
  readonly repositioned: boolean;
  readonly rainCleared: boolean;
  readonly passValidUntil: Temporal.Instant;
  readonly passMargin: Temporal.Duration;
}

export interface Suggestion {
  readonly truckId: string;
  readonly delay: Temporal.Duration;
  readonly start: Temporal.Instant;
  readonly end: Temporal.Instant;
  readonly risks: readonly RiskReason[];
  readonly qualifies: Qualification;
}

export type Suggestions =
  | { readonly ok: true; readonly suggestions: readonly Suggestion[] }
  | { readonly ok: false; readonly reason: "mission-unknown" };

/** Up to 3 other trucks that could take the mission, best first. */
export function suggestTrucks(_night: Night, _missionId: string): Suggestions {
  return { ok: true, suggestions: [] };
}
