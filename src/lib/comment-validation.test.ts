import { describe, expect, it } from "vitest";
import { publicCommentInput } from "./public-input";
import { defaultCommentSettings } from "./comment-settings";

const input = { post: "example", body: "Komentar", challenge: `1234567890123.${"a".repeat(24)}.${"b".repeat(64)}` };

describe("validasi komentar publik", () => {
  it("menerima email kosong untuk komentar bernama maupun anonim secara default", () => {
    expect(defaultCommentSettings.requireEmail).toBe(false);
    expect(publicCommentInput.safeParse({ ...input, name: "Riko", email: "" }).success).toBe(true);
    expect(publicCommentInput.safeParse({ ...input, anonymous: true, email: "" }).success).toBe(true);
  });
  it("menolak email yang formatnya salah", () => {
    expect(publicCommentInput.safeParse({ ...input, email: "bukan-email" }).success).toBe(false);
  });
});
