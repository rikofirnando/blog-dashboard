import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { finalPath } from "../../worker/storage";
import { publishedAsset } from "./media";

function rangeFor(value: string, size: number) {
  const range = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!range || (!range[1] && !range[2]) || size <= 0) return;
  if (!range[1]) {
    const suffix = Number(range[2]);
    return Number.isSafeInteger(suffix) && suffix > 0
      ? { start: Math.max(0, size - suffix), end: size - 1 } : undefined;
  }
  const start = Number(range[1]);
  const end = range[2] ? Number(range[2]) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || start > end) return;
  return { start, end: Math.min(end, size - 1) };
}

export async function deliverAsset(request: Request, relative: string) {
  const mime = await publishedAsset(relative);
  if (!mime) return new Response(null, { status: 404 });
  const file = finalPath(relative);
  const metadata = await stat(file).catch(() => undefined);
  if (!metadata?.isFile()) return new Response(null, { status: 404 });
  const headers = new Headers({
    "Content-Type": mime, "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=31536000, immutable", "Accept-Ranges": "bytes",
    "Content-Length": String(metadata.size),
  });
  const query = new URL(request.url).searchParams;
  const isPdf = mime === "application/pdf" && relative.endsWith(".pdf");
  if (isPdf && query.get("download") !== "1") {
    headers.set("Content-Disposition", "inline");
    headers.set("Content-Security-Policy", "frame-ancestors 'self'; base-uri 'none'");
  } else if (!/^(image|video|audio)\//.test(mime)) {
    headers.set("Content-Disposition", `attachment; filename="attachment.${relative.split(".").at(-1)}"`);
    headers.set("Content-Security-Policy", "sandbox");
  }
  const requested = request.headers.get("Range");
  const range = requested ? rangeFor(requested, metadata.size) : undefined;
  if (requested && !range) {
    headers.set("Content-Range", "bytes */" + metadata.size);
    headers.delete("Content-Length");
    headers.set("Cache-Control", "no-store");
    return new Response(null, { status: 416, headers });
  }
  if (range) {
    headers.set("Content-Range", `bytes ${range.start}-${range.end}/${metadata.size}`);
    headers.set("Content-Length", String(range.end - range.start + 1));
  }
  const body = request.method === "HEAD" ? null : Readable.toWeb(createReadStream(file, range)) as ReadableStream<Uint8Array>;
  return new Response(body, { status: range ? 206 : 200, headers });
}
