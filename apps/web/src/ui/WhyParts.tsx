import type { MissionStarted, Suggestion } from "@fleet-preflight/domain";
import { useId } from "react";

import type { MissionView } from "../board/board-state";
import {
  describeDelay,
  describeQualification,
  describeReason,
  describeReassignment,
  describeStarted,
} from "../board/describe";
import { formatWindow } from "../board/format";
import { StatusShape } from "./status";

/** True when the rules gave the mission any reason, blocking or risk. */
export function hasReasons({ verdict }: MissionView): boolean {
  return verdict.blocking.length > 0 || verdict.risks.length > 0;
}

/** True when the mission needs another truck: blocked or at risk. */
export function needsTruck({ verdict }: MissionView): boolean {
  return verdict.status === "blocked" || verdict.status === "at-risk";
}

/** Route · truck · time (UTC), as inline content for the panel's line and a card's second line. */
export function MissionWhere({ mission }: { readonly mission: MissionView["mission"] }) {
  return (
    <>
      {mission.from} → {mission.to} · {mission.truckId} ·{" "}
      <span className="tabular-nums">{formatWindow(mission)} UTC</span>
    </>
  );
}

/** "Reassigned from T-005" (or where it moved from), if the mission was moved tonight. */
export function WhyReassigned({ view }: { readonly view: MissionView }) {
  const { mission, reassignment } = view;
  return reassignment === undefined ? null : (
    <p className="text-muted">{describeReassignment(reassignment, mission)}</p>
  );
}

/**
 * "Why": every reason the rules gave, as sentences. Shared by the Why panel and the phone cards. A
 * started mission with no reasons gets one line instead: "Finished at 20:00 as planned, so it can't
 * be moved."
 */
export function WhyReasons({
  view,
  started,
}: {
  readonly view: MissionView;
  readonly started: MissionStarted | undefined;
}) {
  const headingId = useId();
  const { mission, verdict } = view;
  const reasons = [...verdict.blocking, ...verdict.risks];
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1.5">
      <h3 id={headingId} className="font-semibold">
        Why
      </h3>
      {reasons.length === 0 ? (
        <p className="text-muted">
          {started === undefined
            ? "Nothing stops this mission. It can run as planned."
            : describeStarted(started, { asPlanned: true })}
        </p>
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
  );
}

/**
 * In place of the trucks, for a mission that has started and has reasons: "Finished at 20:00, so it
 * can't be moved." With no reasons, WhyReasons says it instead.
 */
export function WhyStarted({ started }: { readonly started: MissionStarted }) {
  return <p className="text-muted">{describeStarted(started)}</p>;
}

interface WhyTrucksProps {
  readonly missionId: string;
  readonly suggestions: readonly Suggestion[];
  readonly onAssign: (missionId: string, truckId: string) => void;
}

/** "Trucks that could take it", each with an Assign button. */
export function WhyTrucks({ missionId, suggestions, onAssign }: WhyTrucksProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 id={headingId} className="font-semibold">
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
                onClick={() => onAssign(missionId, suggestion.truckId)}
                aria-label={`Assign ${suggestion.truckId} to ${missionId}`}
                className="mt-1 min-h-11 w-fit lg:min-h-8 rounded bg-accent px-3 font-medium text-surface hover:opacity-90"
              >
                Assign {suggestion.truckId}
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
