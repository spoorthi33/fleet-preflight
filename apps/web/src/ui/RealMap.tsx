// The network on a real base map: MapLibre with OpenFreeMap tiles. Loaded as its own chunk by
// NetworkMapPanel, which shows the simple drawn map if anything here fails. Visual only: the canvas
// has a summary for screen readers, and the corridors table holds the same facts as text.

import type { Night, Terminal } from "@fleet-preflight/domain";
import { TERMINAL_LOCATIONS } from "@fleet-preflight/sim";
import type { GeoJSONSource } from "maplibre-gl";
import { Map as MapLibreMap, Marker, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./real-map.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";

import { MAP_SIZE, networkLanes, terminalsOf, TERMINAL_POSITIONS } from "../board/network";
import { boundsOf, pointAlong } from "../map/geometry";
import { mapSignature, mapSummary, rainLabels } from "../map/labels";
import type { MapLoadEvent } from "../map/load-state";
import { isStyleLoadError } from "../map/load-state";
import { driftRadar, RADAR_SEED, radarPoints } from "../map/radar";
import { laneLine } from "../map/road-shapes";
import { hideTownLabels, MAP_STYLES } from "../map/style";
import { MAP_BOX } from "./map-box";
import { useTheme } from "./useTheme";

// By default MapLibre looks for its worker next to its own module, which Vite bundles away.
setWorkerUrl(workerUrl);

type GeoJSONData = Parameters<GeoJSONSource["setData"]>[0];

const ROUTES = "fp-routes";
const RADAR = "fp-radar";
const DRIFT_TICK_MS = 250;

interface RealMapProps {
  readonly night: Night;
  /** The style has loaded; until then a "Loading map…" cover hides the half-drawn map. */
  readonly ready: boolean;
  readonly onEvent: (event: MapLoadEvent) => void;
}

function cssColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function routesData(night: Night): GeoJSONData {
  return {
    type: "FeatureCollection",
    features: night.lanes.map((lane) => ({
      type: "Feature",
      properties: { corridor: lane.corridor },
      geometry: {
        type: "LineString",
        coordinates: laneLine(lane).map(({ lng, lat }) => [lng, lat]),
      },
    })),
  };
}

function radarOf(night: Night) {
  return radarPoints(
    night.rain,
    night.lanes.map((lane) => ({ corridor: lane.corridor, shape: laneLine(lane) })),
    RADAR_SEED,
  );
}

function radarData(points: ReturnType<typeof radarOf>): GeoJSONData {
  return {
    type: "FeatureCollection",
    features: points.map(({ lng, lat, weight }) => ({
      type: "Feature",
      properties: { weight },
      geometry: { type: "Point", coordinates: [lng, lat] },
    })),
  };
}

/** Our sources and layers, and the base map's labels for our towns hidden. Run on every style load. */
function addOverlay(map: MapLibreMap, night: Night): void {
  const surface = cssColor("--surface");
  const accent = cssColor("--accent");
  for (const change of hideTownLabels(map.getStyle().layers, terminalsOf(night))) {
    map.setFilter(change.id, change.filter);
  }
  map.addSource(RADAR, { type: "geojson", data: radarData(radarOf(night)) });
  map.addSource(ROUTES, { type: "geojson", data: routesData(night) });
  map.addLayer({
    id: RADAR,
    type: "heatmap",
    source: RADAR,
    paint: {
      "heatmap-weight": ["get", "weight"],
      "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 5, 0.35, 8, 0.6, 11, 1.1],
      "heatmap-radius": ["interpolate", ["exponential", 2], ["zoom"], 5, 10, 8, 48, 11, 320],
      "heatmap-opacity": 0.65,
      // Weather radar: green for light rain, then yellow, orange and red as it gets heavier.
      "heatmap-color": [
        "interpolate",
        ["linear"],
        ["heatmap-density"],
        0,
        "rgba(0, 0, 0, 0)",
        0.08,
        "rgba(56, 176, 84, 0.35)",
        0.3,
        "rgba(56, 176, 84, 0.75)",
        0.55,
        "rgb(240, 212, 58)",
        0.75,
        "rgb(240, 140, 40)",
        0.92,
        "rgb(214, 48, 58)",
      ],
    },
  });
  map.addLayer({
    id: `${ROUTES}-edge`,
    type: "line",
    source: ROUTES,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": surface,
      "line-width": ["interpolate", ["linear"], ["zoom"], 5, 5, 11, 9],
    },
  });
  map.addLayer({
    id: ROUTES,
    type: "line",
    source: ROUTES,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": accent,
      "line-width": ["interpolate", ["linear"], ["zoom"], 5, 2.5, 11, 5],
    },
  });
}

