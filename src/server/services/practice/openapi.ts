import "server-only";
import { z } from "zod";
import { STATUS_CODES } from "node:http";
import { base, endpoints, parameters, statuses } from "@/lib/practice/endpoints";
import { cartAdd, cartPatch, checkoutInput, loginInput, paymentInput, productInput, productReplace, productPatch, registerInput } from "@/lib/practice/schemas";
import { practiceCookie } from "./session-cookie";

const bodies: Record<string,z.ZodType> = {
  "POST /auth/login": loginInput, "POST /auth/register": registerInput,
  "POST /products": productInput, "PUT /products/{id}": productReplace, "PATCH /products/{id}": productPatch,
  "POST /cart/items": cartAdd, "PATCH /cart/items/{id}": cartPatch,
  "POST /checkout": checkoutInput, "POST /payments/simulate": paymentInput,
};
export function practiceSpec() {
  const paths: Record<string,Record<string,unknown>> = {};
  for (const e of endpoints) {
    const body = bodies[e.method + " " + e.path];
    const first = e.scenarios[0];
    const data = { type: "object", required: e.fields.split(" ") };
    const pagination = { type: "object", required: ["limit","offset","total"],
      properties: { limit: { type: "integer" }, offset: { type: "integer" }, total: { type: "integer" } } };
    (paths[base + e.path] ??= {})[e.method.toLowerCase()] = {
      tags: [e.tag], summary: e.title.split("|")[0], description: e.why.split("|")[0],
      security: e.public ? [] : [{ bearerAuth: [] }, { labCookie: [] }],
      parameters: parameters(e).map(p => ({ ...p, example: first.params?.[p.name] ? Number(first.params[p.name]) : p.required ? 1 : undefined })),
      requestBody: body && { required: true, content: { "application/json": {
        schema: z.toJSONSchema(body, { io: "input" }), example: e.tag === "Auth" ? undefined : first.body,
      } } },
      responses: Object.fromEntries(statuses(e).map(status => [status, {
        description: status === 403 && e.path === "/products/{id}" ? "SEED_PRODUCT_READONLY / INVALID_ORIGIN" : STATUS_CODES[status],
        headers: e.method === "HEAD" ? {
          "Cache-Control": { schema: { type: "string", example: "no-store" } },
          "Content-Type": { schema: { type: "string", example: "application/json" } },
          ...(status===200 && { [e.list ? "X-Total-Count" : "X-Resource-Id"]: { schema: { type: "integer" } } }),
        } : undefined,
        content: e.method === "HEAD" ? undefined : { "application/json": { schema: {
          type: "object", required: ["success","data","error","meta"],
          properties: status >= 400 ? {
            success: { const: false }, data: { type: "null" }, meta: { type: "null" },
            error: { type: "object", required: ["code","message","details"] },
          } : { success: { const: true }, data: e.list ? { type: "array", items: data } : data,
            meta: e.list ? pagination : { type: "null" }, error: { type: "null" } },
        } } },
      }])),
    };
  }
  return { openapi: "3.1.0", info: { title: "Learn with Riko · Practice Lab", version: "1.0.0" },
    servers: [{ url: process.env.APP_URL ? new URL(process.env.APP_URL).origin : "/" }],
    components: { securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" },
      labCookie: { type: "apiKey", in: "cookie", name: practiceCookie } } }, paths };
}
