import { engagementInput } from "@/lib/public-engagement";
import { api, input, json, validateOrigin } from "@/server/auth/http";
import { AuthError } from "@/server/auth/errors";
import { recordEngagement } from "@/server/services/article-engagement";
import { publicVisitor } from "@/server/services/public-visitor";

export const POST = api(async (request) => {
  validateOrigin(request);
  const data = await input(request, engagementInput, 1024);
  const visitor = publicVisitor(request);
  if (data.action === "react" && visitor.header) throw new AuthError(422, { error: "VISITOR_REQUIRED" });
  const response = json(await recordEngagement(request, visitor.id, data));
  if (visitor.header) response.headers.append("Set-Cookie", visitor.header);
  return response;
});
