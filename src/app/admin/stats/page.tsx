import { statsFilter } from "@/lib/stats-input";
import { publicationStats } from "@/server/services/publication-stats";
import { adminActor, Workspace } from "../workspace";
import { PublicationStats } from "./panel";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await adminActor();
  const parsed = statsFilter.safeParse(await searchParams);
  const filter = parsed.success ? parsed.data : {};
  const stats = await publicationStats(actor, filter);
  const year = new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Jakarta" }).format();
  return <Workspace actor={actor} title="Stats"><PublicationStats stats={stats} currentYear={year} filter={filter} /></Workspace>;
}
