import { expect, test } from "vitest";
import { endpoints } from "@/lib/practice/endpoints";
import { guides } from "./guides";

test("Shop examples follow the lab contract and use local defaults", () => {
  const examples = guides((id) => id);
  expect(examples.map((g) => g.id)).toEqual([
    "k6",
    "locust",
    "jmeter",
    "postman",
    "insomnia",
    "curl",
  ]);
  for (const guide of examples) {
    const text = [guide.code, ...guide.steps, guide.run].join("\n");
    expect(text).toContain("BASE_URL");
    expect(text).toContain("http://localhost:3000");
    expect(text).not.toContain("learnwithriko.my.id");
  }
  for (const { code } of examples.slice(0, 2)) {
    for (const [method, path] of [
      ["POST", "/auth/login"],
      ["GET", "/products"],
      ["GET", "/products/{id}"],
      ["POST", "/cart/items"],
      ["GET", "/cart"],
      ["DELETE", "/cart/items/{id}"],
    ]) {
      expect(endpoints).toContainEqual(
        expect.objectContaining({ method, path }),
      );
      expect(code).toContain(path.replace("{id}", ""));
    }
    expect(code).toContain("access_token");
    expect(code).toContain("productId");
  }
});
