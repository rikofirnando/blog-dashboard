import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join, posix } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { openPromise, type Entry, type ZipFile } from "yauzl";

const limits = { bytes: 1_000_000_000, entries: 5000, ratio: 100, depth: 2 };
export class ArchiveError extends Error {}

export function validateEntry(name: string, mode: number) {
  const components = name.replace(/\/$/, "").split("/");
  if (!name || name.length > 1024 || posix.isAbsolute(name) || /^[a-z]:/i.test(name) || /[\\\u0000-\u001f]/u.test(name) ||
    components.some((part) => !part || part === "." || part === "..") ||
    ![0, 0o100000, 0o040000].includes(mode & 0o170000)) throw new ArchiveError("ZIP_UNSAFE_ENTRY");
  if ((mode & 0o170000) === 0o040000 && !name.endsWith("/")) throw new ArchiveError("ZIP_UNSAFE_ENTRY");
}

function nextEntry(zip: ZipFile) {
  return new Promise<Entry | undefined>((resolve, reject) => {
    const cleanup = () => { zip.off("entry", onEntry); zip.off("end", onEnd); zip.off("error", onError); };
    const onEntry = (entry: Entry) => { cleanup(); resolve(entry); };
    const onEnd = () => { cleanup(); resolve(undefined); };
    const onError = (error: Error) => { cleanup(); reject(error); };
    zip.once("entry", onEntry);
    zip.once("end", onEnd);
    zip.once("error", onError);
    zip.readEntry();
  });
}

export const notionArchivePrefix = (name: string, index: number) => `${index + 1}-${name}/`;

export type Extracted = { root: string; files: Map<string, { file: string; size: number; digest: string }>; failed: { file: string; message: string }[] };

export async function extractNotion(archives: string[], workspace: string, independentNames?: string[]): Promise<Extracted> {
  await mkdir(workspace, { recursive: true, mode: 0o700 });
  const root = await mkdtemp(join(workspace, "notion-"));
  const files: Extracted["files"] = new Map();
  const failed: Extracted["failed"] = [];
  let count = 0;
  let declared = 0;
  let actual = 0;

  async function unpack(archive: string, prefix: string, depth: number) {
    if (depth > limits.depth) throw new ArchiveError("ZIP_NESTING_LIMIT");
    const zip = await openPromise(archive, { lazyEntries: true, strictFileNames: true, validateEntrySizes: true, autoClose: false });
    try {
      let entry;
      while ((entry = await nextEntry(zip))) {
        if (++count > limits.entries) throw new ArchiveError("ZIP_ENTRY_LIMIT");
        validateEntry(entry.fileName, entry.externalFileAttributes >>> 16);
        if (entry.fileName.endsWith("/")) continue;
        declared += entry.uncompressedSize;
        if (declared > limits.bytes) throw new ArchiveError("ZIP_SIZE_LIMIT");
        if (entry.uncompressedSize > entry.compressedSize * limits.ratio) throw new ArchiveError("ZIP_RATIO_LIMIT");
        const virtual = prefix + entry.fileName;
        // ZIP names are logical keys only. On disk each entry uses a worker-generated name.
        const target = join(root, String(count));
        const digest = createHash("sha256");
        const read = await zip.openReadStreamPromise(entry);
        await pipeline(read, new Transform({
          transform(chunk: Buffer, _encoding, callback) {
            actual += chunk.length;
            if (actual > limits.bytes) callback(new ArchiveError("ZIP_SIZE_LIMIT"));
            else { digest.update(chunk); callback(null, chunk); }
          },
        }), createWriteStream(target, { flags: "wx", mode: 0o600 }));

        if (/\.zip$/i.test(virtual)) {
          const folder = posix.dirname(virtual);
          await unpack(target, folder === "." ? "" : folder + "/", depth + 1);
          await rm(target, { force: true });
        } else {
          const checksum = digest.digest("hex");
          const previous = files.get(virtual);
          if (previous) {
            if (previous.size !== entry.uncompressedSize || previous.digest !== checksum) {
              throw new ArchiveError("ZIP_DUPLICATE_PATH");
            }
            await rm(target, { force: true });
          } else {
            files.set(virtual, { file: target, size: entry.uncompressedSize, digest: checksum });
          }
        }
      }
    } finally { zip.close(); }
  }

  function archiveError(error: unknown) {
    if (error instanceof ArchiveError) return error;
    if (error instanceof Error && /relative path|absolute path|invalid characters|invalid file name/i.test(error.message)) {
      return new ArchiveError("ZIP_UNSAFE_ENTRY");
    }
    if (error instanceof Error && "code" in error && ["EIO", "ENOSPC", "EACCES", "EMFILE"].includes(String(error.code))) throw error;
    return new ArchiveError("ZIP_INVALID");
  }

  try {
    for (const [index, archive] of archives.entries()) {
      const name = independentNames?.[index];
      const prefix = name ? notionArchivePrefix(name, index) : "";
      try { await unpack(archive, prefix, 0); }
      catch (error) {
        const failure = archiveError(error);
        if (!name || ["ZIP_ENTRY_LIMIT", "ZIP_SIZE_LIMIT"].includes(failure.message)) throw failure;
        for (const path of files.keys()) if (path.startsWith(prefix)) files.delete(path);
        failed.push({ file: name, message: failure.message });
      }
    }
    return { root, files, failed };
  } catch (error) {
    await rm(root, { recursive: true, force: true });
    throw error;
  }
}
