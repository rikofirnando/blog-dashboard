import { commentChallengeQuery, commentLikeInput, publicCommentInput } from "@/lib/public-input";
import { api, clientIpHash, details, input, json, query, sessionToken, validateOrigin } from "@/server/auth/http";
import { AuthError } from "@/server/auth/errors";
import { commentVisitor, issueCommentChallenge, newCommentVisitor } from "@/server/services/comment-challenge";
import { publicCommentSettings, likeComment, readComments, submitComment } from "@/server/services/comments";
import { limitKey, reserveAttempt } from "@/server/services/rate-limit";

export const GET = api(async (request) => {
  const { post, challenge } = query(request, commentChallengeQuery);
  if (!await reserveAttempt(limitKey("comment-read", clientIpHash(request.headers)), 60_000, 120)) {
    throw new AuthError(429, { error: "COMMENT_RATE_LIMIT", retryAfter: 60 });
  }
  const existing = commentVisitor(request);
  const visitor = existing ? { id: existing } : newCommentVisitor();
  const policy = await publicCommentSettings(post);
  const response = json(challenge ? { ...policy, challenge: issueCommentChallenge(post, visitor.id) } :
    { data: await readComments(post, visitor.id), policy });
  if ("header" in visitor) response.headers.append("Set-Cookie", visitor.header);
  return response;
});

export const POST = api(async (request) => {
  validateOrigin(request);
  const status = await submitComment(await input(request, publicCommentInput), details(request), commentVisitor(request), undefined, sessionToken(request));
  return json({ status }, status === "approved" ? 201 : 202);
});

export const PUT = api(async (request) => {
  validateOrigin(request);
  return json(await likeComment(await input(request, commentLikeInput), details(request), commentVisitor(request)));
});
