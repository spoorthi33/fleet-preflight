import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LogoTruck } from "./LogoTruck";
import { OpeningScreen } from "./OpeningScreen";

// Markup checks only, in Node. Motion, focus and skipping are checked in a browser later.
const FOCUSABLE = /<(?:button|a|input|select|textarea)\b|tabindex=/;

describe("OpeningScreen", () => {
  const markup = renderToStaticMarkup(<OpeningScreen onFadeStart={() => {}} onDone={() => {}} />);

  it("is hidden from screen readers as a whole", () => {
    expect(markup).toMatch(/^<div aria-hidden="true"/);
  });

  it("has nothing that can take focus", () => {
    expect(markup).not.toMatch(FOCUSABLE);
  });

  it("shows the name and the night", () => {
    expect(markup).toContain("Fleet Preflight");
    expect(markup).toContain("Thursday night · rain on corridor A");
  });

  it("starts not fading, with a moving truck", () => {
    expect(markup).not.toContain("data-fading");
    expect(markup).toContain("data-moving");
  });
});

describe("LogoTruck", () => {
  it("is decorative and never focusable", () => {
    const markup = renderToStaticMarkup(<LogoTruck moving={false} />);
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain('focusable="false"');
    expect(markup).not.toMatch(FOCUSABLE);
  });

  it("marks itself moving only while moving", () => {
    expect(renderToStaticMarkup(<LogoTruck moving />)).toContain("data-moving");
    expect(renderToStaticMarkup(<LogoTruck moving={false} />)).not.toContain("data-moving");
  });

  it("takes every color from a theme variable", () => {
    const markup = renderToStaticMarkup(<LogoTruck moving={false} />);
    const colors = [...markup.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map(
      (match) => match[1] ?? "",
    );
    expect(colors.filter((color) => color !== "none" && !color.startsWith("var(--truck-"))).toEqual(
      [],
    );
  });
});
