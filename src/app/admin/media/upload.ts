import { videoFileAccept } from "@/lib/media-path";
import { Upload } from "tus-js-client";
import { ApiError, request } from "../client";

export type MediaAsset = {
  id: string; originalName: string | null; kind: string; status: string; mimeType: string;
  url?: string; posterUrl?: string; durationSec?: string | number | null; width: number | null; height: number | null; sizeBytes: number;
  altText: string | null; orphan: boolean;
};

function uploadVideo(file: File, progress: (value: number) => void) {
  return new Promise<string>((resolve, reject) => {
    let mediaId: string | null = null;
    const upload = new Upload(file, {
      endpoint: "/api/admin/uploads",
      chunkSize: 5_000_000,
      retryDelays: [0, 1000, 3000, 5000],
      metadata: { filename: file.name },
      removeFingerprintOnSuccess: true,
      onAfterResponse: (_request, response) => {
        mediaId = response.getHeader("X-Media-Id") || mediaId;
      },
      onError: reject,
      onProgress: (loaded, total) => progress(total ? Math.floor(loaded / total * 100) : 0),
      onSuccess: () => {
        if (mediaId) resolve(mediaId);
        else if (upload.url) {
          const uploadId = new URL(upload.url, window.location.origin).pathname.split("/").at(-1);
          request<MediaAsset>("/api/admin/media", "POST", { uploadId }).then((asset) => resolve(asset.id), reject);
        } else reject(new Error("Unggahan selesai tanpa ID media."));
      },
    });
    upload.findPreviousUploads().then((previous) => {
      if (previous.length) upload.resumeFromPreviousUpload(previous[0]);
      upload.start();
    }, () => upload.start());
  });
}

async function uploadFile(file: File) {
  const body = new FormData();
  body.set("file", file);
  const result = await fetch("/api/admin/media", { method: "POST", body });
  const asset = await result.json();
  if (!result.ok) throw new ApiError(result.status, asset.error);
  return (asset as MediaAsset).id;
}

export async function uploadAsset(file: File, progress: (value: number) => void) {
  const extension = "." + file.name.split(".").at(-1)?.toLowerCase();
  const video = file.type.startsWith("video/") || (extension !== ".ogg" && videoFileAccept.split(",").includes(extension));
  const id = video ? await uploadVideo(file, progress) : await uploadFile(file);
  progress(100);
  return waitForMedia(id);
}

export async function waitForMedia(id: string) {
  for (let attempt = 0; attempt < 120; attempt++) {
    const asset = await request<MediaAsset>("/api/admin/media/" + id);
    if (asset.status === "ready") return asset;
    if (asset.status === "failed") throw new Error("Worker tidak dapat memproses media ini.");
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("Media masih diproses. Periksa pustaka media.");
}
