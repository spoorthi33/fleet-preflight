// The tour's overlays, drawn in the page by an init script: a fake cursor with a click ripple,
// caption pills, curved arrows and an end card. Nothing here is part of the app. `installOverlay` is
// serialized into the page, so it must not use anything from outside its own body: its helpers stay
// inside it.
/* oxlint-disable unicorn/consistent-function-scoping */

/** A box in CSS pixels, from Playwright's `boundingBox()`. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What the tour script calls in the page, through `page.evaluate`. */
interface TourOverlay {
  /** Glides the cursor to a point over `ms`. */
  cursorTo(x: number, y: number, ms: number): void;
  /** A short ripple under the cursor. */
  ripple(x: number, y: number): void;
  /** Shows one caption centred on a point (kept inside the frame), or hides it with `null`. */
  caption(text: string | null, x?: number, y?: number): void;
  /** A curved arrow from the caption to a box; `bend` picks the side the curve bows to. */
  arrow(target: Box | null, bend?: number): void;
  /** Dims the page and shows the title and the address. */
  endCard(title: string, address: string): void;
}

declare global {
  interface Window {
    tour: TourOverlay;
  }
}

export function installOverlay(appOrigin: string): void {
  // Init scripts also run in about:blank.
  if (location.origin !== appOrigin) {
    return;
  }
  const MARGIN = 16;
  const SVG = "http://www.w3.org/2000/svg";
  const FONT = '"Geist Variable", ui-sans-serif, system-ui, sans-serif';

  const root = document.createElement("div");
  root.setAttribute("aria-hidden", "true");
  root.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none;";

  const arrows = document.createElementNS(SVG, "svg");
  arrows.setAttribute("width", "100%");
  arrows.setAttribute("height", "100%");
  arrows.style.cssText = "position:absolute;inset:0;overflow:visible;";

  const pill = document.createElement("div");
  pill.style.cssText = [
    "position:absolute;left:0;top:0;padding:10px 20px;border-radius:999px",
    "font:600 22px/1.25 " + FONT,
    "letter-spacing:-0.01em;white-space:nowrap",
    "opacity:0;transition:opacity 220ms ease",
  ].join(";");

  const cursor = document.createElementNS(SVG, "svg");
  cursor.setAttribute("width", "28");
  cursor.setAttribute("height", "28");
  cursor.setAttribute("viewBox", "0 0 28 28");
  cursor.style.cssText =
    "position:absolute;left:0;top:0;opacity:0;transition-property:transform;" +
    "transition-timing-function:cubic-bezier(0.45,0,0.25,1);filter:drop-shadow(0 2px 3px rgba(0,0,0,0.35));";
  const cursorPath = document.createElementNS(SVG, "path");
  cursorPath.setAttribute("d", "M3 2 L3 21 L8.2 16.4 L11.6 24.2 L15 22.7 L11.7 15.1 L18.6 15.1 Z");
  cursorPath.setAttribute("fill", "#11141c");
  cursorPath.setAttribute("stroke", "#fff");
  cursorPath.setAttribute("stroke-width", "1.8");
  cursorPath.setAttribute("stroke-linejoin", "round");
  cursor.append(cursorPath);

  const card = document.createElement("div");
  card.style.cssText =
    "position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;" +
    "gap:14px;backdrop-filter:blur(3px);opacity:0;transition:opacity 500ms ease;";

  root.append(arrows, pill, cursor, card);
  const attach = () => document.body.append(root);
  if (document.body === null) {
    document.addEventListener("DOMContentLoaded", attach, { once: true });
  } else {
    attach();
  }

  // The page's theme, read when each overlay is drawn: the app puts `dark` on <html>.
  const isDark = () => document.documentElement.classList.contains("dark");
  /** Each overlay contrasts with the page: a dark pill on light, a light pill on dark. */
  const colors = () =>
    isDark()
      ? {
          pill: "rgba(244,246,250,0.96)",
          pillText: "#11141c",
          shadow: "0 6px 24px rgba(0,0,0,0.6)",
          halo: "#0b0e13",
          backdrop: "rgba(21,26,33,0.92)",
          title: "#f4f6fa",
        }
      : {
          pill: "rgba(17,20,28,0.92)",
          pillText: "#fff",
          shadow: "0 6px 24px rgba(0,0,0,0.25)",
          halo: "#fff",
          backdrop: "rgba(248,249,251,0.9)",
          title: "#11141c",
        };
  const accent = () =>
    getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#2c68d6";
  const clamp = (value: number, low: number, high: number) =>
    Math.min(Math.max(value, low), Math.max(low, high));

  /** Where the line from a box's centre toward a point leaves the box, `pad` beyond its edge. */
  const edgePoint = (box: Box, toward: { x: number; y: number }, pad: number) => {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const dx = toward.x - cx;
    const dy = toward.y - cy;
    const length = Math.hypot(dx, dy) || 1;
    const scale = Math.min(
      dx === 0 ? Infinity : box.width / 2 / Math.abs(dx),
      dy === 0 ? Infinity : box.height / 2 / Math.abs(dy),
    );
    return { x: cx + dx * scale + (dx / length) * pad, y: cy + dy * scale + (dy / length) * pad };
  };

  let cursorShown = false;

  window.tour = {
    cursorTo(x, y, ms) {
      cursor.style.transitionDuration = cursorShown ? `${ms}ms` : "0ms";
      cursor.style.transform = `translate(${x - 3}px, ${y - 2}px)`;
      cursor.style.opacity = "1";
      cursorShown = true;
    },

    ripple(x, y) {
      const ring = document.createElement("div");
      ring.style.cssText = `position:absolute;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;border-radius:50%;border:3px solid ${accent()};background:color-mix(in srgb, ${accent()} 18%, transparent);`;
      root.insertBefore(ring, cursor);
      ring
        .animate(
          [
            { transform: "scale(0.3)", opacity: 1 },
            { transform: "scale(1)", opacity: 0 },
          ],
          { duration: 550, easing: "ease-out" },
        )
        .finished.then(
          () => ring.remove(),
          () => ring.remove(),
        );
    },

    caption(text, x = innerWidth / 2, y = innerHeight - 64) {
      if (text === null) {
        pill.style.opacity = "0";
        return;
      }
      pill.textContent = text;
      const { pill: background, pillText, shadow } = colors();
      pill.style.background = background;
      pill.style.color = pillText;
      pill.style.boxShadow = shadow;
      const width = pill.offsetWidth;
      const height = pill.offsetHeight;
      const left = clamp(x - width / 2, MARGIN, innerWidth - MARGIN - width);
      const top = clamp(y - height / 2, MARGIN, innerHeight - MARGIN - height);
      pill.style.transform = `translate(${left}px, ${top}px)`;
      pill.style.opacity = "1";
    },

    arrow(target, bend = 1) {
      arrows.replaceChildren();
      if (target === null) {
        return;
      }
      const from = pill.getBoundingClientRect();
      const fromBox = { x: from.x, y: from.y, width: from.width, height: from.height };
      const targetCentre = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
      const start = edgePoint(fromBox, targetCentre, 8);
      const end = edgePoint(target, { x: from.x + from.width / 2, y: from.y + from.height / 2 }, 8);
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy) || 1;
      const control = {
        x: clamp((start.x + end.x) / 2 - (dy / length) * length * 0.25 * bend, 4, innerWidth - 4),
        y: clamp((start.y + end.y) / 2 + (dx / length) * length * 0.25 * bend, 4, innerHeight - 4),
      };
      const d = `M${start.x},${start.y} Q${control.x},${control.y} ${end.x},${end.y}`;
      // The head points along the curve's last stretch.
      const angle = Math.atan2(end.y - control.y, end.x - control.x);
      const head = (size: number) =>
        [0, 2.5, -2.5]
          .map((turn, index) => {
            const reach = index === 0 ? 0 : size;
            const a = angle + Math.PI + turn * 0.17;
            return `${end.x + Math.cos(a) * reach},${end.y + Math.sin(a) * reach}`;
          })
          .join(" ");
      const color = accent();
      const parts: [string, string, number][] = [
        [colors().halo, colors().halo, 10],
        [color, color, 4],
      ];
      for (const [stroke, fill, width] of parts) {
        const path = document.createElementNS(SVG, "path");
        path.setAttribute("d", d);
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", stroke);
        path.setAttribute("stroke-width", String(width));
        path.setAttribute("stroke-linecap", "round");
        const tip = document.createElementNS(SVG, "polygon");
        tip.setAttribute("points", head(18));
        tip.setAttribute("fill", fill);
        tip.setAttribute("stroke", stroke);
        tip.setAttribute("stroke-width", String(width - 2));
        tip.setAttribute("stroke-linejoin", "round");
        arrows.append(path, tip);
      }
      arrows.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: "ease-out" });
    },

    endCard(title, address) {
      pill.style.opacity = "0";
      arrows.replaceChildren();
      cursor.style.opacity = "0";
      const heading = document.createElement("div");
      heading.textContent = title;
      heading.style.cssText = `font:700 64px/1.1 ${FONT};letter-spacing:-0.03em;color:${colors().title};`;
      const link = document.createElement("div");
      link.textContent = address;
      link.style.cssText = `font:500 28px/1.2 ${FONT};color:${accent()};`;
      card.replaceChildren(heading, link);
      card.style.background = colors().backdrop;
      card.style.opacity = "1";
    },
  };
}
