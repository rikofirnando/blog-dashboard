import { moderationQuery } from "@/lib/public-input";
import { commentSettings, moderationList } from "@/server/services/comments";
import { adminActor, Workspace } from "../workspace";
import { ModerationPanel } from "./panel";

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string; page?: string; focus?: string }> }) {
  const actor = await adminActor("comment:moderate");
  const parsed = moderationQuery.safeParse(await searchParams);
  const filters = parsed.success ? parsed.data : moderationQuery.parse({});
  const [{ rows, offset, hasNext }, settings] = await Promise.all([moderationList(filters), commentSettings()]);
  return <Workspace actor={actor} title="Moderasi komentar">
    <ModerationPanel key={`${filters.status}-${filters.page}-${filters.focus ?? ""}`} rows={rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))} settings={settings} {...filters} offset={offset} hasNext={hasNext} />
  </Workspace>;
}