/** Maps already removed. An update still in flight when its map goes may fail, and that's fine. */
const removedMaps = new WeakSet<MapLibreMap>();

function removeMap(map: MapLibreMap): void {
  removedMaps.add(map);
  map.remove();
}

/**
 * Replace a GeoJSON source's data, if the style has the source. A failure while the map is still up
 * is a warning, not an error: the next update draws it again.
 */
function setSourceData(map: MapLibreMap, id: string, data: GeoJSONData): void {
  map
    .getSource<GeoJSONSource>(id)
    ?.setData(data)
    .catch((error: unknown) => {
      if (!removedMaps.has(map)) {
        console.warn(`Couldn't update the map's ${id} layer`, error);
      }
    });
}

/** Update our sources for a changed night (the rain switch), if the style has them. */
function updateOverlay(map: MapLibreMap, night: Night): void {
  setSourceData(map, ROUTES, routesData(night));
  setSourceData(map, RADAR, radarData(radarOf(night)));
}

/** Terminal dots with names, and a badge halfway along each route: letter and tonight's count. */
function addMarkers(map: MapLibreMap, night: Night): Marker[] {
  const terminals = terminalsOf(night).map((terminal: Terminal) => {
    const element = document.createElement("div");
    element.setAttribute("aria-hidden", "true");
    element.className =
      "pointer-events-none relative size-3.5 rounded-full border-2 border-fg bg-surface";
    const name = document.createElement("span");
    // Same side as on the drawn map: above in the north half, below in the south.
    const above = TERMINAL_POSITIONS[terminal].y <= MAP_SIZE.height / 2;
    name.className = `absolute [text-shadow:0_0_3px_var(--surface),0_0_3px_var(--surface),0_0_2px_var(--surface)] left-1/2 -translate-x-1/2 whitespace-nowrap text-sm font-semibold text-fg ${above ? "bottom-full mb-1" : "top-full mt-1"}`;
    name.textContent = terminal;
    element.append(name);
    return new Marker({ element }).setLngLat(TERMINAL_LOCATIONS[terminal]).addTo(map);
  });
  const badges = networkLanes(night).flatMap((each) => {
    const at = pointAlong(laneLine(each.lane), 0.5);
    if (at === undefined) {
      return [];
    }
    const element = document.createElement("div");
    element.setAttribute("aria-hidden", "true");
    element.className =
      "pointer-events-none rounded-full border border-border bg-surface px-2 py-0.5 text-[13px] leading-4 font-semibold text-fg tabular-nums shadow-sm";
    element.textContent = `${each.lane.corridor} · ${each.missions}`;
    return [new Marker({ element }).setLngLat(at).addTo(map)];
  });
  return [...terminals, ...badges];
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeMotion(onChange: () => void): () => void {
  const media = window.matchMedia(REDUCED_MOTION);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => true,
  );
}

