import { expect, it } from "vitest";
import { searchHighlights } from "../../src/lib/search-highlight";

it("menyorot kata yang cocok tanpa mengubah aksen pada teks asli", () => {
  expect(searchHighlights("Kafé Riko, kafetaria", "kafe")).toBe("⟦Kafé⟧ Riko, kafetaria");
});
