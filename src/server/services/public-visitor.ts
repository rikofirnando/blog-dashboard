import { randomBytes, timingSafeEqual } from "node:crypto";
import { privateDigest } from "../auth/crypto";
import { details } from "../auth/http";

export function publicVisitor(request: Request) {
  const name = "riko-public-visitor";
  const encoded = request.headers.get("cookie")?.match(/(?:^|;\s*)riko-public-visitor=([a-f0-9]{32})\.([a-f0-9]{64})(?:;|$)/);
  const sign = (id: string) => privateDigest("public-session:" + id);
  if (encoded && timingSafeEqual(Buffer.from(encoded[2]), Buffer.from(sign(encoded[1])))) return { id: encoded[1] };
  const id = randomBytes(16).toString("hex");
  const secure = new URL(process.env.APP_URL!).protocol === "https:" ? "; Secure" : "";
  return { id, header: `${name}=${id}.${sign(id)}; Path=/api/public; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}` };
}

export function publicIdentity(request: Request, fingerprint: string) {
  const { ipHash, userAgent } = details(request);
  return {
    ipHash, device: privateDigest(JSON.stringify(["public-device", userAgent, fingerprint])),
  };
}
