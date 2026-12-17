import { demoNight } from "@fleet-preflight/sim";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NetworkMap } from "./NetworkMap";

function svgTexts(markup: string): string[] {
  return [...markup.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((match) => match[1] ?? "");
}

describe("NetworkMap", () => {
  const rainy = demoNight({ rainOnCorridorA: true });
  const dry = demoNight({ rainOnCorridorA: false });

  it("has a title and a description", () => {
    const markup = renderToStaticMarkup(<NetworkMap night={rainy} />);
    expect(markup).toMatch(/<svg[^>]*role="img"/);
    expect(markup).toMatch(/<title id="[^"]+">[^<]+<\/title>/);
    expect(markup).toMatch(/<desc id="[^"]+">[^<]+<\/desc>/);
  });

  it("labels every corridor in the lanes and every terminal", () => {
    const texts = svgTexts(renderToStaticMarkup(<NetworkMap night={rainy} />));
    for (const lane of rainy.lanes) {
      expect(texts.some((text) => text.startsWith(`${lane.corridor} · `))).toBe(true);
      expect(texts).toContain(lane.from);
      expect(texts).toContain(lane.to);
    }
    expect(texts).toContain("D · 2");
    expect(texts).toContain("D · 1");
  });

  it("hatches corridor A and labels its rain only when rain is on", () => {
    const rainyMarkup = renderToStaticMarkup(<NetworkMap night={rainy} />);
    expect(rainyMarkup).toContain('stroke="url(#');
    expect(svgTexts(rainyMarkup)).toContain("Rain 21:00–03:00");

    const dryMarkup = renderToStaticMarkup(<NetworkMap night={dry} />);
    expect(dryMarkup).not.toContain('stroke="url(#');
    expect(svgTexts(dryMarkup).some((text) => text.startsWith("Rain"))).toBe(false);
  });
});
