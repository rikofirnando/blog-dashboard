import { publicTitle, siteUrl } from "@/lib/public-seo";
import { ResourcePage, type ResourcePageProps } from "../resource-page";

export const dynamic = "force-dynamic";
export const metadata = { title: publicTitle("Unduh"), alternates: { canonical: siteUrl("/unduh") } };
export default function Page(props: ResourcePageProps) {
  return <ResourcePage {...props} kind="downloads" />;
}
