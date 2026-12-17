import { describe, expect, it } from "vitest";

import { at, codes, mission, night, plain, truck, verdictOf } from "./night.fixture";

function verdictWithPass(passValidUntil: string) {
  return verdictOf(
    night({
      trucks: [truck("T1", { passValidUntil: at(passValidUntil) })],
      missions: [mission("M1", "T1", "21:30", "01:15")],
    }),
    "M1",
  );
}

describe("R2 pass", () => {
  it("blocks when the pass expires before the end", () => {
    const verdict = verdictWithPass("01:14");
    expect(verdict.status).toBe("blocked");
    expect(plain(verdict.blocking)).toEqual(
      plain([
        { code: "pass-expires-before-end", passValidUntil: at("01:14"), missionEnd: at("01:15") },
      ]),
    );
  });

  it("is valid when the pass expires exactly at the end", () => {
    expect(codes(verdictWithPass("01:15").blocking)).toEqual([]);
  });
});

describe("R4b pass running out", () => {
  it("is at risk with a 59 min margin", () => {
    const verdict = verdictWithPass("02:14");
    expect(verdict.status).toBe("at-risk");
    expect(plain(verdict.risks)).toEqual(
      plain([
        {
          code: "pass-expires-soon",
          passValidUntil: at("02:14"),
          margin: Temporal.Duration.from({ minutes: 59 }),
        },
      ]),
    );
  });

  it("is not at risk with a 60 min margin", () => {
    expect(verdictWithPass("02:15").status).toBe("ready");
  });
});
