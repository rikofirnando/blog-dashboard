import type { NextRequest } from "next/server";
import { practiceHttp } from "@/server/services/practice/http";

export const runtime = "nodejs";

async function handle(request: NextRequest, { params }: { params: Promise<{ path?: string[] }> }) {
  return practiceHttp(request, (await params).path ?? []);
}

export { handle as GET, handle as HEAD, handle as POST, handle as PATCH, handle as DELETE, handle as OPTIONS, handle as PUT };
