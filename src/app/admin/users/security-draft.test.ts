import { describe, expect, it } from "vitest";
import { authPolicy } from "@/lib/modern-auth";
import { createSecurityDraft, securityPayload } from "./security-draft";

describe("security policy submission", () => {
  it("retains edited domain and email lists when their switches are off", () => {
    const saved = authPolicy.parse({
      blockedDomains: ["blocked.example"],
      allowedDomains: ["allowed.example"],
      allowedEmails: ["reader@allowed.example"],
      whitelist: true,
    });
    const draft = createSecurityDraft(saved);
    draft.blockedDomains += "\nother.example, third.example";
    draft.allowedEmails += " another@allowed.example";
    draft.disposable = false;
    draft.whitelist = false;

    expect(securityPayload(draft, saved.siteKey)).toEqual({
      action: "policy",
      policy: {
        ...saved,
        disposable: false,
        whitelist: false,
        blockedDomains: ["blocked.example", "other.example", "third.example"],
        allowedEmails: ["reader@allowed.example", "another@allowed.example"],
        secretKey: "",
      },
    });
  });
});
