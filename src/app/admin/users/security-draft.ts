import type { AuthPolicy } from "@/lib/modern-auth";

export type PolicyListKey = "blockedDomains" | "allowedDomains" | "allowedEmails";
export type SecurityDraft = Omit<AuthPolicy, PolicyListKey> & Record<PolicyListKey, string> & { secretKey: string };

export function createSecurityDraft(policy: AuthPolicy): SecurityDraft {
  return {
    ...policy,
    blockedDomains: policy.blockedDomains.join("\n"),
    allowedDomains: policy.allowedDomains.join("\n"),
    allowedEmails: policy.allowedEmails.join("\n"),
    secretKey: "",
  };
}

export function splitPolicyList(value: string) {
  return value.split(/[\s,]+/).filter(Boolean);
}

export function securityPayload(draft: SecurityDraft, savedSiteKey: string) {
  return {
    action: "policy" as const,
    policy: {
      ...draft,
      blockedDomains: splitPolicyList(draft.blockedDomains),
      allowedDomains: splitPolicyList(draft.allowedDomains),
      allowedEmails: splitPolicyList(draft.allowedEmails),
      siteKey: (draft.provider === "turnstile" && draft.siteKey) || savedSiteKey,
      secretKey: draft.provider === "turnstile" ? draft.secretKey : "",
    },
  };
}
