import { publicDocument, publicPage } from "@/server/render/public-document";
import { SubmissionPage } from "../submission-form";

export async function GET(request: Request) {
  const locale = new URL(request.url).searchParams.get("lang") === "en" ? "en" : "id";
  return publicPage(async () => publicDocument(await SubmissionPage({ kind: "ad_request", locale }), { title: locale === "en" ? "Advertise with us" : "Kerja Sama Iklan", language: locale }));
}
