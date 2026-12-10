import { notFound } from "next/navigation";
import { inboxQuery } from "@/lib/public-submissions";
import { canManageFeedback, inboxEntries } from "@/server/services/public-submissions";
import { SubmissionInbox } from "../submission-inbox";
import { adminActor, Workspace } from "../workspace";

export default async function Page({ searchParams }: { searchParams: Promise<{ focus?: string; page?: string }> }) {
  const actor = await adminActor();
  if (!canManageFeedback(actor)) notFound();
  const { focus, page } = inboxQuery.catch({ page: 1 }).parse(await searchParams);
  const inbox = await inboxEntries("feedback", page, focus);
  return <Workspace actor={actor} title="Feedback"><SubmissionInbox inbox={inbox} page={page} focus={focus} /></Workspace>;
}
