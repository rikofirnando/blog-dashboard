import { api } from "@/server/auth/http";
import { handleTus } from "@/server/services/tus-uploads";

const handle = api<{ params: Promise<{ upload?: string[] }> }>(
  async (request, { params }) => handleTus(request, (await params).upload),
);
export const OPTIONS = handle;
export const POST = handle;
export const HEAD = handle;
export const PATCH = handle;
export const DELETE = handle;
