import { publicPageMetadata } from "@/lib/public-seo";
import { ResourcePage, type ResourcePageProps } from "../resource-page";

export const dynamic = "force-dynamic";
export const metadata = publicPageMetadata("Unduh", "Jelajahi aplikasi dan alat gratis dari Learn with Riko. Coba demo, baca catatan rilis, atau unduh dari GitHub.", "/unduh");
export default function Page(props: ResourcePageProps) {
  return <ResourcePage {...props} kind="downloads" />;
}
