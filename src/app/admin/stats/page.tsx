import { publicationStats } from "@/server/services/publication-stats";
import { adminActor, Workspace } from "../workspace";
import { PublicationStats } from "./panel";

export default async function Page() {
  const actor = await adminActor();
  const rows = await publicationStats(actor);
  const year = new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Jakarta" }).format();
  return <Workspace actor={actor} title="Stats"><PublicationStats rows={rows} currentYear={year} /></Workspace>;
}
