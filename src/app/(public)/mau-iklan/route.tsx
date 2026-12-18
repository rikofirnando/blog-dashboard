import { publicDocument, publicPage } from "@/server/render/public-document";
import { siteUrl } from "@/lib/public-seo";
import { SubmissionPage } from "../submission-form";

export async function GET(request: Request) {
  const locale = new URL(request.url).searchParams.get("lang") === "en" ? "en" : "id";
  const en = locale === "en";
  return publicPage(async () => publicDocument(await SubmissionPage({ kind: "ad_request", locale }), {
    title: en ? "Advertise with us" : "Kerja Sama Iklan", language: locale, canonical: siteUrl(en ? "/mau-iklan?lang=en" : "/mau-iklan"),
  }));
}
