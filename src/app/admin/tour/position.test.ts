import { describe, expect, it } from "vitest";
import { positionTour } from "./position";

const desktop = { left: 0, top: 0, width: 1280, height: 720 };
const mobile = { left: 0, top: 0, width: 390, height: 844 };
const card = { width: 320, height: 192 };

describe("positionTour", () => {
  it("uses the requested side when there is room", () => {
    expect(positionTour(desktop, card, { left: 440, top: 100, width: 80, height: 40 }))
      .toEqual({ left: 320, top: 154 });
  });

  it("flips and clamps close to a viewport corner", () => {
    expect(positionTour(desktop, card, { left: 1200, top: 650, width: 60, height: 44 }))
      .toEqual({ left: 948, top: 444 });
  });

  it("tries a lateral side when neither vertical side fits", () => {
    expect(positionTour(desktop, card, { left: 420, top: 100, width: 600, height: 540 }))
      .toEqual({ left: 86, top: 274 });
  });

  it("docks on mobile and centers when there is no target", () => {
    expect(positionTour(mobile, card, { left: 16, top: 150, width: 180, height: 44 }))
      .toEqual({ left: 35, top: 640 });
    expect(positionTour(mobile, card)).toEqual({ left: 35, top: 326 });
  });
});
