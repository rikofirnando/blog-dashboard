import "server-only";
import type { NextRequest } from "next/server";
import type { z } from "zod";
import { cartAdd, cartPatch, checkoutInput, idParam, loginInput, orderQuery, paymentInput, productInput, productReplace, productPatch, productQuery, registerInput, type PaginationMeta } from "@/lib/practice/schemas";
import { cleanExpiredPracticeData, login, logout, rateLimit, register, sessionProfile } from "./auth";
import { missing, PracticeError, unauthorized } from "./errors";
import { createProduct, deleteProduct, getProduct, listProducts, updateProduct } from "./products";
import { addCartItem, checkout, deleteCartItem, getCart, getOrder, listOrders, simulatePayment, updateCartItem } from "./shop";
import { ensurePracticeEnabled, resetWorkspace } from "./workspace";
import { practiceCookie, setPracticeSession } from "./session-cookie";

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
function success(data: unknown, status = 200, meta: PaginationMeta | null = null) {
  return Response.json({ success: true, data, error: null, meta }, { status, headers });
}

function validated<T extends z.ZodType>(schema: T, raw: unknown): z.output<T> {
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  const details = Object.create(null) as Record<string, string[]>;
  for (const issue of result.error.issues) {
    const field = issue.path.join(".") || "_root";
    (details[field] ??= []).push(issue.message);
  }
  throw new PracticeError(400, "VALIDATION_ERROR", "Periksa parameter yang dikirim.", details);
}

function malformed() {
  return new PracticeError(400, "VALIDATION_ERROR", "Kirim badan JSON yang valid dengan ukuran maksimal 16 KB.", {
    _body: ["Kirim JSON yang valid."],
  });
}

async function body<T extends z.ZodType>(request: Request, schema: T) {
  const reader = request.body?.getReader();
  if (!reader) throw malformed();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let source = "";
  let size = 0;
  let raw: unknown;
  try {
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      await reader.cancel();
      throw malformed();
    }
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16_384) {
        await reader.cancel();
        throw malformed();
      }
      source += decoder.decode(value, { stream: true });
    }
    raw = JSON.parse(source + decoder.decode());
  } catch {
    throw malformed();
  } finally {
    reader.releaseLock();
  }
  return validated(schema, raw);
}

function validOrigin(request: NextRequest) {
  const configured = process.env.APP_URL;
  return request.headers.get("origin") === (configured ? new URL(configured).origin : request.nextUrl.origin);
}

