import { FilePen, RotateCcw, Send } from "lucide-react";
import { describe, expect, it } from "vitest";
import { auditAction } from "./audit-actions";
import { auditDayLabel, auditSections, browserSummary, redactAuditMetadata, type AuditEntry } from "./audit-display";

const entry = (id: string, time: string, overrides: Partial<AuditEntry> = {}): AuditEntry => ({
  id, actor: "Editor", action: "post.updated", targetType: "post", targetId: "article-id",
  createdAt: `2026-12-30T${time}+07:00`, metadata: {}, ...overrides,
});

describe("audit labels", () => {
  it("localizes known actions and preserves their icon and risk", () => {
    expect(auditAction("post.updated", false)).toEqual({ label: "Memperbarui artikel", Icon: FilePen, risky: false });
    expect(auditAction("post.publish", true)).toMatchObject({ label: "Publish article", Icon: Send });
    expect(auditAction("practice.global_reset", false)).toEqual({ label: "Mereset data latihan", Icon: RotateCcw, risky: true });
    expect(auditAction("user.permissions_changed", true).risky).toBe(true);
  });

  it.each(["new.event", "constructor", "__proto__"])("preserves the original code %s", code => {
    expect(auditAction(code, false)).toMatchObject({ label: code, risky: false });
  });
});

describe("audit sections", () => {
  it("does not chain matches beyond five minutes or merge runs interrupted by another action", () => {
    const rows = [
      entry("6", "12:09:00"), entry("5", "12:04:00"), entry("4", "12:03:59"),
      entry("3", "12:03:00", { action: "post.publish" }), entry("2", "12:02:00"), entry("1", "12:01:00"),
    ];
    const [section] = auditSections(rows);
    expect(section.runs.map(run => run.entries.map(row => row.id))).toEqual([["6", "5"], ["4"], ["3"], ["2", "1"]]);
    expect(rows).toHaveLength(6);
  });

  it.each([{ actor: null }, { targetId: "another-id" }, { targetType: "media" }])("keeps different identities separate: %j", overrides => {
    const [section] = auditSections([entry("2", "12:01:00"), entry("1", "12:00:00", overrides)]);
    expect(section.runs).toHaveLength(2);
  });

  it("splits runs across WIB midnight and localizes relative dates", () => {
    const now = Date.parse("2026-12-30T00:01:00+07:00");
    const sections = auditSections([entry("2", "00:01:00"), entry("1", "23:59:00", { createdAt: "2026-12-29T16:59:00Z" })]);
    expect(sections.map(section => section.day)).toEqual(["2026-12-30", "2026-12-29"]);
    expect(auditDayLabel(sections[0].day, now, false)).toBe("Hari ini");
    expect(auditDayLabel(sections[1].day, now, true)).toBe("Yesterday");
  });
});

describe("audit details", () => {
  it("redacts nested sensitive keys without mutating the record", () => {
    const original = {
      count: 2, password: "fixture", nested: [{ Api_Key: { data: "fixture" }, accessToken: "fixture", ok: true }],
      client_secret: "fixture",
    };
    expect(redactAuditMetadata(original)).toEqual({
      count: 2, password: "[REDACTED]", nested: [{ Api_Key: "[REDACTED]", accessToken: "[REDACTED]", ok: true }],
      client_secret: "[REDACTED]",
    });
    expect(original.password).toBe("fixture");
  });

  it("extracts product, major version and OS without showing the full browser signature", () => {
    expect(browserSummary("Mozilla/5.0 (X11; Linux x86_64; rv:162.0) Gecko/20100101 Firefox/162.0")).toBe("Firefox 162 · Linux");
    expect(browserSummary("Mozilla/5.0 (Windows NT 10.0) Chrome/126.0 Safari/537.36 Edg/126.0")).toBe("Edge 126 · Windows");
  });
});
