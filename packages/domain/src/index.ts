// Placeholder from P0-1 to prove the toolchain. Replaced by real rules in later tasks.

/** Total of a list of whole minutes. */
export function totalMinutes(minutes: readonly number[]): number {
  return minutes.reduce((total, value) => total + value, 0);
}

// Deliberate type error to prove CI fails; reverted in the next commit.
export const ciProof: number = "not a number";
