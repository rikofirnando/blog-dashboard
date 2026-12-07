import { notionId } from "@/lib/notion-input";
import { EditorPage } from "../editor/page-content";

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const imported = notionId.safeParse(query.import);
  return <EditorPage id={id} importId={imported.data} />;
}
