// The words for every reason, refusal and status. Reasons are data; this is the one place that
// turns them into sentences (ADR 0002). Each switch is exhaustive, so a new code without words
// fails to compile.

import type {
  BlockingReason,
  Mission,
  MissionStarted,
  Night,
  Reassignment,
  RiskReason,
  Status,
  Suggestion,
} from "@fleet-preflight/domain";
import { PASS_MARGIN, RAIN_MARGIN, REPOSITION, TURNAROUND } from "@fleet-preflight/domain";

import type { RefusedReassign } from "./board-state";
import { STATUSES } from "./board-state";
import { formatDuration, formatTime, formatWindow } from "./format";
import { terminalsOf } from "./network";

function assertNever(value: never): never {
  throw new Error(`No words for ${JSON.stringify(value)}`);
}

export function statusLabel(status: Status): string {
  switch (status) {
    case "ready":
      return "Ready";
    case "at-risk":
      return "At risk";
    case "blocked":
      return "Blocked";
    case "reassigned":
      return "Reassigned";
    default:
      return assertNever(status);
  }
}

/** One sentence for a reason. `truckId` is the truck the mission is on, or would be on. */
export function describeReason(
  reason: BlockingReason | RiskReason,
  { truckId }: { readonly truckId: string },
): string {
  switch (reason.code) {
    case "rain-not-cleared":
      return `${truckId} isn't cleared for rain. Corridor ${reason.corridor} has rain ${formatWindow(reason.rain)}.`;
    case "pass-expires-before-end":
      return `${truckId}'s pass runs out at ${formatTime(reason.passValidUntil)}, before the mission ends at ${formatTime(reason.missionEnd)}.`;
    case "turnaround-too-short": {
      const needs = `It needs ${formatDuration(TURNAROUND)} between missions.`;
      if (reason.gap.sign < 0) {
        return `Overlaps ${reason.otherMissionId} on the same truck.`;
      }
      if (reason.gap.sign === 0) {
        return `Back to back with ${reason.otherMissionId} on the same truck. ${needs}`;
      }
      return `Only ${formatDuration(reason.gap)} between this and ${reason.otherMissionId} on the same truck. ${needs}`;
    }
    case "next-mission-unreachable": {
      const leaves = `${reason.nextMissionId} leaves ${reason.to}`;
      const cannot = `${truckId} can't reach ${reason.nextMissionId} in time:`;
      const needs = `and needs ${formatDuration(TURNAROUND.add(REPOSITION))}.`;
      if (reason.gap.sign < 0) {
        return `${cannot} it would still be on this mission when ${leaves}.`;
      }
      if (reason.gap.sign === 0) {
        return `${cannot} it ends at ${reason.from} just as ${leaves}, ${needs}`;
      }
      return `${cannot} it ends at ${reason.from} ${formatDuration(reason.gap)} before ${leaves}, ${needs}`;
    }
    case "lane-unknown":
      return `No corridor is known for ${reason.from}–${reason.to}, so the weather can't be checked.`;
    case "truck-unknown":
      return `Truck ${reason.truckId} isn't in tonight's data.`;
    case "rain-near": {
      const near =
        reason.gap.sign === 0
          ? "right next to this mission"
          : `${formatDuration(reason.gap)} from this mission`;
      return `${truckId} isn't cleared for rain. Corridor ${reason.corridor} has rain ${formatWindow(reason.rain)}, ${near}.`;
    }
    case "pass-expires-soon":
      return `${truckId}'s pass runs out at ${formatTime(reason.passValidUntil)}, only ${formatDuration(reason.margin)} after the mission ends.`;
    default:
      return assertNever(reason);
  }
}

/** Why an assignment couldn't be applied to the night as it is now. */
export function describeRefusal({ assignment, refusal }: RefusedReassign): string {
  const { missionId, truckId } = assignment;
  switch (refusal.reason) {
    case "mission-unknown":
      return `Mission ${missionId} isn't in tonight's data.`;
    case "truck-unknown":
      return `Truck ${truckId} isn't in tonight's data.`;
    case "same-truck":
      return `${missionId} is already on ${truckId}.`;
    case "mission-started":
      return `${missionId} can't be moved: ${startedClause(refusal.started)}.`;
    case "not-qualified":
      return [
        `${truckId} can't take ${missionId} now.`,
        ...refusal.blocking.map((reason) => describeReason(reason, { truckId })),
      ].join(" ");
    default:
      return assertNever(refusal);
  }
}

