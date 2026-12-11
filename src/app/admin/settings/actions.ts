"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { deliverySettingsInput } from "@/lib/public-submissions";
import { saveSubmissionDelivery } from "@/server/services/submission-delivery";
import { siteProfileInput } from "@/lib/admin-input";
import { details, validateOrigin } from "@/server/auth/http";
import { saveSiteProfile } from "@/server/services/admin-workspace";
import { practiceAdminInput } from "@/lib/practice/schemas";
import { managePractice } from "@/server/services/practice-administration";
import { adminToken } from "../workspace";

export async function saveSettings(form: FormData) {
  const request = new Request(process.env.APP_URL!, { headers: await headers() });
  validateOrigin(request);
  const result = siteProfileInput.safeParse(Object.fromEntries(form));
  if (!result.success) redirect("/admin/settings?error=1");
  await saveSiteProfile(await adminToken(), result.data, details(request));
  redirect("/admin/settings?saved=1");
}


export async function saveDeliverySettings(form: FormData) {
  const request = new Request(process.env.APP_URL!, { headers: await headers() });
  validateOrigin(request);
  const result = deliverySettingsInput.safeParse(Object.fromEntries(form));
  if (!result.success) redirect("/admin/settings?delivery=error#submission-delivery");
  await saveSubmissionDelivery(await adminToken(), result.data, details(request));
  redirect("/admin/settings?delivery=saved#submission-delivery");
}

export async function managePracticeSettings(form: FormData) {
  const request = new Request(process.env.APP_URL!, { headers: await headers() });
  validateOrigin(request);
  const result = practiceAdminInput.safeParse(form.get("intent") === "settings"
    ? { intent: form.get("intent"), enabled: form.get("enabled") === "on", performanceEnabled: form.get("performanceEnabled") === "on" }
    : { intent: form.get("intent") });
  if (!result.success) redirect("/admin/settings?practice=error#practice-settings");
  await managePractice(await adminToken(), result.data, details(request));
  redirect("/admin/settings?practice=" + (result.data.intent === "reset" ? "reset" : "saved") + "#practice-settings");
}
