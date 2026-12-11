import { mediaBatchInput, mediaListInput, resumeUploadInput } from "@/lib/media-input";
import { api, details, input, json, query, sessionToken, validateOrigin } from "@/server/auth/http";
import { directUpload } from "@/server/auth/media-upload";
import { requirePermission, requireSession } from "@/server/auth/session";
import { batchMedia, countMedia, listMedia, mediaTotals, storeDirectUpload } from "@/server/services/media";
import { finishTus } from "@/server/services/tus-uploads";

export const GET = api(async (request) => {
  const token = sessionToken(request);
  const filter = query(request, mediaListInput);
  if (filter.trash === "true") await requirePermission("media:delete", token);
  else await requireSession(token);
  const [items, total, summary] = await Promise.all([listMedia(filter),
    filter.total ? countMedia(filter) : undefined, filter.summary ? mediaTotals(filter.trash === "true") : undefined]);
  const response = json(items);
  if (total !== undefined) response.headers.set("X-Total-Count", String(total));
  if (summary) response.headers.set("X-Media-Totals", JSON.stringify(summary));
  return response;
});

export const POST = api(async (request) => {
  const token = sessionToken(request);
  await requirePermission("media:upload", token);
  validateOrigin(request);
  if (request.headers.get("Content-Type")?.split(";")[0].trim() === "application/json") {
    const { uploadId } = await input(request, resumeUploadInput);
    return json(await finishTus(request, uploadId), 202);
  }
  const { stream, filename } = await directUpload(request);
  return json(await storeDirectUpload(token, stream, filename, details(request)), 202);
});

export const PATCH = api(async (request) => {
  const token = sessionToken(request);
  await requirePermission("media:delete", token);
  validateOrigin(request);
  return json(await batchMedia(token, await input(request, mediaBatchInput), details(request)));
});
