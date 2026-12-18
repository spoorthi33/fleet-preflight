import type { ReactNode, RefObject } from "react";
import { useId } from "react";
import { flushSync } from "react-dom";

import type { Board, MissionGroup, MissionView, PhoneList } from "../board/board-state";
import { missionGroups, toggleCard, toggleReady } from "../board/board-state";
import { describeReason, statusLabel } from "../board/describe";
import { STATUS_CLASSES, StatusShape } from "./status";
import {
  MissionWhere,
  hasReasons,
  needsTruck,
  WhyReassigned,
  WhyReasons,
  WhyStarted,
  WhyTrucks,
} from "./WhyParts";

interface MissionCardsProps {
  readonly board: Board;
  /** Whether the dispatcher opened Ready. */
  readonly readyShown: boolean;
  readonly onReadyShownChange: (readyShown: boolean) => void;
  /** Each card's button by mission id, so focus can return to a card after it moves group. */
  readonly cardButtons: RefObject<Map<string, HTMLButtonElement>>;
  /** Opens a card, or closes every card with `undefined`. */
  readonly onToggle: (missionId: string | undefined) => void;
  readonly onAssign: (missionId: string, truckId: string) => void;
}

/** Below 1024px: the missions as cards, grouped by status. The open card is the selected mission. */
export function MissionCards({
  board,
  readyShown,
  onReadyShownChange,
  cardButtons,
  onToggle,
  onAssign,
}: MissionCardsProps) {
  const apply = (next: PhoneList) => {
    // Render first, so the tapped card is where it will stay before it is scrolled to.
    flushSync(() => {
      onReadyShownChange(next.readyShown);
      onToggle(next.selectedMissionId);
    });
  };
  const tapCard = (missionId: string) => {
    apply(toggleCard(board, readyShown, missionId));
    // Closing a long card above this one moves it up, maybe off screen; bring it back into view.
    cardButtons.current.get(missionId)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div className="flex flex-col gap-4">
      {board.missions.length === 0 && <p className="text-muted">No missions tonight.</p>}
      {missionGroups(board, { readyShown }).map((group) => (
        <Group
          key={group.status}
          group={group}
          onToggleReady={() => apply(toggleReady(board, readyShown))}
          renderCard={(view) => (
            <MissionCard
              key={view.mission.id}
              view={view}
              selected={
                board.selected?.view.mission.id === view.mission.id ? board.selected : undefined
              }
              buttonRef={(button) => {
                if (button === null) {
                  cardButtons.current.delete(view.mission.id);
                } else {
                  cardButtons.current.set(view.mission.id, button);
                }
              }}
              onToggle={() => tapCard(view.mission.id)}
              onAssign={onAssign}
            />
          )}
        />
      ))}
    </div>
  );
}

interface GroupProps {
  readonly group: MissionGroup;
  readonly onToggleReady: () => void;
  readonly renderCard: (view: MissionView) => ReactNode;
}

function Group({ group, onToggleReady, renderCard }: GroupProps) {
  const headingId = useId();
  const labelId = useId();
  const listId = useId();
  const { status, missions, collapsed } = group;
  const count = missions.length;

  return (
    <section
      aria-labelledby={status === "ready" ? labelId : headingId}
      className="flex flex-col gap-2"
    >
      {status === "ready" ? (
        <h2 id={headingId} className="text-sm font-semibold">
          <button
            type="button"
            aria-expanded={!collapsed}
            // Only point at the list while it is there.
            aria-controls={collapsed ? undefined : listId}
            onClick={onToggleReady}
            className="flex min-h-11 w-full items-center gap-2 rounded border border-border bg-surface px-3 text-left"
          >
            <StatusShape status={status} />
            <span>
              {/* The region is named by the count alone; Show or Hide stays in the button's
                  name, so voice control finds the word on screen. */}
              <span id={labelId}>
                <span className="tabular-nums">{count}</span> ready{" "}
                {count === 1 ? "mission" : "missions"}
              </span>{" "}
              · {collapsed ? "Show" : "Hide"}
            </span>
          </button>
        </h2>
      ) : (
        <h2 id={headingId} className="flex items-center gap-2 text-sm font-semibold">
          <StatusShape status={status} />
          <span>{statusLabel(status)}</span>
          <span className="text-muted tabular-nums">{count}</span>
        </h2>
      )}
      {!collapsed && (
        <ul id={listId} className="flex flex-col gap-2">
          {missions.map(renderCard)}
        </ul>
      )}
    </section>
  );
}

interface MissionCardProps {
  readonly view: MissionView;
  /** Set only on the open card. */
  readonly selected: Board["selected"];
  readonly buttonRef: (button: HTMLButtonElement | null) => void;
  readonly onToggle: () => void;
  readonly onAssign: (missionId: string, truckId: string) => void;
}

function MissionCard({ view, selected, buttonRef, onToggle, onAssign }: MissionCardProps) {
  const detailsId = useId();
  const { mission, verdict } = view;
  const open = selected !== undefined;
  const reason = needsTruck(view) ? (verdict.blocking[0] ?? verdict.risks[0]) : undefined;

  return (
    <li
      className={`rounded border bg-surface ${
        open ? "border-accent shadow-[inset_3px_0_0_var(--accent)]" : "border-border"
      }`}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? detailsId : undefined}
        data-mission={mission.id}
        onClick={onToggle}
        className="flex min-h-11 w-full min-w-0 flex-col gap-0.5 px-3 py-2 text-left text-sm"
      >
        <span className="flex items-center gap-2">
          <StatusShape status={verdict.status} />
          <span className="font-semibold">{mission.id}</span>
          <span className={`text-xs font-medium ${STATUS_CLASSES[verdict.status].text}`}>
            {statusLabel(verdict.status)}
          </span>
        </span>
        <span>
          <MissionWhere mission={mission} />
        </span>
        {reason !== undefined && (
          <span data-reason="" className="block w-full truncate text-muted">
            {describeReason(reason, { truckId: mission.truckId })}
          </span>
        )}
      </button>
      {open && (
        <div
          id={detailsId}
          className="flex flex-col gap-4 border-t border-border px-3 py-3 text-sm"
        >
          <WhyReassigned view={view} />
          <WhyReasons view={view} started={selected.started} />
          {selected.started !== undefined
            ? hasReasons(view) && <WhyStarted started={selected.started} />
            : needsTruck(view) && (
                <WhyTrucks
                  missionId={mission.id}
                  suggestions={selected.suggestions}
                  onAssign={onAssign}
                />
              )}
        </div>
      )}
    </li>
  );
}
