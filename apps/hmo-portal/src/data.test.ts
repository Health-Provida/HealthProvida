import { test, expect } from "vitest";
import { csv, stats, today, week, reference, type Booking } from "./data";
test("WAT midnight and year boundaries", () => {
  expect(today(new Date("2026-12-31T23:00:00Z"))).toBe("2027-01-01");
  expect(week("2026-12-28").end).toBe("2027-01-03");
});
test("attendance, missing values and response-weighted ratings", () => {
  const rows = [
    { status: "attended", wait_minutes: 0 },
    { status: "attended", wait_minutes: null },
    { status: "cancelled", wait_minutes: 8 },
  ] as Booking[];
  expect(
    stats(rows, [
      { provider: 1, count: 3, stars: 5 },
      { provider: 2, count: 1, stars: 1 },
    ]),
  ).toMatchObject({
    rate: "66.7%",
    average: "0 min",
    score: "4.0 / 5",
    samples: 1,
  });
  expect(stats([], [])).toMatchObject({ rate: "—", average: "—", score: "—" });
});
test("spreadsheet fields escape quotes and formulas", () => {
  expect(csv([[" =1+1", '"Hi"', 2]])).toBe(`"' =1+1","""Hi""","2"`);
  expect(reference("abcde123-test")).toBe("HPV-BK-ABCDE123");
});
