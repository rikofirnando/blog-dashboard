export const audioFileAccept = ".mp3,.wav,.ogg,.m4a,.aac,.flac";

const assetId = "[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}";
const datedDirectory = "\\d{4}/(?:0[1-9]|1[0-2])";
const imageFormats = ["jpg", "jpeg", "png", "webp", "gif", "svg", "avif", "heic", "heif"];
const imageExtensions = imageFormats.join("|");
export const imageFileAccept = imageFormats.map((format) => "." + format).join(",");
export const videoFormats = { "video/mp4": "mp4", "video/webm": "webm", "video/ogg": "ogg", "video/quicktime": "mov", "video/matroska": "mkv" } as const;
export const documentFormats = {
  pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain", md: "text/markdown", csv: "text/csv", zip: "application/zip",
} as const;
const videoExtensions = Object.values(videoFormats).join("|");
const documentExtensions = Object.keys(documentFormats).join("|");
export const videoFileAccept = Object.values(videoFormats).map((extension) => "." + extension).join(",");
export const documentFileAccept = Object.keys(documentFormats).map((extension) => "." + extension).join(",");
const legacyAsset = `(?:${datedDirectory}|notion-import/[a-f0-9-]{36})/${assetId}(?:-(?:480|960|1600|poster))?\\.(?:webp|${videoExtensions}|${documentExtensions}|mp3|wav|m4a|aac|flac)`;
const timestamp = "\\d{4}-\\d{2}-\\d{2}_\\d{2}-\\d{2}-\\d{2}(?:_\\d+)?";
const uploadedImage = `${datedDirectory}/${assetId}/image_${timestamp}(?:\\.(?:${imageExtensions})|-(?:480|960|1600)\\.webp)`;
const uploadedVideo = `${datedDirectory}/${assetId}/video_${timestamp}(?:\\.(?:${videoExtensions})|-poster\\.webp)`;
export const imageUploadExtension = new RegExp(`^(?:${imageExtensions})$`);
export const mediaAssetPattern = new RegExp(`^(?:${legacyAsset}|${uploadedImage}|${uploadedVideo})$`);

export function mediaUrl(path: string) {
  return mediaAssetPattern.test(path) ? "/uploads/" + path : undefined;
}

export function mediaIdFromPath(path: string) {
  return mediaAssetPattern.test(path) ? path.split("/")[2].slice(0, 36) : undefined;
}
