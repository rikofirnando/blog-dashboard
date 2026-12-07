import { notFound } from "next/navigation";
import { ArticleView } from "@/components/article/presentation";
import { previewId } from "@/lib/preview-input";
import { AuthError } from "@/server/auth/errors";
import { savedPreview } from "@/server/services/preview";
import { adminToken } from "@/app/admin/workspace";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = previewId.safeParse((await params).id);
  if (!id.success) notFound();
  const data = await savedPreview(await adminToken(), id.data).catch((error: unknown) => {
    if (error instanceof AuthError && [401, 403, 404].includes(error.status)) notFound();
    throw error;
  });
  return <ArticleView data={data} />;
}
