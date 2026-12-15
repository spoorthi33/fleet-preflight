// Placeholder from P0-1 to prove the toolchain. Replaced by the seeded simulator in later tasks.

/** Truck ids "T-001" .. "T-<count>", zero-padded to three digits. */
export function truckIds(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `T-${String(index + 1).padStart(3, "0")}`);
}
