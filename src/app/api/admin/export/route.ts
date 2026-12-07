import { exportInput } from "@/lib/export-input";
import { api, input, sessionToken, validateOrigin } from "@/server/auth/http";
import { requireSession } from "@/server/auth/session";
import { articleDownload } from "@/server/services/post-export";
import { exportPosts } from "@/server/services/posts";

export const POST = api(async (request) => {
  const actor = await requireSession(sessionToken(request));
  validateOrigin(request);
  const data = await input(request, exportInput, 256 * 1024);
  const { first, rows, multiple } = await exportPosts(actor, data);
  return articleDownload(first, rows(), multiple, data.format);
});