export function RealMap({ night: given, ready, onEvent }: RealMapProps) {
  // The board makes a new night on every click; keep the last one that looks different on the map,
  // so markers and the radar are redrawn only when what they show changes. Set during render,
  // React's way to adjust state from props.
  const [night, setNight] = useState(given);
  if (mapSignature(given) !== mapSignature(night)) {
    setNight(given);
  }
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  /** True from creating the map or setting a style until that style has loaded. */
  const styleLoading = useRef(true);
  const theme = useTheme();
  const shownTheme = useRef(theme);
  const reducedMotion = useReducedMotion();
  // The newest night and handler, for MapLibre's listeners, which are added once.
  const report = useEffectEvent((event: MapLoadEvent) => onEvent(event));
  const nightNow = useEffectEvent(() => night);

  // Create the map once; remove it on unmount.
  useEffect(() => {
    const element = container.current;
    if (element === null) {
      return undefined;
    }
    const places = terminalsOf(nightNow()).map((terminal) => TERMINAL_LOCATIONS[terminal]);
    const fit = boundsOf(places, 0.15);
    const limit = boundsOf(places, 1.8);
    if (fit === undefined || limit === undefined) {
      report({ type: "create-threw" });
      return undefined;
    }
    let created: MapLibreMap;
    try {
      created = new MapLibreMap({
        container: element,
        style: MAP_STYLES[shownTheme.current],
        bounds: [fit.west, fit.south, fit.east, fit.north],
        fitBoundsOptions: { padding: 36 },
        maxBounds: [limit.west, limit.south, limit.east, limit.north],
        minZoom: 5,
        maxZoom: 11,
        renderWorldCopies: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        keyboard: false,
        cooperativeGestures: true,
        attributionControl: { compact: false },
      });
    } catch {
      report({ type: "create-threw" });
      return undefined;
    }
    // The style's 8 s starts now, not when the chunk began downloading.
    report({ type: "created" });
    try {
      created.touchZoomRotate.disableRotation();
      // Visual only: not a tab stop, and named by its summary instead of "Map".
      const canvas = created.getCanvas();
      canvas.setAttribute("tabindex", "-1");
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", mapSummary(nightNow()));
    } catch {
      // Free the WebGL context now: the fallback replaces this view, and no cleanup would run.
      removeMap(created);
      report({ type: "create-threw" });
      return undefined;
    }

    created.on("style.load", () => {
      styleLoading.current = false;
      // MapLibre calls this outside React, where the error boundary can't see a throw.
      try {
        addOverlay(created, nightNow());
      } catch {
        report({ type: "create-threw" });
        return;
      }
      report({ type: "loaded" });
    });
    created.on("error", (event) => {
      if (isStyleLoadError(event, MAP_STYLES[shownTheme.current], !styleLoading.current)) {
        report({ type: "style-error" });
      }
    });
    map.current = created;
    return () => {
      removeMap(created);
      map.current = null;
    };
  }, []);

  // Theme switch: a full style swap. The default diff would patch the style in place, drop our
  // sources and layers, and never fire style.load.
  useEffect(() => {
    const current = map.current;
    if (current === null || shownTheme.current === theme) {
      return;
    }
    shownTheme.current = theme;
    styleLoading.current = true;
    report({ type: "restyle" });
    current.setStyle(MAP_STYLES[theme], { diff: false });
  }, [theme]);

  // A changed night (the rain switch): new data, markers and summary on the same map.
  useEffect(() => {
    const current = map.current;
    if (current === null) {
      return undefined;
    }
    current.getCanvas().setAttribute("aria-label", mapSummary(night));
    if (!styleLoading.current) {
      updateOverlay(current, night);
    }
    const markers = addMarkers(current, night);
    return () => markers.forEach((marker) => marker.remove());
  }, [night]);

  // The radar's slow drift: off under reduced motion, paused while the tab is hidden, stopped on
  // unmount or when the rain goes. Each stop puts the radar back where it started.
  useEffect(() => {
    if (night.rain.length === 0 || reducedMotion) {
      return undefined;
    }
    const points = radarOf(night);
    let elapsed = 0;
    let timer: ReturnType<typeof setInterval> | undefined;
    const tick = () => {
      elapsed += DRIFT_TICK_MS;
      const current = map.current;
      if (current !== null && !styleLoading.current) {
        setSourceData(current, RADAR, radarData(driftRadar(points, elapsed)));
      }
    };
    // Back to where the forecast puts it, so a pause or reduced motion never leaves it swayed.
    const reset = () => {
      elapsed = 0;
      const current = map.current;
      if (current !== null && !styleLoading.current) {
        setSourceData(current, RADAR, radarData(points));
      }
    };
    const start = () => {
      if (timer === undefined && !document.hidden) {
        timer = setInterval(tick, DRIFT_TICK_MS);
      }
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
      reset();
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);
    start();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [night, reducedMotion]);

  const labels = rainLabels(night);
  return (
    <div className={MAP_BOX}>
      {/* MapLibre makes this element position: relative, so it fills the box by size, not by inset. */}
      <div ref={container} className="h-full w-full" />
      {labels.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-2 left-2 flex flex-col gap-1"
        >
          {labels.map((label) => (
            <span
              key={label}
              className="rounded border border-border bg-surface/90 px-2 py-0.5 text-xs font-semibold text-fg tabular-nums shadow-sm"
            >
              {label}
            </span>
          ))}
        </div>
      )}
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface text-sm text-muted">
          Loading map…
        </div>
      )}
    </div>
  );
}
