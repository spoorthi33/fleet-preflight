# 0003: A real base map with MapLibre and OpenFreeMap, the drawn map as a fallback

- **Status:** Accepted
- **Date:** 2026-12-18

## Context

The Network view drew five invented towns as a schematic in SVG. P0-10 moves the terminals to real
towns around Lake Erie (Cleveland, Erie, Youngstown, Canton, Pittsburgh). A visitor can now check the
picture against a map they know: routes along I-90, I-79 and I-77, rain over the lake shore. A
schematic can't show that.

Limits we set ourselves:

- No API key and no account: the site is public and the key would be too.
- No cookies; the privacy line in the README says so.
- The main bundle may grow by a few KB only. Most visitors open the Timeline or List view, never the
  Network view.
- No request to a routing service while the app runs.
- If the map can't load, the Network view must still show the network.

## Options considered

1. **Keep the SVG schematic.** Free, small and offline. But it can't show real roads or where the
   rain is, and it reads as a diagram, not a map.
2. **Leaflet with raster tiles (for example the OpenStreetMap tile servers).** Small library. The
   OSM tile servers' policy rules out heavy use by apps; raster tiles look blurry on high-density
   screens; light and dark need two tile sets from a host that offers both.
3. **MapLibre GL with OpenFreeMap vector tiles.** Free, no key, no cookies, light (positron) and dark
   styles, sharp at every zoom, a heatmap layer for the radar. Costs: a large library and WebGL2.
4. **A commercial tile API (for example MapTiler or Stadia).** Good styles and an SLA, but a key in a
   public bundle, a free tier with limits, and an account to keep.

## Decision

Option 3. MapLibre GL 6.22 with OpenFreeMap's positron and dark styles, switching live with the
theme. Each route's road shape is fetched once from the public OSRM demo server by
`scripts/fetch-road-shapes.ts`, simplified and committed (`apps/web/src/map/road-shapes.json`, 14 KB),
so the app never calls a routing service. The drawn SVG map stays as the fallback.

## Consequences

- **Bundle:** MapLibre, its CSS, its worker and the road shapes load as their own chunk the first time
  the Network view opens: about 311 kB gzip of JS, 10 kB of CSS and a 151 kB worker. The main bundle
  grew by 2.97 kB raw (2.35 kB gzip) of JS and 2.37 kB of CSS (P0-10 devlog).
- **WebGL2:** MapLibre 6 needs it. Without it, the drawn map shows.
- **A third party in the page:** the style, fonts and tiles come from tiles.openfreemap.org. It sets
  no cookies. Visitors' IP addresses reach it, as with any tile host.
- **Attribution** (OpenFreeMap, OpenMapTiles, OpenStreetMap) must stay visible. The road shapes are
  derived from OpenStreetMap data under the ODbL; `ROAD-SHAPES.md` says so.
- **Failure is visible, never blank.** The drawn map, with the line "Map service unavailable, showing
  the simple map.", appears when WebGL2 is missing, creating the map throws, the style fails to load,
  or the style hasn't loaded within 8 s, on first load or after a theme switch. A tile or source
  error alone doesn't trigger it.
- **If OpenFreeMap went away**, the fallback takes over by itself, so nothing breaks. To get the real
  map back, point the two style URLs in `RealMap.tsx` at another host: OpenFreeMap's styles are open,
  so they can be self-hosted from a Protomaps PMTiles extract of the region (a static file on the same
  host as the site), or a keyed provider can serve them. The road shapes, terminal coordinates and
  radar are ours and don't change.
- **Revisit** if the map chunk's size starts to matter (for example the Network view becomes the
  default), if OpenFreeMap changes its terms, or if we need labels or features MapLibre can't style.
