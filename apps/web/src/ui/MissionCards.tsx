import type { ReactNode, RefObject } from "react";
import { useId, useState } from "react";

import type { Board, MissionGroup, MissionView } from "../board/board-state";
import { missionGroups } from "../board/board-state";
import { describeReason, describeReassignment, statusLabel } from "../board/describe";
import { formatWindow } from "../board/format";
import { STATUS_CLASSES, StatusShape } from "./status";
import { needsTruck, WhyReasons, WhyTrucks } from "./WhyParts";

interface MissionCardsProps {
  readonly board: Board;
  /** Each card's button by mission id, so focus can return to a card after it moves group. */
  readonly cardButtons: RefObject<Map<string, HTMLButtonElement>>;
  /** Opens a card, or closes every card with `undefined`. */
  readonly onToggle: (missionId: string | undefined) => void;
  readonly onAssign: (missionId: string, truckId: string) => void;
}

/** Below 1024px: the missions as cards, grouped by status. The open card is the selected mission. */
export function MissionCards({ board, cardButtons, onToggle, onAssign }: MissionCardsProps) {
  const [readyShown, setReadyShown] = useState(false);
  const selectedId = board.selected?.view.mission.id;

  const toggleCard = (group: MissionGroup, missionId: string) => {
    if (missionId === selectedId) {
      // Closing a ready card must not collapse Ready under the button that has focus.
      if (group.status === "ready") {
        setReadyShown(true);
      }
      onToggle(undefined);
    } else {
      onToggle(missionId);
    }
  };
  const toggleReady = (group: MissionGroup) => {
    if (!group.collapsed) {
      // Ready also stays open while it holds the open card, so Hide closes that card too.
      if (board.selected?.view.verdict.status === "ready") {
        onToggle(undefined);
      }
      setReadyShown(false);
    } else {
      setReadyShown(true);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {board.missions.length === 0 && <p className="text-muted">No missions tonight.</p>}
      {missionGroups(board, { readyShown }).map((group) => (
        <Group
          key={group.status}
          group={group}
          onToggleReady={() => toggleReady(group)}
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
              onToggle={() => toggleCard(group, view.mission.id)}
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
  const listId = useId();
  const { status, missions, collapsed } = group;
  const count = missions.length;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      {status === "ready" ? (
        <h2 id={headingId} className="text-sm font-semibold">
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-controls={listId}
            onClick={onToggleReady}
            className="flex min-h-11 w-full items-center gap-2 rounded border border-border bg-surface px-3 text-left"
          >
            <StatusShape status={status} />
            <span>
              <span className="tabular-nums">{count}</span> ready{" "}
              {count === 1 ? "mission" : "missions"} · {collapsed ? "Show" : "Hide"}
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
  const { mission, verdict, reassignment } = view;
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
        aria-controls={detailsId}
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
          {mission.from} → {mission.to} · {mission.truckId} ·{" "}
          <span className="tabular-nums">{formatWindow(mission)} UTC</span>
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
          {reassignment !== undefined && (
            <p className="text-muted">{describeReassignment(reassignment, mission)}</p>
          )}
          <WhyReasons view={view} />
          {needsTruck(view) && (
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
