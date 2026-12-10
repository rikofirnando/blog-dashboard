import { challengeQuery, publicSubmissionInput } from "@/lib/public-submissions";
import { api, input, json, query, validateOrigin } from "@/server/auth/http";
import { issueSubmissionChallenge, submitPublicRequest } from "@/server/services/public-submissions";
import { publicVisitor } from "@/server/services/public-visitor";

export const GET = api(async (request) => {
  const { kind, fingerprint } = query(request, challengeQuery);
  const visitor = publicVisitor(request);
  const response = json({ challenge: issueSubmissionChallenge(request, kind, fingerprint, visitor.id) });
  if (visitor.header) response.headers.append("Set-Cookie", visitor.header);
  return response;
});

export const POST = api(async (request) => {
  validateOrigin(request);
  const data = await input(request, publicSubmissionInput);
  const visitor = publicVisitor(request);
  return json(await submitPublicRequest(request, data, visitor.header ? undefined : visitor.id), 201);
});
