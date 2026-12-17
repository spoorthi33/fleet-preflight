// Planning margins. All four are estimates; see docs/assumptions.md.

/** Least time between two missions on the same truck (R3). */
export const TURNAROUND = Temporal.Duration.from({ minutes: 30 });

/** Flat time to move an empty truck between any two terminals. */
export const REPOSITION = Temporal.Duration.from({ minutes: 45 });

/** Rain this close to a mission puts it at risk (R4a). */
export const RAIN_MARGIN = Temporal.Duration.from({ minutes: 30 });

/** A pass expiring this soon after a mission ends puts it at risk (R4b). */
export const PASS_MARGIN = Temporal.Duration.from({ minutes: 60 });
