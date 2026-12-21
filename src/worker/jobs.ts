import { runNewsletter } from "../server/services/newsletter";
import { channels, notifyRegistration, notifySubmission } from "../server/services/submission-delivery";
import { purgeInput } from "../lib/public-input";
import { refreshPublicCache } from "./public-cache-job";
import { notifyPendingComment } from "../server/services/comment-notify";
import type { PgBoss } from "pg-boss";
import { z } from "zod";
import { mediaAssetPattern } from "../lib/media-path";
import { publishDue } from "../server/services/posts";
import { runDueScheduler, runSchedulerTask } from "../server/services/scheduler";
import { jobNames, prepareQueues } from "./queues";
import { processMedia, removeMediaFiles } from "./media-job";
import { runNotionImport } from "./notion-job";
import { stagingKeyPattern } from "./storage";

export async function registerJobs(boss: PgBoss) {
  await prepareQueues(boss);
  await boss.work(jobNames.newsletter, async () => { await runNewsletter(); });
  await boss.schedule(jobNames.newsletter, "0 8 * * *", {}, { tz: "Asia/Jakarta" });

  const item = z.object({ id: z.uuid() });
  const removal = z.object({
    paths: z.array(z.string().regex(mediaAssetPattern)).max(16),
    uploadKey: z.string().regex(stagingKeyPattern).nullish(),
  });
  await boss.work(jobNames.invalidate, { pollingIntervalSeconds: 2 }, async ([job]) => {
    await refreshPublicCache(purgeInput.parse(job.data).paths);
  });
  await boss.work(jobNames.submissionNotify, async ([job]) => {
    const { id, channel } = z.object({ id: z.uuid(), channel: z.enum(channels) }).parse(job.data);
    await notifySubmission(id, channel);
  });
  await boss.work(jobNames.registrationNotify, async ([job]) => {
    const { id, channel, approved } = z.object({ id: z.uuid(), channel: z.enum(channels), approved: z.boolean().optional() }).parse(job.data);
    await notifyRegistration(id, channel, approved);
  });
  await boss.work(jobNames.commentMail, async ([job]) => {
    await notifyPendingComment(item.parse(job.data).id);
  });
  await boss.work(jobNames.media, { includeMetadata: true, pollingIntervalSeconds: 1 }, async ([job]) => {
    await processMedia(item.parse(job.data).id, job.retryCount >= job.retryLimit);
  });
  await boss.work(jobNames.notion, { includeMetadata: true }, async ([job]) => {
    await runNotionImport(item.parse(job.data).id, job.retryCount >= job.retryLimit);
  });
  await boss.work(jobNames.remove, async ([job]) => {
    const data = removal.parse(job.data);
    await removeMediaFiles(data.paths, data.uploadKey);
  });
  await boss.work(jobNames.publish, async ([job]) => {
    await publishDue(item.parse(job.data).id);
  });
  await boss.work(jobNames.scheduler, { pollingIntervalSeconds: 2 }, async ([job]) => {
    await runSchedulerTask(item.parse(job.data).id);
  });
  await boss.work(jobNames.schedulerSweep, async () => { await runDueScheduler(); });
  await boss.schedule(jobNames.schedulerSweep, "* * * * *", {}, { tz: "Asia/Jakarta" });
}
