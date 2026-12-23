import { expect, it } from "vitest";
import { stripEmDash } from "./display-text";

it("mengganti pemisah judul dan mempertahankan URL utuh", () => {
  const dash = String.fromCodePoint(0x2014);
  const url = "https://example.org/a" + dash + "b";
  expect(stripEmDash("WAHubAutomation " + dash + " Docker Setup")).toBe("WAHubAutomation - Docker Setup");
  expect(stripEmDash("Lihat " + url)).toBe("Lihat " + url);
});
