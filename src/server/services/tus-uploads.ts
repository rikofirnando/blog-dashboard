import { randomUUID } from "node:crypto";
import { FileStore } from "@tus/file-store";
import { Server } from "@tus/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db/client";
import { media } from "../../db/schema";
import { tusLength, tusUploadKey, uploadLimit, uploadName } from "../../lib/media-input";
import { prepareStorage, stagingRoot } from "../../worker/storage";
import { AuthError } from "../auth/errors";
import { details, sessionToken, validateOrigin } from "../auth/http";
import { requirePermission } from "../auth/session";
import { mediaDto, registerMedia } from "./media";

const path = "/api/admin/uploads";
const serverByRoot = new Map<string, Server>();
const protocol = "1.0.0";
const badUpload = () => new AuthError(404, { error: "UPLOAD_NOT_FOUND" });

function serverForStorage() {
  const directory = stagingRoot();
  const current = serverByRoot.get(directory);
  if (current) return current;
  const server = new Server({
    path,
    datastore: new FileStore({ directory, expirationPeriodInMilliseconds: 86_400_000 }),
    relativeLocation: true,
    maxSize: uploadLimit,
    disableTerminationForFinishedUploads: true,
    allowedOrigins: (origin) => origin === new URL(process.env.APP_URL ?? "").origin,
    exposedHeaders: ["X-Media-Id"],
    namingFunction: async (request) => {
      const actor = await requirePermission("media:upload", sessionToken(request));
      return actor.id + "--" + randomUUID();
    },
    onUploadCreate: async (_request, upload) => {
      if (!tusLength.safeParse(upload.size).success) throw { status_code: 400, body: "Upload-Length tidak valid." };
      const filename = upload.metadata?.filename;
      if (filename !== undefined && !uploadName.safeParse(filename).success) {
        throw { status_code: 400, body: "Nama file tidak valid." };
      }
      const metadata: Record<string, string | null> = {};
      if (filename) metadata.filename = filename;
      return { metadata };
    },
  });
  serverByRoot.set(directory, server);
  return server;
}

function idForOwner(key: string, owner: string) {
  if (!tusUploadKey.safeParse(key).success || !key.startsWith(owner + "--")) throw badUpload();
  const id = z.uuid().safeParse(key.slice(38));
  if (!id.success) throw badUpload();
  return id.data;
}

async function completed(key: string, owner: string) {
  const id = idForOwner(key, owner);
  const [row] = await getDb().select().from(media).where(and(eq(media.id, id), eq(media.uploaderId, owner)));
  return row;
}

export async function finishTus(request: Request, key: string) {
  const token = sessionToken(request);
  const actor = await requirePermission("media:upload", token);
  const id = idForOwner(key, actor.id);
  const saved = await completed(key, actor.id);
  if (saved) return mediaDto(saved);
  const upload = await serverForStorage().datastore.getUpload(key).catch(() => undefined);
  if (!upload) throw badUpload();
  if (!tusLength.safeParse(upload.size).success || upload.offset !== upload.size) {
    throw new AuthError(409, { error: "UPLOAD_INCOMPLETE" });
  }
  return registerMedia(token, id, key, upload.metadata?.filename ?? undefined, details(request));
}

export async function handleTus(request: Request, parts: string[] = []) {
  const token = sessionToken(request);
  const actor = await requirePermission("media:upload", token);
  const method = request.method;
  if (["POST", "PATCH", "DELETE"].includes(method)) validateOrigin(request);
  const collection = method === "POST" || method === "OPTIONS";
  if (parts.length !== (collection ? 0 : 1)) throw badUpload();
  const key = parts[0];
  if (key) {
    idForOwner(key, actor.id);
    if (request.headers.get("Tus-Resumable") === protocol) {
      const saved = await completed(key, actor.id);
      if (saved) {
        if (method !== "HEAD") return new Response(null, { status: 409, headers: { "Tus-Resumable": protocol } });
        return new Response(null, {
          status: 200, headers: {
            "Cache-Control": "no-store", "Tus-Resumable": protocol, "X-Media-Id": saved.id,
            "Upload-Offset": String(saved.sizeBytes), "Upload-Length": String(saved.sizeBytes),
          },
        });
      }
    }
  }

  await prepareStorage();
  const server = serverForStorage();
  const response = await server.handleWeb(request);
  if (!response.ok || (method !== "POST" && method !== "PATCH")) return response;

  const uploadKey = key ?? response.headers.get("Location")?.split("/").at(-1);
  if (!uploadKey) return response;
  const upload = await server.datastore.getUpload(uploadKey).catch(() => undefined);
  if (!upload || upload.size !== upload.offset) return response;
  try {
    const asset = await finishTus(request, uploadKey);
    const headers = new Headers(response.headers);
    headers.set("X-Media-Id", asset.id);
    headers.set("Cache-Control", "no-store");
    return new Response(null, { status: response.status, headers });
  } catch (error) {
    if (!(error instanceof AuthError)) throw error;
    if ([413, 415].includes(error.status)) await server.datastore.remove(uploadKey);
    return Response.json(error.body, {
      status: error.status, headers: { "Tus-Resumable": protocol, "Cache-Control": "no-store" },
    });
  }
}

export async function sweepTus() {
  await prepareStorage();
  await serverForStorage().cleanUpExpiredUploads();
}
