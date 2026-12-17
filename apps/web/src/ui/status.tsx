import type { Status } from "@fleet-preflight/domain";

import { statusLabel } from "../board/describe";

/** Full class names per status, so Tailwind finds them. */
export const STATUS_CLASSES: Readonly<
  Record<Status, { readonly fill: string; readonly line: string; readonly text: string }>
> = {
  ready: { fill: "bg-ready-fill", line: "border-ready-line", text: "text-ready-text" },
  "at-risk": { fill: "bg-risk-fill", line: "border-risk-line", text: "text-risk-text" },
  blocked: { fill: "bg-blocked-fill", line: "border-blocked-line", text: "text-blocked-text" },
  reassigned: {
    fill: "bg-reassigned-fill",
    line: "border-reassigned-line",
    text: "text-reassigned-text",
  },
};

const SHAPE_FILL: Readonly<Record<Status, string>> = {
  ready: "fill-ready-line",
  "at-risk": "fill-risk-line",
  blocked: "fill-blocked-line",
  reassigned: "fill-reassigned-line",
};

/** Circle, triangle, square or diamond. Decorative: the label beside it carries the meaning. */
export function StatusShape({ status, size = 12 }: { status: Status; size?: number }) {
  const className = `shrink-0 ${SHAPE_FILL[status]}`;
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 12 12"
      className={className}
    >
      {status === "ready" && <circle cx="6" cy="6" r="5.5" />}
      {status === "at-risk" && <polygon points="6,0.5 11.5,11 0.5,11" />}
      {status === "blocked" && <rect x="1" y="1" width="10" height="10" />}
      {status === "reassigned" && <polygon points="6,0 12,6 6,12 0,6" />}
    </svg>
  );
}

/** Shape plus text label, in the status colors. */
export function StatusBadge({ status }: { status: Status }) {
  const classes = STATUS_CLASSES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 text-xs font-medium ${classes.fill} ${classes.line} ${classes.text}`}
    >
      <StatusShape status={status} />
      {statusLabel(status)}
    </span>
  );
}
