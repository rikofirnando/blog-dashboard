import { randomUUID } from "node:crypto";
import { mkdir, open } from "node:fs/promises";
import { join } from "node:path";
import { FileStore } from "@tus/file-store";
import { Server } from "@tus/server";
import { tusLength, tusUploadKey, uploadLimit } from "../../lib/media-input";
import { isNotionArchive, notionFileName, notionPageLimit } from "../../lib/notion-input";
import { notionIncoming } from "../notion/storage";
import { AuthError } from "../auth/errors";
import { sessionToken, validateOrigin } from "../auth/http";
import { requirePermission } from "../auth/session";

const path = "/api/admin/import/notion/uploads";
const servers = new Map<string, Server>();
const unavailable = () => new AuthError(404, { error: "NOTION_UPLOAD_NOT_FOUND" });

function serverForStorage() {
  const directory = notionIncoming();
  const existing = servers.get(directory);
  if (existing) return existing;
  const server = new Server({
    path, datastore: new FileStore({ directory, expirationPeriodInMilliseconds: 86_400_000 }),
    relativeLocation: true, maxSize: uploadLimit, disableTerminationForFinishedUploads: true,
    allowedOrigins: (origin) => origin === new URL(process.env.APP_URL ?? "").origin,
    namingFunction: async (request) => (await requirePermission("notion:import", sessionToken(request))).id + "--" + randomUUID(),
    onUploadCreate: async (_request, upload) => {
      const metadata: Record<string, string | null> = {};
      const size = tusLength.safeParse(upload.size);
      if (!size.success) throw { status_code: 400, body: "Upload-Length tidak valid." };
      const name = upload.metadata?.filename;
      if (name) {
        const parsed = notionFileName.safeParse(name);
        if (!parsed.success) throw { status_code: 400, body: "Gunakan file ZIP, Markdown, atau HTML." };
        if (!isNotionArchive(parsed.data) && size.data > notionPageLimit) {
          throw { status_code: 413, body: "Halaman Notion melampaui batas 1 MB." };
        }
        metadata.filename = parsed.data;
      }
      return { metadata };
    },
  });
  servers.set(directory, server);
  return server;
}

function checkOwner(key: string, ownerId: string) {
  if (!tusUploadKey.safeParse(key).success || !key.startsWith(ownerId + "--")) throw unavailable();
}

export async function handleNotionTus(request: Request, parts: string[] = []) {
  const actor = await requirePermission("notion:import", sessionToken(request));
  if (["POST", "PATCH", "DELETE"].includes(request.method)) validateOrigin(request);
  const collection = request.method === "POST" || request.method === "OPTIONS";
  if (parts.length !== (collection ? 0 : 1)) throw unavailable();
  if (parts[0]) checkOwner(parts[0], actor.id);
  await mkdir(notionIncoming(), { recursive: true, mode: 0o700 });
  const response = await serverForStorage().handleWeb(request);
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, headers });
}

export async function finishedNotionUpload(key: string, owner: string, separateArchives: boolean) {
  checkOwner(key, owner);
  const upload = await serverForStorage().datastore.getUpload(key).catch(() => undefined);
  if (!upload) throw unavailable();
  if (!tusLength.safeParse(upload.size).success || upload.offset !== upload.size) {
    throw new AuthError(409, { error: "NOTION_UPLOAD_INCOMPLETE" });
  }
  const path = join(/*turbopackIgnore: true*/ notionIncoming(), key);
  const name = upload.metadata?.filename ?? "Export Notion.zip";
  if (isNotionArchive(name) && !separateArchives) {
    const handle = await open(path, "r");
    try {
      const { bytesRead, buffer } = await handle.read(Buffer.alloc(4), 0, 4, 0);
      if (bytesRead !== 4 || !["504b0304", "504b0506"].includes(buffer.toString("hex"))) {
        throw new AuthError(415, { error: "NOTION_ZIP_REQUIRED" });
      }
    } finally { await handle.close(); }
  }
  return { path, name };
}
