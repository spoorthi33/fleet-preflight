// The board's views. The timeline needs a wide screen; below 1024px the list stands in for it.

export type View = "timeline" | "list" | "network";

interface ViewOption {
  readonly view: View;
  readonly label: string;
}

const VIEWS: readonly ViewOption[] = [
  { view: "timeline", label: "Timeline" },
  { view: "list", label: "List" },
  { view: "network", label: "Network" },
];

/** Tailwind's `lg` (64rem, 1024px at the default font size), in the same unit so the two agree. */
export const WIDE_QUERY = "(min-width: 64rem)";

/** The views the switch offers: no timeline on a narrow screen. */
export function viewsFor(wide: boolean): readonly ViewOption[] {
  return wide ? VIEWS : VIEWS.filter((each) => each.view !== "timeline");
}

/** The view to show. The choice is kept, so widening the window brings the timeline back. */
export function effectiveView(chosen: View, wide: boolean): View {
  return !wide && chosen === "timeline" ? "list" : chosen;
}
