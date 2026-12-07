import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getSession, readSessionCookie } from "@/server/auth/session";
import { PreviewFrame } from "@/components/preview/frame";
import { previewId } from "@/lib/preview-input";

export default async function Page({ searchParams }: { searchParams: Promise<{ channel?: string }> }) {
  if (!await getSession(readSessionCookie(await headers()))) notFound();
  const value = (await searchParams).channel;
  const channel = value === undefined ? undefined : previewId.safeParse(value);
  if (channel && !channel.success) notFound();
  return <PreviewFrame channel={channel?.data} />;
}
