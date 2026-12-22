import { publicTitle, siteUrl } from "@/lib/public-seo";
import { ResourcePage, type ResourcePageProps } from "../resource-page";

export const dynamic = "force-dynamic";
export const metadata = { title: publicTitle("Interview"), alternates: { canonical: siteUrl("/interview") } };
export default function Page(props: ResourcePageProps) {
  return <ResourcePage {...props} kind="interviews" />;
}
