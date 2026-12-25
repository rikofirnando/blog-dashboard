import { isIP } from "node:net";
import type { z } from "zod";
import { privateDigest } from "./crypto";
import { AuthError } from "./errors";
import { readSessionCookie, sessionCookie } from "./session";

export function json(body: unknown, status = 200, session?: string) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (session !== undefined) headers.set("Set-Cookie", sessionCookie(session));
  return Response.json(body, { status, headers });
}

export function api<Context = unknown>(handler: (request: Request, context: Context) => Promise<Response>) {
  return async (request: Request, context: Context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof AuthError) {
        const response = json(error.body, error.status);
        if (error.body.retryAfter) response.headers.set("Retry-After", String(error.body.retryAfter));
        return response;
      }
      console.error("Permintaan autentikasi atau administrasi gagal.");
      return json({ error: "INTERNAL_ERROR" }, 500);
    }
  };
}

export async function input<T extends z.ZodType>(request: Request, schema: T, maxBytes = 16_384): Promise<z.output<T>> {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json" || !request.body) {
    throw new AuthError(400, { error: "INVALID_INPUT" });
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let source = "";
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new AuthError(413, { error: "INPUT_TOO_LARGE" });
      }
      source += decoder.decode(value, { stream: true });
    }
    const validated = schema.safeParse(JSON.parse(source + decoder.decode()));
    if (validated.success) return validated.data;
  } catch (error) {
    if (error instanceof AuthError) throw error;
  } finally {
    reader.releaseLock();
  }
  throw new AuthError(400, { error: "INVALID_INPUT" });
}

export function validateOrigin(request: Request) {
  const expected = URL.parse(process.env.APP_URL ?? "")?.origin;
  const origin = request.headers.get("origin");
  const source = origin ?? URL.parse(request.headers.get("referer") ?? "")?.origin;
  if (!expected || source !== expected) throw new AuthError(403, { error: "INVALID_ORIGIN" });
}

export function clientIpHash(headers: Headers) {
  const forwarded = process.env.AUTH_TRUST_CLOUDFLARE === "true"
    ? headers.get("cf-connecting-ip")
    : process.env.AUTH_TRUST_FORWARDED_FOR === "true"
      ? headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()
      : null;
  const ip = forwarded && isIP(forwarded) ? forwarded : "unknown";
  return privateDigest(`ip:${ip}`);
}

export function details(request: Request) {
  return { ipHash: clientIpHash(request.headers), userAgent: request.headers.get("user-agent")?.slice(0, 512) ?? null };
}

export const sessionToken = (request: Request) => readSessionCookie(request.headers);

export function parseId(value: string, schema: z.ZodType<string>) {
  const id = schema.safeParse(value);
  if (!id.success) throw new AuthError(400, { error: "INVALID_INPUT" });
  return id.data;
}

export function query<T extends z.ZodType>(request: Request, schema: T): z.output<T> {
  const result = schema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!result.success) throw new AuthError(400, { error: "INVALID_INPUT" });
  return result.data;
}
