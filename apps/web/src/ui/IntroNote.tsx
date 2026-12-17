import { ArrowRight, X } from "lucide-react";

interface IntroNoteProps {
  /** From `introSentence`: the fleet's counts and tonight's forecast, from 1024px up. */
  readonly sentence: string;
  /** From `introShort`: the same facts in one short line, below 1024px. */
  readonly short: string;
  /** Hidden while the network is already on screen. */
  readonly showNetworkLink: boolean;
  readonly onSeeNetwork: () => void;
  readonly onClose: () => void;
}

/** One line under the toolbar telling a first-time visitor what they are looking at. */
export function IntroNote({
  sentence,
  short,
  showNetworkLink,
  onSeeNetwork,
  onClose,
}: IntroNoteProps) {
  return (
    <section
      aria-label="About this board"
      className="mx-4 mb-3 flex items-start gap-2 rounded border border-border bg-surface py-1 pr-1 pl-3 text-[0.8125rem] sm:items-center"
    >
      <p className="flex-1 py-0.5">
        <span className="hidden lg:inline">{sentence}</span>
        <span className="lg:hidden">{short}</span>
        {showNetworkLink && (
          <>
            {" "}
            <button
              type="button"
              onClick={onSeeNetwork}
              // One name at every width, so it isn't confused with the view switch's "Network" button.
              aria-label="See the network"
              className="inline-flex items-center gap-0.5 font-medium whitespace-nowrap text-accent underline-offset-2 hover:underline"
            >
              <span className="hidden lg:inline">See the network</span>
              <span className="lg:hidden">Network</span>
              <ArrowRight aria-hidden="true" size={14} />
            </button>
          </>
        )}
      </p>
      <button
        type="button"
        aria-label="Close the introduction"
        onClick={onClose}
        className="flex size-6 shrink-0 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-fg"
      >
        <X aria-hidden="true" size={14} />
      </button>
    </section>
  );
}
