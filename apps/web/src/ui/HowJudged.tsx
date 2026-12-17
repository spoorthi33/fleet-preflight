import { ruleSentences } from "../board/describe";

/** The mission rules in plain sentences, with the margins taken from the domain. */
export function HowJudged() {
  return (
    <section
      aria-labelledby="how-judged"
      className="flex flex-col gap-3 rounded border border-border bg-surface p-4 text-sm"
    >
      <h3 id="how-judged" className="text-base font-semibold">
        How missions are judged
      </h3>
      <div className="grid gap-4 md:grid-cols-2">
        {ruleSentences().map((group) => (
          <div key={group.heading} className="flex flex-col gap-1.5">
            <h4 className="font-semibold">{group.heading}</h4>
            <p className="text-muted">{group.intro}</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 tabular-nums">
              {group.rules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
