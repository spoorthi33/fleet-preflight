import { demoNightSpan } from "@fleet-preflight/sim";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import {
  addAssignment,
  deriveBoard,
  initialBoardState,
  listRows,
  selectMission,
  setRain,
  timelineRows,
} from "./board/board-state";
import { introSentence, introShort } from "./board/describe";
import { timelineSpan } from "./board/timeline-scale";
import { readIntroClosed, saveIntroClosed } from "./intro";
import {
  logoMotion,
  logoTruckMode,
  prefersReducedMotion,
  readOpeningSeen,
  saveOpeningSeen,
  sessionStore,
  shouldPlayOpening,
} from "./opening";
import { browserStorage } from "./theme";
import { IntroNote } from "./ui/IntroNote";
import { MissionCards } from "./ui/MissionCards";
import { MissionTable } from "./ui/MissionTable";
import { NetworkView } from "./ui/NetworkView";
import { OpeningScreen } from "./ui/OpeningScreen";
import { RefusedNotice } from "./ui/RefusedNotice";
import { ThemeControl } from "./ui/ThemeControl";
import { Timeline } from "./ui/Timeline";
import { Toolbar } from "./ui/Toolbar";
import { TopBar } from "./ui/TopBar";
import { useWide } from "./ui/useWide";
import { WhyPanel } from "./ui/WhyPanel";
import type { View } from "./view";
import { effectiveView } from "./view";

