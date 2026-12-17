import type { Ref } from "react";

interface NetworkViewProps {
  /** Focused when the visitor follows "See the network". */
  readonly headingRef: Ref<HTMLHeadingElement>;
}

/** The fleet's terminals, corridors, trucks and rules. */
export function NetworkView({ headingRef }: NetworkViewProps) {
  return (
    <section aria-labelledby="network-heading" className="flex flex-col gap-4">
      <h2 id="network-heading" ref={headingRef} tabIndex={-1} className="text-base font-semibold">
        The network tonight
      </h2>
    </section>
  );
}
