import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { privateDigest } from "../auth/crypto";
import { AuthError } from "../auth/errors";

const lifetime = 30 * 60_000;
const cookie = "riko-comment-visitor";

export function commentVisitor(request: Request) {
  const value = request.headers.get("cookie")?.split(/;\s*/).find((entry) => entry.startsWith(cookie + "="))?.slice(cookie.length + 1);
  if (!value || !/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(value)) return;
  const [id, signature] = value.split(".");
  if (matches(signature, privateDigest("comment-visitor:" + id))) return id;
}

export function newCommentVisitor() {
  const id = randomBytes(16).toString("hex");
  const value = id + "." + privateDigest("comment-visitor:" + id);
  const secure = new URL(process.env.APP_URL!).protocol === "https:" ? "; Secure" : "";
  return { id, header: `${cookie}=${value}; Path=/api/public/comments; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}` };
}

function sign(payload: string, post: string, visitor: string) {
  return privateDigest(JSON.stringify(["comment-challenge", payload, post, visitor]));
}

function matches(actual: string, expected: string) {
  return timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
}

export function issueCommentChallenge(post: string, visitor: string, now = Date.now()) {
  const payload = now + "." + randomBytes(12).toString("hex");
  return payload + "." + sign(payload, post, visitor);
}

export function validateCommentChallenge(token: string, post: string, visitor: string | undefined, minimumAge = true) {
  const [issued, nonce, signature] = token.split(".");
  const age = Date.now() - Number(issued);
  if (!visitor || age < 0 || age >= lifetime || !matches(signature, sign(issued + "." + nonce, post, visitor))) {
    throw new AuthError(422, { error: "COMMENT_CHALLENGE_EXPIRED" });
  }
  if (minimumAge && age < 3000) throw new AuthError(422, { error: "COMMENT_TOO_FAST" });
}

export function validateCommentProof(token: string, proof: string | undefined) {
  if (!proof || !createHash("sha256").update(token + ":" + proof).digest("hex").startsWith("000")) {
    throw new AuthError(422, { error: "COMMENT_PROOF_FAILED" });
  }
}
