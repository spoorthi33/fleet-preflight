import type { Night } from "@fleet-preflight/domain";
import type { ReactNode } from "react";
import { Component, lazy, Suspense, useEffect, useReducer } from "react";

import { INITIAL_MAP_LOAD, nextMapLoad, timeoutFor } from "../map/load-state";
import { MAP_BOX } from "./map-box";
import { NetworkMap } from "./NetworkMap";

// MapLibre, its CSS, its worker and the road shapes load only when the Network view first opens.
const RealMap = lazy(() => import("./RealMap").then((module) => ({ default: module.RealMap })));

interface NetworkMapPanelProps {
  readonly night: Night;
}

/** MapLibre 6 draws with WebGL2 only. */
function hasWebGL2(): boolean {
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    // Give the test context back at once; browsers allow only a few at a time.
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
}

interface BoundaryProps {
  readonly onError: () => void;
  readonly children: ReactNode;
}

/** Anything the real map throws while loading or rendering, including its chunk failing to load. */
class MapErrorBoundary extends Component<BoundaryProps, { readonly failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(): void {
    this.props.onError();
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

function Placeholder() {
  return (
    <div className={`${MAP_BOX} flex items-center justify-center text-sm text-muted`}>
      Loading map…
    </div>
  );
}

/**
 * The network on a real base map, or, if the map can't load (no WebGL2, MapLibre throws, the chunk
 * takes over 20 s, the style request fails or the style takes over 8 s), the simple drawn map with
 * one quiet line saying so. Never blank.
 */
export function NetworkMapPanel({ night }: NetworkMapPanelProps) {
  const [{ load, attempt }, dispatch] = useReducer(nextMapLoad, undefined, () =>
    hasWebGL2() ? INITIAL_MAP_LOAD : nextMapLoad(INITIAL_MAP_LOAD, { type: "no-webgl" }),
  );

  // Each wait has its own limit: CHUNK_TIMEOUT_MS for the download, then MAP_LOAD_TIMEOUT_MS for
  // each style, counted from when the map is created or the theme switches.
  useEffect(() => {
    const limit = timeoutFor(load);
    if (limit === undefined) {
      return undefined;
    }
    const timer = setTimeout(() => dispatch({ type: "timeout", attempt }), limit);
    return () => clearTimeout(timer);
  }, [load, attempt]);

  if (load === "fallback") {
    return (
      <div className={`${MAP_BOX} flex flex-col items-center justify-center gap-2 p-3`}>
        <NetworkMap night={night} />
        <p className="text-xs text-muted">Map service unavailable, showing the simple map.</p>
      </div>
    );
  }
  return (
    <MapErrorBoundary onError={() => dispatch({ type: "create-threw" })}>
      <Suspense fallback={<Placeholder />}>
        <RealMap night={night} ready={load === "ready"} onEvent={dispatch} />
      </Suspense>
    </MapErrorBoundary>
  );
}