/** "underway since 19:00" or "finished at 20:00". A mission that ends exactly at `now` has finished. */
function startedClause({ start, end, now }: MissionStarted): string {
  return Temporal.Instant.compare(end, now) <= 0
    ? `finished at ${formatTime(end)}`
    : `underway since ${formatTime(start)}`;
}

/**
 * Why a mission that has started gets no trucks: "Underway since 19:00, so it can't be moved."
 * `asPlanned` is for a mission with no reasons, where this is the only line about it: "Finished at
 * 20:00 as planned, so it can't be moved."
 */
export function describeStarted(
  started: MissionStarted,
  { asPlanned = false }: { readonly asPlanned?: boolean } = {},
): string {
  const clause = startedClause(started);
  const planned = asPlanned ? " as planned" : "";
  return `${clause.charAt(0).toUpperCase()}${clause.slice(1)}${planned}, so it can't be moved.`;
}

/** "on time", or how late the suggested truck would start it: "1 h late". */
export function describeDelay(delay: Temporal.Duration): string {
  return delay.sign === 0 ? "on time" : `${formatDuration(delay)} late`;
}

/** The facts that make a suggested truck qualify, as one short paragraph. */
export function describeQualification({ qualifies }: Suggestion): string {
  const where = qualifies.repositioned
    ? `At ${qualifies.location}, free ${formatTime(qualifies.freeAt)}, plus ${formatDuration(REPOSITION)} to reposition.`
    : `At ${qualifies.location}, free ${formatTime(qualifies.freeAt)}.`;
  const rain = qualifies.rainCleared ? "Rain-cleared." : "Not rain-cleared.";
  const pass = `Pass until ${formatTime(qualifies.passValidUntil)}, ${formatDuration(qualifies.passMargin)} after it ends.`;
  return `${where} ${rain} ${pass}`;
}

/** "Reassigned from T-005", with the planned times when they moved too. */
export function describeReassignment(record: Reassignment, mission: Mission): string {
  const timesMoved =
    !record.originalStart.equals(mission.start) || !record.originalEnd.equals(mission.end);
  const planned = formatWindow({ start: record.originalStart, end: record.originalEnd });
  if (record.originalTruckId === mission.truckId) {
    return `Moved from ${planned}`;
  }
  return timesMoved
    ? `Reassigned from ${record.originalTruckId} (planned ${planned})`
    : `Reassigned from ${record.originalTruckId}`;
}

const SUMMARY_WORDS: Readonly<Record<Status, string>> = {
  blocked: "blocked",
  "at-risk": "at risk",
  reassigned: "reassigned",
  ready: "ready",
};

/** The live summary: "4 blocked, 2 at risk, 1 reassigned, 8 ready." Zero counts are left out. */
export function summarySentence(
  counts: Readonly<Record<Status, number>>,
  refusedCount: number,
): string {
  const parts = STATUSES.filter((status) => counts[status] > 0).map(
    (status) => `${counts[status]} ${SUMMARY_WORDS[status]}`,
  );
  const missions = parts.length === 0 ? "No missions tonight." : `${parts.join(", ")}.`;
  if (refusedCount === 0) {
    return missions;
  }
  const assignments = refusedCount === 1 ? "1 assignment" : `${refusedCount} assignments`;
  return `${missions} ${assignments} couldn't be applied.`;
}

function count(value: number, one: string, many: string): string {
  return `${value} ${value === 1 ? one : many}`;
}

