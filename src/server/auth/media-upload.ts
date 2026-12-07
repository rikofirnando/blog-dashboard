import { uploadLimit, uploadName } from "../../lib/media-input";
import { AuthError } from "./errors";

const tooLarge = () => new AuthError(413, { error: "UPLOAD_TOO_LARGE" });
const invalid = () => new AuthError(400, { error: "INVALID_UPLOAD" });

// Cap multipart bodies before FormData buffers the file in memory.
function limited(source: ReadableStream<Uint8Array>, max: number) {
  const reader = source.getReader();
  let length = 0;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
          return;
        }
        length += value.byteLength;
        if (length > max) {
          controller.error(tooLarge());
          await reader.cancel();
          return;
        }
        controller.enqueue(value);
      } catch (error) {
        controller.error(error);
      }
    },
    cancel: () => reader.cancel(),
  });
}

export async function directUpload(request: Request) {
  if (!request.body) throw invalid();
  const contentType = request.headers.get("Content-Type") ?? "";
  if (contentType.toLowerCase().startsWith("multipart/form-data;")) {
    const maxBody = Math.min(uploadLimit, 20_000_000) + 65_536;
    if (Number(request.headers.get("Content-Length")) > maxBody) throw tooLarge();
    const form = await new Response(limited(request.body, maxBody), { headers: { "Content-Type": contentType } })
      .formData().catch((error) => { throw error instanceof AuthError ? error : invalid(); });
    const file = form.get("file");
    if (!(file instanceof File) || file.size < 1) throw invalid();
    const filename = uploadName.safeParse(file.name);
    if (!filename.success) throw invalid();
    return { stream: file.stream(), filename: filename.data };
  }
  if (Number(request.headers.get("Content-Length")) > uploadLimit) throw tooLarge();
  const header = request.headers.get("X-Filename");
  const filename = uploadName.optional().safeParse(header ?? undefined);
  if (!filename.success) throw invalid();
  return { stream: request.body, filename: filename.data };
}
