import { expect, it } from "vitest";
import { newsletterLink, subscriptionInput } from "./newsletter";

it("normalizes addresses and rejects traps and unknown keys", () => {
  const email = " Reader+QA@Example.COM ";
  expect(subscriptionInput.parse({ email, website: "" }).email).toBe("reader+qa@example.com");
  for (const item of [{ email: "invalid" }, { email, status: "active" }, { email, website: "bot" }]) {
    expect(subscriptionInput.safeParse(item).success).toBe(false);
  }
});

it("only accepts full URL-safe tokens", () => {
  expect(newsletterLink.safeParse({ token: "a".repeat(43) }).success).toBe(true);
  for (const token of ["", "a".repeat(42), "?".repeat(43), "a".repeat(44)]) {
    expect(newsletterLink.safeParse({ token }).success).toBe(false);
  }
});