/** "a, b and c". */
function joinAnd(parts: readonly string[]): string {
  return parts.length <= 1
    ? parts.join("")
    : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1) ?? ""}`;
}

/** The facts both intro lines are built from, so the long and short forms can't disagree. */
function introFacts(night: Night) {
  return {
    trucks: night.trucks.length,
    terminals: terminalsOf(night).length,
    missions: night.missions.length,
    rain: night.rain,
  };
}

/**
 * What a first-time visitor is looking at, from the night itself: "A fictional overnight fleet: 10
 * driverless trucks, 5 terminals, 15 missions. Rain is forecast on Corridor A 21:00–03:00."
 */
export function introSentence(night: Night): string {
  const facts = introFacts(night);
  const fleet = [
    count(facts.trucks, "driverless truck", "driverless trucks"),
    count(facts.terminals, "terminal", "terminals"),
    count(facts.missions, "mission", "missions"),
  ].join(", ");
  const rain =
    facts.rain.length === 0
      ? "No rain is forecast tonight."
      : `Rain is forecast on ${joinAnd(
          facts.rain.map((window) => `Corridor ${window.corridor} ${formatWindow(window)}`),
        )}.`;
  return `A fictional overnight fleet: ${fleet}. ${rain}`;
}

/**
 * The same facts in one short line, for screens below 1024px: "Fictional fleet: 10 trucks · 5
 * terminals · 15 missions · Rain on A 21:00–03:00".
 */
export function introShort(night: Night): string {
  const facts = introFacts(night);
  const rain =
    facts.rain.length === 0
      ? "No rain"
      : `Rain on ${facts.rain
          .map((window) => `${window.corridor} ${formatWindow(window)}`)
          .join(", ")}`;
  const parts = [
    count(facts.trucks, "truck", "trucks"),
    count(facts.terminals, "terminal", "terminals"),
    count(facts.missions, "mission", "missions"),
    rain,
  ];
  return `Fictional fleet: ${parts.join(" · ")}`;
}

/** The planning margins the rules use. The page takes them from the domain, never its own copy. */
export interface Margins {
  readonly TURNAROUND: Temporal.Duration;
  readonly RAIN_MARGIN: Temporal.Duration;
  readonly PASS_MARGIN: Temporal.Duration;
  readonly REPOSITION: Temporal.Duration;
}

export interface RuleGroup {
  readonly heading: string;
  readonly intro: string;
  readonly rules: readonly string[];
}

const DOMAIN_MARGINS: Margins = { TURNAROUND, RAIN_MARGIN, PASS_MARGIN, REPOSITION };

/** The mission rules (docs/rules.md) as plain sentences, with the margins written in. */
export function ruleSentences(margins: Margins = DOMAIN_MARGINS): readonly RuleGroup[] {
  const turnaround = formatDuration(margins.TURNAROUND);
  const fromElsewhere = formatDuration(margins.TURNAROUND.add(margins.REPOSITION));
  return [
    {
      heading: "Blocked",
      intro:
        "A mission is blocked if any of these is true. Every reason is listed, not just the first.",
      rules: [
        "Rain is forecast on its corridor during the mission, and the truck isn't cleared for rain.",
        "The truck's pass runs out before the mission ends.",
        `Another mission on the same truck is less than ${turnaround} before or after it, or overlaps it.`,
        "Its lane or its truck isn't in tonight's data.",
      ],
    },
    {
      heading: "At risk",
      intro: "Otherwise, a mission is at risk if either of these is true.",
      rules: [
        `Rain on its corridor starts or stops less than ${formatDuration(margins.RAIN_MARGIN)} from the mission, and the truck isn't cleared for rain.`,
        `The truck's pass runs out less than ${formatDuration(margins.PASS_MARGIN)} after the mission ends.`,
      ],
    },
    {
      heading: "Reassigned or ready",
      intro: "With nothing above against it, a mission is one of these.",
      rules: [
        "Reassigned, if it was moved to another truck or time tonight.",
        "Ready, if it runs as planned.",
      ],
    },
    {
      heading: "Finding another truck",
      intro: "For a blocked or at-risk mission, the board suggests trucks that could take it.",
      rules: [
        `A truck is free ${turnaround} after its last mission ends. Moving empty to another terminal takes ${formatDuration(margins.REPOSITION)} more, so it needs ${fromElsewhere} to start from a different terminal.`,
        "It must pass every blocking rule above for the moved mission, and still reach its own next mission in time.",
        "The soonest start comes first, then the most time left on the pass.",
      ],
    },
  ];
}
