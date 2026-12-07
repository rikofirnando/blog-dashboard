"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { siteProfileInput } from "@/lib/admin-input";
import { details, validateOrigin } from "@/server/auth/http";
import { saveSiteProfile } from "@/server/services/admin-workspace";
import { adminToken } from "../workspace";

export async function saveSettings(form: FormData) {
  const request = new Request(process.env.APP_URL!, { headers: await headers() });
  validateOrigin(request);
  const result = siteProfileInput.safeParse(Object.fromEntries(form));
  if (!result.success) redirect("/admin/settings?error=1");
  await saveSiteProfile(await adminToken(), result.data, details(request));
  redirect("/admin/settings?saved=1");
}
