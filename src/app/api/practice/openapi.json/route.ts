import { practiceSpec } from "@/server/services/practice/openapi";

export const runtime = "nodejs";

export function GET() {
  return Response.json(practiceSpec(), { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
