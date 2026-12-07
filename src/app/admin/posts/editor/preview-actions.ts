"use server";

import { previewId, previewInput } from "@/lib/preview-input";
import { editorPreview, issuePreview } from "@/server/services/preview";
import { adminToken } from "../../workspace";

export async function renderPreview(input: string) {
  return editorPreview(await adminToken(), previewInput.parse(JSON.parse(input)));
}

export async function createPreviewLink(id: unknown) {
  return issuePreview(await adminToken(), previewId.parse(id));
}
