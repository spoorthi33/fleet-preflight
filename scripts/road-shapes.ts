// Pure helpers for scripts/fetch-road-shapes.ts: simplify a driving route and check its roads.
// No I/O here, so the tests run without the network.

/** [longitude, latitude] in degrees, as GeoJSON orders them. */
export type Position = readonly [number, number];

/**
 * Douglas–Peucker. `tolerance` is in degrees of latitude: longitudes are scaled by the cosine of the
 * line's mean latitude first, so the limit is about the same distance on the ground in every
 * direction. Keeps the first and last points, and returns a subsequence of the input.
 */
export function simplify(line: readonly Position[], tolerance: number): Position[] {
  if (line.length <= 2) {
    return [...line];
  }
  const meanLat = line.reduce((sum, [, lat]) => sum + lat, 0) / line.length;
  const scale = Math.cos((meanLat * Math.PI) / 180);
  const keep = Array.from({ length: line.length }, () => false);
  keep[0] = true;
  keep[line.length - 1] = true;
  const stack: [number, number][] = [[0, line.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop() ?? [0, 0];
    let farthest = -1;
    let farthestDistance = tolerance;
    for (let index = first + 1; index < last; index += 1) {
      const distance = distanceToSegment(line, index, first, last, scale);
      if (distance > farthestDistance) {
        farthest = index;
        farthestDistance = distance;
      }
    }
    if (farthest !== -1) {
      keep[farthest] = true;
      stack.push([first, farthest], [farthest, last]);
    }
  }
  return line.filter((_, index) => keep[index]);
}

/** Distance from point `index` to the segment `first`–`last`, in scaled degrees. */
export function distanceToSegment(
  line: readonly Position[],
  index: number,
  first: number,
  last: number,
  scale: number,
): number {
  const [px, py] = at(line, index, scale);
  const [ax, ay] = at(line, first, scale);
  const [bx, by] = at(line, last, scale);
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function at(line: readonly Position[], index: number, scale: number): [number, number] {
  const [lng, lat] = line[index] ?? [0, 0];
  return [lng * scale, lat];
}

/** Rounds to `digits` decimals (5 is about 1 m) and drops points that became duplicates. */
export function roundLine(line: readonly Position[], digits: number): Position[] {
  const factor = 10 ** digits;
  const rounded = line.map(([lng, lat]): Position => [
    Math.round(lng * factor) / factor,
    Math.round(lat * factor) / factor,
  ]);
  return rounded.filter(
    (point, index) =>
      index === 0 || point[0] !== rounded[index - 1]?.[0] || point[1] !== rounded[index - 1]?.[1],
  );
}

/** "I 90", "I-90" and "i90" all become "I90". */
function normalRef(ref: string): string {
  return ref.replaceAll(/[\s-]/g, "").toUpperCase();
}

/** One step of an OSRM route, only the fields we read. */
export interface RouteStep {
  readonly name: string;
  readonly ref?: string;
}

/**
 * Whether any step runs on `road` (e.g. "I-90"), by its ref or its name. OSM refs can list several
 * roads at once, separated by ";", as in "I 90;US 20".
 */
export function usesRoad(steps: readonly RouteStep[], road: string): boolean {
  const wanted = normalRef(road);
  return steps.some((step) =>
    [...(step.ref ?? "").split(";"), step.name].some((each) => normalRef(each) === wanted),
  );
}
