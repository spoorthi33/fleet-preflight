// Fetches each lane's driving shape once from the public OSRM demo server, simplifies it and writes
// apps/web/src/map/road-shapes.json. The app never calls a routing service; run this by hand when a
// lane or terminal changes, then update the date in apps/web/src/map/ROAD-SHAPES.md.
//
//   node scripts/fetch-road-shapes.ts
//
// Polite to the demo server: one request at a time, at least a second apart, with a User-Agent that
// says what this is.

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { demoNight } from "../packages/sim/src/demo-night.ts";
import { TERMINAL_LOCATIONS } from "../packages/sim/src/places.ts";
import type { Position, RouteStep } from "./road-shapes.ts";
import { roundLine, simplify, usesRoad } from "./road-shapes.ts";

const SERVER = "https://router.project-osrm.org/route/v1/driving";
const USER_AGENT = "fleet-preflight-road-shapes/1.0 (one-off data script, run by hand)";
/** Degrees of latitude, about 55 m: under 2 px at zoom 11, the map's closest zoom. */
const TOLERANCE = 0.0005;
const DIGITS = 5;
const GAP_MS = 1100;
const BUDGET_BYTES = 40 * 1024;

/** The interstate each lane must use, by corridor, where the lane is known for one. */
const REQUIRED_ROAD: Readonly<Partial<Record<string, string>>> = {
  A: "I-90",
  C: "I-79",
  E: "I-77",
};

interface OsrmRoute {
  readonly distance: number;
  readonly geometry: { readonly coordinates: Position[] };
  readonly legs: readonly { readonly summary: string; readonly steps: readonly RouteStep[] }[];
}

interface OsrmResponse {
  readonly code: string;
  readonly routes?: readonly OsrmRoute[];
}

function isOsrmResponse(body: unknown): body is OsrmResponse {
  return (
    typeof body === "object" &&
    body !== null &&
    "code" in body &&
    typeof body.code === "string" &&
    (!("routes" in body) || Array.isArray(body.routes))
  );
}

const out = join(dirname(fileURLToPath(import.meta.url)), "../apps/web/src/map/road-shapes.json");

async function route(from: Position, to: Position): Promise<OsrmRoute> {
  const url = `${SERVER}/${from.join(",")};${to.join(",")}?overview=full&geometries=geojson&steps=true`;
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) {
    throw new Error(`OSRM answered ${response.status} for ${url}`);
  }
  const body: unknown = await response.json();
  if (!isOsrmResponse(body)) {
    throw new Error(`OSRM sent something that isn't a route response for ${url}`);
  }
  const first = body.routes?.[0];
  if (body.code !== "Ok" || first === undefined) {
    throw new Error(`OSRM found no route (${body.code}) for ${url}`);
  }
  return first;
}

const lines: string[] = [];
let failed = false;
for (const [index, lane] of demoNight({ rainOnCorridorA: false }).lanes.entries()) {
  // One request at a time, on purpose: the demo server asks for at most one a second.
  if (index > 0) {
    // oxlint-disable-next-line no-await-in-loop
    await new Promise((resolve) => setTimeout(resolve, GAP_MS));
  }
  const from = TERMINAL_LOCATIONS[lane.from];
  const to = TERMINAL_LOCATIONS[lane.to];
  // oxlint-disable-next-line no-await-in-loop
  const found = await route([from.lng, from.lat], [to.lng, to.lat]);
  const shape = roundLine(simplify(found.geometry.coordinates, TOLERANCE), DIGITS);
  const steps = found.legs.flatMap((leg) => leg.steps);
  const summary = found.legs.map((leg) => leg.summary).join(" / ");
  const required = REQUIRED_ROAD[lane.corridor];
  const ok = required === undefined || usesRoad(steps, required);
  failed ||= !ok;
  console.log(
    `${lane.corridor} ${lane.from}–${lane.to}: ${summary} · ${(found.distance / 1000).toFixed(0)} km · ` +
      `${found.geometry.coordinates.length} → ${shape.length} points` +
      (required === undefined ? "" : ok ? ` · uses ${required}` : ` · MISSING ${required}`),
  );
  lines.push(`  ${JSON.stringify(`${lane.from}|${lane.to}`)}: ${JSON.stringify(shape)}`);
}

const json = `{\n${lines.join(",\n")}\n}\n`;
const bytes = Buffer.byteLength(json);
console.log(`Total: ${bytes} bytes (budget ${BUDGET_BYTES})`);
if (failed || bytes > BUDGET_BYTES) {
  console.error("Not written: a lane misses its interstate or the file is over budget.");
  process.exit(1);
}
writeFileSync(out, json);
console.log(`Wrote ${out}`);
