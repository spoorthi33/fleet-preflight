import type { RefusedReassign } from "../board/board-state";
import { describeRefusal } from "../board/describe";
import { StatusShape } from "./status";

/** Assignments the current night won't take, for example after the rain was turned on. */
export function RefusedNotice({ refused }: { refused: readonly RefusedReassign[] }) {
  if (refused.length === 0) {
    return null;
  }
  return (
    <section
      aria-labelledby="refused-heading"
      className="flex flex-col gap-1.5 rounded border border-blocked-line bg-blocked-fill p-3 text-sm text-blocked-text"
    >
      <h2 id="refused-heading" className="flex items-center gap-1.5 font-semibold">
        <StatusShape status="blocked" />
        Couldn't apply
      </h2>
      <ul className="flex flex-col gap-1">
        {refused.map((each) => (
          <li key={each.position}>{describeRefusal(each)}</li>
        ))}
      </ul>
    </section>
  );
}
