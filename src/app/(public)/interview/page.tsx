import { publicPageMetadata } from "@/lib/public-seo";
import { ResourcePage, type ResourcePageProps } from "../resource-page";

export const dynamic = "force-dynamic";
export const metadata = publicPageMetadata("Interview", "Latihan pertanyaan interview teknis dan behavioral. Jawab sendiri lalu bandingkan dengan panduan dan referensi Learn with Riko.", "/interview");
export default function Page(props: ResourcePageProps) {
  return <ResourcePage {...props} kind="interviews" />;
}
