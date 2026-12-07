import { api } from "@/server/auth/http";
import { handleNotionTus } from "@/server/services/notion-uploads";

const handle = api<{ params: Promise<{ upload?: string[] }> }>(
  async (request, { params }) => handleNotionTus(request, (await params).upload),
);
export const OPTIONS = handle;
export const POST = handle;
export const HEAD = handle;
export const PATCH = handle;
export const DELETE = handle;
