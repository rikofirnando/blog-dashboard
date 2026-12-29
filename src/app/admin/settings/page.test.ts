import type { Element, Root } from "hast";
import { renderToStaticMarkup } from "react-dom/server";
import rehypeParse from "rehype-parse";
import { unified } from "unified";
import { expect, it, vi } from "vitest";
import { siteProfileInput } from "@/lib/admin-input";
import { deliverySettingsInput } from "@/lib/public-submissions";
import Page from "./page";

const site = siteProfileInput.parse({
  title: "Blog QA", description: "Catatan QA", about: "Tentang QA",
  portfolio: "https://contoh.id", linkedin: "https://linkedin.com/in/contoh",
  github: "https://github.com/contoh", email: "publik@contoh.id",
});
const delivery = {
  email: "admin@contoh.id", telegramChat: "12345", telegramConfigured: true, whatsappConfigured: true,
  whatsappPhone: "628123456789", whatsappSender: "12345", whatsappTemplate: "notifikasi",
};

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("tab=notifikasi"),
}));
vi.mock("../workspace", () => ({
  Workspace: ({ children }: { children: React.ReactNode }) => children,
  adminActor: async () => ({ isSuperAdmin: true }),
  adminToken: async () => undefined,
}));
vi.mock("./actions", () => ({
  managePracticeSettings: vi.fn(), saveDeliverySettings: vi.fn(), saveSettings: vi.fn(),
}));
vi.mock("@/server/services/admin-workspace", () => ({ getSiteProfile: async () => site }));
vi.mock("@/server/services/submission-delivery", () => ({ submissionDeliverySettings: async () => delivery }));
vi.mock("@/server/services/smtp", () => ({ smtpReady: () => false }));
vi.mock("@/server/services/otp-settings", () => ({ otpSettingsView: async () => null }));
vi.mock("@/server/services/practice/workspace", () => ({
  readPracticeSettings: async () => ({ enabled: true, performanceEnabled: false }),
}));

function elements(node: Root | Element): Element[] {
  return node.children.flatMap(child => child.type === "element" ? [child, ...elements(child)] : []);
}

function fields(form: Element) {
  return Object.fromEntries(elements(form).flatMap(element => {
    const { name, type, checked, value } = element.properties;
    if (typeof name !== "string" || !["input", "textarea"].includes(element.tagName)) return [];
    if (type === "checkbox") return checked ? [[name, "on"]] : [];
    if (element.tagName === "textarea") {
      return [[name, element.children.flatMap(child => child.type === "text" ? [child.value] : []).join("")]];
    }
    return [[name, value ?? ""]];
  }));
}

it("keeps the existing save payloads isolated and complete across settings tabs", async () => {
  const page = await Page({ searchParams: Promise.resolve({}) });
  const tree = unified().use(rehypeParse, { fragment: true }).parse(renderToStaticMarkup(page));
  const forms = elements(tree).filter(element => element.tagName === "form").map(fields);

  const identity = forms.find(form => form.title)!;
  expect(identity).toEqual(site);
  expect(siteProfileInput.parse({ ...identity, title: "Blog baru" })).toEqual({ ...site, title: "Blog baru" });

  const notifications = forms.find(form => form.telegramChat)!;
  expect(notifications).toEqual({
    email: delivery.email, telegramChat: delivery.telegramChat, telegramToken: "",
    whatsappPhone: delivery.whatsappPhone, whatsappSender: delivery.whatsappSender,
    whatsappTemplate: delivery.whatsappTemplate, whatsappToken: "",
  });
  expect(deliverySettingsInput.parse({ ...notifications, email: "lain@contoh.id" })).toMatchObject({
    email: "lain@contoh.id", telegramToken: "", whatsappToken: "",
  });
  expect(forms.filter(form => form.intent)).toEqual([{ intent: "settings", enabled: "on" }, { intent: "reset" }]);
});
