// Where each terminal is: the centre of its town, in WGS 84 degrees. The towns are real; the fleet,
// its missions and its weather are not (see docs/assumptions.md).
// Type-only imports, so scripts/fetch-road-shapes.ts can run this file directly under Node.

import type { Terminal } from "@fleet-preflight/domain";

export interface LngLat {
  readonly lng: number;
  readonly lat: number;
}

/** A new terminal fails to compile until it has a place. */
export const TERMINAL_LOCATIONS: Readonly<Record<Terminal, LngLat>> = {
  Cleveland: { lng: -81.6944, lat: 41.4993 },
  Erie: { lng: -80.0851, lat: 42.1292 },
  Youngstown: { lng: -80.6495, lat: 41.0998 },
  Canton: { lng: -81.3784, lat: 40.7989 },
  Pittsburgh: { lng: -79.9959, lat: 40.4406 },
};
