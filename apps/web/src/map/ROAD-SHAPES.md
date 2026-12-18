# Road shapes

`road-shapes.json` holds one driving shape per lane, from its first terminal to its second, as
`[longitude, latitude]` pairs.

- Derived from OpenStreetMap data © OpenStreetMap contributors, available under the Open Database
  License (ODbL): <https://www.openstreetmap.org/copyright>. Routed by the public OSRM demo server.
- Fetched on 2026-12-18. Simplified to within about 55 m (0.0005° of latitude, under 2 px at the
  map's closest zoom) and rounded to 5 decimals.
- Regenerate with `node scripts/fetch-road-shapes.ts`, then update the date above. The script checks
  that A uses I-90, C uses I-79 and E uses I-77, and that the file stays under 40 KB.

The app reads this file only; it never calls a routing service.
