import { expect, it } from "vitest";
import { jakartaHour } from "./public-engagement";

it("memindahkan kunjungan dari jam 23 ke jam 00 pada tengah malam WIB", () => {
  expect(jakartaHour(new Date("2026-12-31T16:59:59.999Z"))).toEqual({ day: "2026-12-31", hour: 23 });
  expect(jakartaHour(new Date("2026-12-31T17:00:00.000Z"))).toEqual({ day: "2027-01-01", hour: 0 });
});
