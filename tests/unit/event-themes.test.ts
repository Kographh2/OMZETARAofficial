import { it, expect } from "vitest";
import { day, active, defaults, themes } from "../../src/lib/event-themes";
it("switches at midnight WIB and restores the normal layout", () => {
  expect(themes.parse(defaults)).toEqual(defaults);
  expect(active(defaults, day(Date.parse("2027-01-03T16:59:59Z")))?.art).toBe(
    "clock",
  );
  expect(active(defaults, day(Date.parse("2027-01-03T17:00:00Z")))).toBeNull();
  expect(active({ ...defaults, enabled: false }, "2027-01-01")).toBeNull();
});
it("resumes Ramadan after Nyepi then switches to Eid", () => {
  expect(
    ["07", "08", "09", "10"].map((d) => active(defaults, "2027-03-" + d)?.id),
  ).toEqual(["ramadan", "nyepi", "ramadan", "fitri"]);
});
it("rejects duplicate IDs and reversed dates", () => {
  const e = defaults.events[0];
  expect(themes.safeParse({ ...defaults, events: [e, e] }).success).toBe(false);
  expect(
    themes.safeParse({ ...defaults, events: [{ ...e, end: "2025-12-01" }] })
      .success,
  ).toBe(false);
});