export function App() {
  const [state, setState] = useState(initialBoardState);
  const [view, setView] = useState<View>("timeline");
  const wide = useWide();
  const shown = effectiveView(view, wide);
  const [introClosed, setIntroClosed] = useState(() => readIntroClosed(browserStorage()));
  // Decided once, in the first render, so the board never waits for the opening.
  const [motion] = useState(() => {
    const reducedMotion = prefersReducedMotion();
    const openingPlays = shouldPlayOpening({ reducedMotion, ...readOpeningSeen(sessionStore()) });
    return { openingPlays, logo: logoTruckMode({ reducedMotion, openingPlays }) };
  });
  const [openingShown, setOpeningShown] = useState(motion.openingPlays);
  /** The opening started to fade or went away, so the logo truck can drive in. */
  const [openingLetGo, setOpeningLetGo] = useState(false);
  const panelHeading = useRef<HTMLHeadingElement>(null);
  const networkHeading = useRef<HTMLHeadingElement>(null);
  const viewSwitch = useRef<HTMLFieldSetElement>(null);
  const cardButtons = useRef(new Map<string, HTMLButtonElement>());
  // Kept here, not in the cards, so it survives a switch to Network or a resize and back.
  const [readyShown, setReadyShown] = useState(false);
  /** The last element focused in the board, to tell when it was removed while it had focus. */
  const lastFocused = useRef<Element | null>(null);
  const board = deriveBoard(state);

  // Crossing 1024px swaps the Why panel and table for the cards. If focus was in the part that went
  // away, give it to the same mission in the new layout (its table row or card), else the panel
  // heading or the open card, else the chosen view's button, which is always there.
  const selectedId = state.selectedMissionId;
  const wasWide = useRef(wide);
  useEffect(() => {
    if (wasWide.current === wide) {
      return;
    }
    wasWide.current = wide;
    const last = lastFocused.current;
    if (last === null || last.isConnected || document.activeElement !== document.body) {
      return;
    }
    const focusedMission = last instanceof HTMLElement ? last.dataset["mission"] : undefined;
    const candidates: (HTMLElement | null | undefined)[] = wide
      ? [
          focusedMission === undefined
            ? undefined
            : document.querySelector<HTMLElement>(
                `main table [data-mission="${CSS.escape(focusedMission)}"]`,
              ),
          panelHeading.current,
        ]
      : [focusedMission, selectedId].map((id) =>
          id === undefined ? undefined : cardButtons.current.get(id),
        );
    candidates.push(viewSwitch.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]'));
    candidates.find((element) => element?.isConnected)?.focus();
  }, [wide, selectedId]);

  // Ready opens by itself while it holds the open card. Once shown, it stays open until Hide, even
  // when the selection leaves it another way (the rain switch, the network), so cards don't vanish.
  // Set during render, React's way to adjust state from what is rendered.
  if (board.selected?.view.verdict.status === "ready" && !readyShown) {
    setReadyShown(true);
  }

  const select = (missionId: string | undefined) =>
    setState((current) => selectMission(current, missionId));
  const assignTruck = (missionId: string, truckId: string) => {
    setState((current) => addAssignment(current, missionId, truckId));
    // The Assign button goes away with the new suggestions; keep focus in the panel.
    panelHeading.current?.focus();
  };
  const assignFromCard = (missionId: string, truckId: string) => {
    // The card moves to another group and is drawn again; render it, then focus it.
    flushSync(() => setState((current) => addAssignment(current, missionId, truckId)));
    cardButtons.current.get(missionId)?.focus();
  };
  // Below 1024px there's no Why panel: a mission picked in the network opens as a card in the list.
  // That makes List the chosen view, so widening the window afterwards shows the table, not the
  // network: the dispatcher is working in the list by then.
  const selectFromNetwork = (missionId: string) => {
    if (wide) {
      select(missionId);
      return;
    }
    flushSync(() => {
      select(missionId);
      setView("list");
    });
    cardButtons.current.get(missionId)?.focus();
  };

  const seeNetwork = () => {
    // Render the network first, so its heading exists to take focus.
    flushSync(() => setView("network"));
    networkHeading.current?.focus();
  };
  const closeIntro = () => {
    saveIntroClosed(browserStorage());
    setIntroClosed(true);
    // The note's close button is gone; the chosen view is the next thing to act on.
    viewSwitch.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  };

  return (
    <div className="min-h-screen">
      <TopBar
        span={demoNightSpan}
        now={board.night.now}
        rainOnCorridorA={state.rainOnCorridorA}
        onRainChange={(on) => setState((current) => setRain(current, on))}
        themeControl={<ThemeControl />}
        logoMotion={logoMotion(motion.logo, openingLetGo)}
      />

      <Toolbar
        viewSwitchRef={viewSwitch}
        wide={wide}
        shown={shown}
        onViewChange={setView}
        counts={board.counts}
        refusedCount={board.refused.length}
        hasRain={board.night.rain.length > 0}
      />

      {!introClosed && (
        <IntroNote
          sentence={introSentence(board.night)}
          short={introShort(board.night)}
          showNetworkLink={shown !== "network"}
          onSeeNetwork={seeNetwork}
          onClose={closeIntro}
        />
      )}

      <div
        className="grid gap-4 px-4 pb-4 lg:grid-cols-[minmax(0,1fr)_24rem]"
        onFocus={(event) => {
          lastFocused.current = event.target;
        }}
        onBlur={(event) => {
          // After the blur, an element still in the page lost focus on purpose (Tab, a click
          // elsewhere, Safari's click on a button), so forget it. One that was removed is the case
          // the effect above repairs, so keep it then.
          const blurred = event.target;
          queueMicrotask(() => {
            if (blurred.isConnected && lastFocused.current === blurred) {
              lastFocused.current = null;
            }
          });
        }}
      >
        <main className="flex min-w-0 flex-col gap-3">
          <RefusedNotice refused={board.refused} />

          {shown === "timeline" && (
            <Timeline
              rows={timelineRows(board)}
              rain={board.night.rain}
              span={timelineSpan(demoNightSpan, board.night.missions)}
              now={board.night.now}
              selectedMissionId={state.selectedMissionId}
              onSelect={select}
            />
          )}
          {shown === "network" && (
            <NetworkView
              board={board}
              selectedMissionId={state.selectedMissionId}
              onSelect={selectFromNetwork}
              headingRef={networkHeading}
            />
          )}
          {shown === "list" &&
            (wide ? (
              <MissionTable
                rows={listRows(board)}
                selectedMissionId={state.selectedMissionId}
                onSelect={select}
              />
            ) : (
              <MissionCards
                board={board}
                readyShown={readyShown}
                onReadyShownChange={setReadyShown}
                cardButtons={cardButtons}
                onToggle={select}
                onAssign={assignFromCard}
              />
            ))}
        </main>

        {wide && (
          <WhyPanel selected={board.selected} headingRef={panelHeading} onAssign={assignTruck} />
        )}
      </div>

      {openingShown && (
        <OpeningScreen
          onFadeStart={() => setOpeningLetGo(true)}
          onDone={() => {
            // Seen only once it ended or was skipped, so a tab that loaded in the background and
            // never showed it plays it when the visitor gets there.
            saveOpeningSeen(sessionStore());
            setOpeningShown(false);
            setOpeningLetGo(true);
          }}
        />
      )}

      {/* Anonymous page-speed numbers for Vercel. Renders nothing; adds its script after mount. */}
      <SpeedInsights />
    </div>
  );
}
