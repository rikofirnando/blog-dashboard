import { it, expect } from "vitest";
import { downloadInput, interviewInput } from "./resources";

it("accepts HTTP(S) only in download actions, covers and interview references", () => {
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,abc",
    "//bad.test",
    "https://",
    "file:///etc",
    "https:\\bad.test",
    "https://example.com/path",
    "http://localhost:3000",
  ]) {
    const valid = url.startsWith("https://example") || url.startsWith("http://localhost");
    for (const field of ["githubUrl", "downloadUrl", "demoUrl", "docsUrl", "coverImageUrl"]) {
      expect(downloadInput.partial().safeParse({ [field]: url }).success).toBe(valid);
    }
    expect(interviewInput.partial().safeParse({ referencesJson: [{ label: "Read", url }] }).success).toBe(valid);
  }
});
