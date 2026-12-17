import type { Ref } from "react";

import type { Board } from "../board/board-state";
import {
  describeDelay,
  describeQualification,
  describeReason,
  describeReassignment,
} from "../board/describe";
import { formatWindow } from "../board/format";
import { StatusBadge, StatusShape } from "./status";

interface WhyPanelProps {
  readonly selected: Board["selected"];
  readonly headingRef: Ref<HTMLHeadingElement>;
  readonly onAssign: (missionId: string, truckId: string) => void;
}

/** The selected mission: its status, every reason, and the trucks that could take it. */
export function WhyPanel({ selected, headingRef, onAssign }: WhyPanelProps) {
  if (selected === undefined) {
    return (
      <aside aria-label="Why" className="rounded border border-border bg-surface p-4 text-sm">
        <p className="text-muted">Select a mission to see why it has its status.</p>
      </aside>
    );
  }
  const { view, suggestions } = selected;
  const { mission, verdict, reassignment } = view;
  const reasons = [...verdict.blocking, ...verdict.risks];
  const needsTruck = verdict.status === "blocked" || verdict.status === "at-risk";

  return (
    <aside
      aria-labelledby="why-heading"
      className="flex flex-col gap-4 self-start rounded border border-border bg-surface p-4 text-sm lg:sticky lg:top-4"
    >
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <h2 id="why-heading" ref={headingRef} tabIndex={-1} className="text-lg font-semibold">
            {mission.id}
          </h2>
          <StatusBadge status={verdict.status} />
        </div>
        <p>
          {mission.from} → {mission.to} · {mission.truckId} ·{" "}
          <span className="tabular-nums">{formatWindow(mission)} UTC</span>
        </p>
        {reassignment !== undefined && (
          <p className="text-muted">{describeReassignment(reassignment, mission)}</p>
        )}
      </div>

      <section aria-labelledby="why-reasons" className="flex flex-col gap-1.5">
        <h3 id="why-reasons" className="font-semibold">
          Why
        </h3>
        {reasons.length === 0 ? (
          <p className="text-muted">Nothing stops this mission. It can run as planned.</p>
        ) : (
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {reasons.map((reason) => (
              <li key={JSON.stringify(reason)}>
                {describeReason(reason, { truckId: mission.truckId })}
              </li>
            ))}
          </ul>
        )}
      </section>

      {needsTruck && (
        <section aria-labelledby="why-trucks" className="flex flex-col gap-2">
          <h3 id="why-trucks" className="font-semibold">
            Trucks that could take it
          </h3>
          {suggestions.length === 0 ? (
            <p className="text-muted">No other truck can take it tonight.</p>
          ) : (
            <ol className="flex flex-col gap-2">
              {suggestions.map((suggestion) => (
                <li
                  key={suggestion.truckId}
                  className="flex flex-col gap-1.5 rounded border border-border bg-surface-2 p-3"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold">{suggestion.truckId}</span>
                    <span className="tabular-nums">
                      {describeDelay(suggestion.delay)} ·{" "}
                      {formatWindow({ start: suggestion.start, end: suggestion.end })}
                    </span>
                  </div>
                  <p className="text-muted tabular-nums">{describeQualification(suggestion)}</p>
                  {suggestion.risks.length > 0 && (
                    <ul className="flex flex-col gap-1">
                      {suggestion.risks.map((risk) => (
                        <li
                          // One rain-near risk per rain window, so the code alone can repeat.
                          key={JSON.stringify(risk)}
                          className="flex items-start gap-1.5 text-risk-text"
                        >
                          <span className="mt-1">
                            <StatusShape status="at-risk" size={10} />
                          </span>
                          <span>
                            <span className="sr-only">Risk: </span>
                            {describeReason(risk, { truckId: suggestion.truckId })}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <button
                    type="button"
                    onClick={() => onAssign(mission.id, suggestion.truckId)}
                    aria-label={`Assign ${suggestion.truckId} to ${mission.id}`}
                    className="mt-1 min-h-8 w-fit rounded bg-accent px-3 font-medium text-surface hover:opacity-90"
                  >
                    Assign {suggestion.truckId}
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </aside>
  );
}
