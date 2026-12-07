"use server";
import { headers } from "next/headers";
import { editorLookupInput, translationInput } from "@/lib/admin-input";
import { slug } from "@/lib/article-input";
import { AuthError } from "@/server/auth/errors";
import { details, validateOrigin } from "@/server/auth/http";
import { requireSession } from "@/server/auth/session";
import { checkPermalink, linkTranslations } from "@/server/services/posts";
import { adminToken } from "../workspace";

export async function verifyPermalink(permalink: string, postId?: string) {
  const input = editorLookupInput.safeParse({ permalink, postId });
  if (!input.success || !slug.safeParse(input.data.permalink).success) return "invalid";
  await requireSession(await adminToken());
  return await checkPermalink(permalink, postId) ? "available" : "used";
}

export async function connectTranslation(id: string, otherId: string, version: number) {
  try {
    const request = new Request(process.env.APP_URL!, { headers: await headers() });
    validateOrigin(request);
    const input = translationInput.safeParse({ id, otherId, version });
    if (!input.success) return { error: "Data terjemahan tidak valid." };
    const row = await linkTranslations(await adminToken(), input.data, details(request));
    return { version: row.version, translationGroupId: row.translationGroupId };
  } catch (error) {
    if (!(error instanceof AuthError)) throw error;
    return { error: {
      VERSION_CONFLICT: "Versi artikel berubah. Muat ulang sebelum menautkan.",
      TRANSLATION_LANGUAGE: "Pilih artikel bahasa lain yang belum dihapus.",
      TRANSLATION_EXISTS: "Pasangan sudah berada di grup terjemahan lain.",
      FORBIDDEN: "Anda harus memiliki izin mengedit kedua artikel.",
    }[error.body.error] ?? "Terjemahan tidak dapat ditautkan." };
  }
}
