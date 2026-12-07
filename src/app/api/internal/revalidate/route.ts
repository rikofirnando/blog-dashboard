import { createHash, timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { purgeInput } from "@/lib/public-input";
import { api, input } from "@/server/auth/http";

const hash = (value: string) => createHash("sha256").update(value).digest();
export const POST = api(async (request) => {
  const key = process.env.PUBLIC_REVALIDATE_SECRET;
  if (!key || key.length < 32 || !timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash("Bearer " + key))) {
    return new Response(null, { status: 404 });
  }
  const { paths } = await input(request, purgeInput, 131_072);
  revalidateTag("public-blog", { expire: 0 });
  for (const path of new Set(paths.map((url) => url.split("?")[0]))) revalidatePath(path);
  return new Response(null, { status: 204 });
});
