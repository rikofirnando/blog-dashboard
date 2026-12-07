import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import convert from "heic-convert";
import { encode } from "blurhash";
import { getDb } from "../db/client";
import { media } from "../db/schema";
import { AuthError } from "../server/auth/errors";
import { securityTransaction } from "../server/services/security";
import { classify, cleanSvg, finalPath, imageMetadata, prepareStorage, removeStage, sharpInput, stagePath, stagingRoot, type AppImage } from "./storage";

const command = promisify(execFile);
type MediaRow = typeof media.$inferSelect;

function withSuffix(relative: string, suffix: string, ext = "webp") {
  return relative.replace(/\.[a-z0-9]+$/, "-" + suffix + "." + ext);
}

async function processImage(row: MediaRow, source: string, output: string) {
  let input: AppImage = source;
  if (/^image\/hei/.test(row.mimeType)) {
    // Check image dimensions before allocating the HEIC decode buffer.
    const { width, height } = await imageMetadata(source);
    if (!width || !height || width * height > sharpInput.limitInputPixels) {
      throw new AuthError(415, { error: "IMAGE_PIXEL_LIMIT" });
    }
    input = Buffer.from(await convert({ buffer: await readFile(source), format: "JPEG", quality: 0.95 }));
  } else if (row.mimeType === "image/svg+xml") {
    input = cleanSvg(await readFile(source));
  }
  const make = (width: number) => sharp(input, sharpInput)
    .autoOrient().resize({ width, withoutEnlargement: true }).webp({ quality: 82 });
  const main = await make(2560).toFile(path.join(output, "original.webp"));
  const variants: Record<string, string> = { original: row.storagePath };
  const files: [string, string][] = [["original.webp", row.storagePath]];
  for (const width of [480, 960, 1600]) {
    if (main.width <= width) {
      variants[width] = row.storagePath;
      continue;
    }
    const name = width + ".webp";
    await make(width).toFile(path.join(output, name));
    const relative = withSuffix(row.storagePath, String(width));
    files.push([name, relative]);
    variants[width] = relative;
  }
  const { data, info } = await sharp(path.join(output, "original.webp")).resize({ width: 32, height: 32, fit: "inside" })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return {
    files, fields: {
      mimeType: "image/webp",
      width: main.width, height: main.height,
      blurhash: encode(new Uint8ClampedArray(data), info.width, info.height, 4, 3),
      variants,
    },
  };
}

async function processVideo(row: MediaRow, source: string, output: string) {
  await copyFile(source, path.join(output, "video"));
  const files: [string, string][] = [["video", row.storagePath]];
  const rawPoster = path.join(output, "frame.png");
  let posterPath: string | null = null;
  try {
    await command("ffmpeg", [
      "-nostdin", "-hide_banner", "-loglevel", "error", "-protocol_whitelist", "file,pipe",
      "-threads", "1", "-i", source, "-vf", "scale='min(960,iw)':-2", "-frames:v", "1", "-threads", "1", rawPoster,
    ], { timeout: 20_000, maxBuffer: 262_144 });
    await sharp(rawPoster, sharpInput).webp().toFile(path.join(output, "poster.webp"));
    posterPath = withSuffix(row.storagePath, "poster");
    files.push(["poster.webp", posterPath]);
  } catch {
    // Playback remains available without a poster or an ffmpeg installation.
  }
  let dimensions: { width?: number; height?: number } = {};
  try {
    const { stdout } = await command("ffprobe", [
      "-v", "error", "-protocol_whitelist", "file,pipe", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", source,
    ], { timeout: 15_000, maxBuffer: 65536 });
    const stream = JSON.parse(stdout).streams?.[0];
    if (Number.isInteger(stream?.width) && Number.isInteger(stream?.height) && stream.width > 0 && stream.height > 0) {
      dimensions = { width: stream.width, height: stream.height };
    }
  } catch {
    // Grid also reads metadata in the browser when video probing is unavailable.
  }
  return { files, fields: { posterPath, ...dimensions } };
}

export async function processMedia(id: string, finalAttempt = false) {
  const [row] = await getDb().select().from(media).where(eq(media.id, id));
  if (row?.status === "ready" && row.uploadKey) {
    await removeStage(row.uploadKey);
    await getDb().update(media).set({ uploadKey: null }).where(eq(media.id, id));
    return;
  }
  if (row?.status !== "pending" || !row.uploadKey) return;
  const source = stagePath(row.uploadKey);
  let output: string | undefined;
  try {
    await prepareStorage();
    const working = await mkdtemp(path.join(stagingRoot(), ".work-"));
    output = working;
    const actual = await classify(source, Number(row.sizeBytes), row.mimeType === "image/svg+xml", row.source === "notion-import", row.storagePath);
    if (actual.mime !== row.mimeType || actual.kind !== row.kind) throw new AuthError(415, { error: "MEDIA_TYPE_CHANGED" });
    const processed = row.kind === "image"
      ? await processImage(row, source, working)
      : row.kind === "video" ? await processVideo(row, source, working) : {
        files: await copyFile(source, path.join(working, "attachment")).then(() => [["attachment", row.storagePath]] as [string, string][]),
        fields: {},
      };

    await securityTransaction(async (tx) => {
      const [pending] = await tx.select({ id: media.id }).from(media).where(and(eq(media.id, id), eq(media.status, "pending")));
      if (!pending) return;
      for (const [name, relative] of processed.files) {
        const target = finalPath(relative);
        await mkdir(path.dirname(target), { recursive: true });
        await rename(path.join(working, name), target);
      }
      await tx.update(media).set({ status: "ready", ...processed.fields }).where(eq(media.id, id));
    });
    await removeStage(row.uploadKey);
    await getDb().update(media).set({ uploadKey: null }).where(eq(media.id, id));
  } catch (error) {
    if (error instanceof AuthError || finalAttempt) {
      await getDb().update(media).set({ status: "failed" }).where(and(eq(media.id, id), eq(media.status, "pending")));
      await removeStage(row.uploadKey);
      await getDb().update(media).set({ uploadKey: null }).where(eq(media.id, id));
    } else {
      throw error;
    }
  } finally {
    if (output) await rm(output, { recursive: true, force: true });
  }
}

export async function removeMediaFiles(paths: string[], uploadKey?: string | null) {
  for (const relative of new Set(paths)) await rm(finalPath(relative), { force: true });
  if (uploadKey) await removeStage(uploadKey);
}
