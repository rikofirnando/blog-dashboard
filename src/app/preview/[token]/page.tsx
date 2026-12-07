import { notFound } from "next/navigation";
import { ArticleView } from "@/components/article/presentation";
import { sharedPreview } from "@/server/services/preview";
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const data = await sharedPreview((await params).token);
  if (!data) notFound();
  return <ArticleView data={data} />;
}