const invalidOrigin = () => new PracticeError(403, "INVALID_ORIGIN", "Origin permintaan cookie harus sama dengan situs.");
const routeId = (raw?: string) => {
  const result = idParam.safeParse(raw);
  if (!result.success) throw new PracticeError(400, "VALIDATION_ERROR", "ID harus berupa bilangan bulat positif.", { id: ["ID tidak valid."] });
  return result.data;
};
const query = (request: NextRequest) => Object.fromEntries(request.nextUrl.searchParams);
type Handler = (context: {
  request: NextRequest; rawId?: string; workspaceId: number; token?: string;
  profile?: Awaited<ReturnType<typeof sessionProfile>>;
}) => Promise<Response>;
type Endpoint = { handler: Handler; public?: true; credentials?: true };
const endpoints: Record<string, Endpoint> = {
  "POST auth/register": { public: true, credentials: true, handler: async ({ request }) => {
    await rateLimit("register", request.headers);
    return success(await register(await body(request, registerInput)), 201);
  } },
  "POST auth/login": { public: true, credentials: true, handler: async ({ request }) => {
    await rateLimit("login", request.headers);
    const result = await login(await body(request, loginInput));
    const response = success(result);
    if (validOrigin(request)) setPracticeSession(response.headers, result.access_token);
    return response;
  } },
  "GET auth/me": { handler: async ({ profile }) => success(profile) },
  "POST auth/logout": { handler: async ({ request, token }) => {
    const response = success(await logout(token!));
    if (!request.headers.has("authorization")) setPracticeSession(response.headers);
    return response;
  } },
  "GET products": { public: true, handler: async ({ request, profile }) => {
    const result = await listProducts(validated(productQuery, query(request)), profile?.workspaceId);
    const response = success(result.rows, 200, result.meta);
    response.headers.set("X-Total-Count", String(result.meta.total));
    return response;
  } },
  "GET products/:id": { public: true, handler: async ({ rawId, profile }) => {
    const product = await getProduct(routeId(rawId), profile?.workspaceId);
    const response = success(product);
    response.headers.set("X-Resource-Id", String(product.id));
    return response;
  } },
  "PUT products/:id": { handler: async ({ request, rawId, workspaceId }) => success(await updateProduct(workspaceId, routeId(rawId), await body(request, productReplace))) },
  "POST products": { handler: async ({ request, workspaceId }) => success(await createProduct(workspaceId, await body(request, productInput)), 201) },
  "PATCH products/:id": { handler: async ({ request, rawId, workspaceId }) => success(await updateProduct(workspaceId, routeId(rawId), await body(request, productPatch))) },
  "DELETE products/:id": { handler: async ({ rawId, workspaceId }) => success(await deleteProduct(workspaceId, routeId(rawId))) },
  "GET cart": { handler: async ({ workspaceId }) => success(await getCart(workspaceId)) },
  "POST cart/items": { handler: async ({ request, workspaceId }) => {
    const result = await addCartItem(workspaceId, await body(request, cartAdd));
    return success(result.item, result.created ? 201 : 200);
  } },
  "PATCH cart/items/:id": { handler: async ({ request, rawId, workspaceId }) => success(await updateCartItem(workspaceId, routeId(rawId), await body(request, cartPatch))) },
  "DELETE cart/items/:id": { handler: async ({ rawId, workspaceId }) => success(await deleteCartItem(workspaceId, routeId(rawId))) },
  "POST checkout": { handler: async ({ request, workspaceId }) => success(await checkout(workspaceId, await body(request, checkoutInput)), 201) },
  "POST payments/simulate": { handler: async ({ request, workspaceId }) => success(await simulatePayment(workspaceId, await body(request, paymentInput))) },
  "GET orders": { handler: async ({ request, workspaceId }) => {
    const result = await listOrders(workspaceId, validated(orderQuery, query(request)));
    return success(result.rows, 200, result.meta);
  } },
  "GET orders/:id": { handler: async ({ rawId, workspaceId }) => success(await getOrder(workspaceId, routeId(rawId))) },
  "POST workspace/reset": { handler: async ({ workspaceId }) => success(await resetWorkspace(workspaceId)) },
};

export async function practiceHttp(request: NextRequest, path: string[]) {
  const method = request.method === "HEAD" ? "GET" : request.method;
  const exact = endpoints[method + " " + path.join("/")];
  const endpoint = exact ?? endpoints[method + " " + [...path.slice(0, -1), ":id"].join("/")];
  try {
    if (!endpoint) throw missing();
    await ensurePracticeEnabled();
    if (!endpoint.credentials) await rateLimit(method === "GET" ? "read" : "write", request.headers);
    if (Math.random() < 0.01) await cleanExpiredPracticeData();
    const authorization = request.headers.get("authorization");
    const cookie = request.cookies.get(practiceCookie)?.value;
    const token = authorization === null ? cookie : /^Bearer ([a-f\d]{64})$/i.exec(authorization)?.[1];
    if (method !== "GET" && ((endpoint.credentials && request.headers.has("origin")) || (cookie && authorization === null))
      && !validOrigin(request)) throw invalidOrigin();
    const profile = endpoint.credentials ? undefined : await sessionProfile(token);
    if (!endpoint.public && !profile) throw unauthorized();
    const response = await endpoint.handler({ request, rawId: exact ? undefined : path.at(-1), workspaceId: profile?.workspaceId ?? 0, token, profile });
    return request.method === "HEAD" ? new Response(null, response) : response;
  } catch (error) {
    const exception = error instanceof PracticeError ? error : new PracticeError(500, "INTERNAL_ERROR", "Permintaan lab gagal diproses.");
    if (!(error instanceof PracticeError)) console.error("Permintaan lab gagal diproses.");
    const response = Response.json({ success: false, data: null, error: {
      code: exception.code, message: exception.message, details: exception.details,
    }, meta: null }, { status: exception.status, headers });
    if (exception.retryAfter) response.headers.set("Retry-After", String(exception.retryAfter));
    return request.method === "HEAD" ? new Response(null, response) : response;
  }
}
