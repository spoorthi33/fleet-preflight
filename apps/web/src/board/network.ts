// The fleet's network as the board shows it: terminals, lanes and corridors from the night.

import type { Night, Terminal } from "@fleet-preflight/domain";

/** Every terminal the night names, in its lanes, trucks or missions, each once. */
export function terminalsOf(night: Night): readonly Terminal[] {
  const named = new Set<Terminal>();
  for (const lane of night.lanes) {
    named.add(lane.from).add(lane.to);
  }
  for (const truck of night.trucks) {
    named.add(truck.startTerminal);
  }
  for (const mission of night.missions) {
    named.add(mission.from).add(mission.to);
  }
  return [...named];
}
