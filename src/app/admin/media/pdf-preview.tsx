"use client";

import { SkeletonText } from "../ui/skeleton";
import { useEffect, useState } from "react";

export function PdfPreview({ url, name, en }: { url: string; name: string; en: boolean }) {
  const [state, setState] = useState<"checking" | "loading" | "ready" | "unavailable">(
    () => typeof navigator !== "undefined" && navigator.pdfViewerEnabled === false ? "unavailable" : "checking",
  );
  const loading = state === "checking" || state === "loading";

  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setState("unavailable");
    }, 15_000);
    if (state === "checking") {
      void fetch(url, { method: "HEAD", signal: controller.signal }).then((response) => {
        if (controller.signal.aborted) return;
        setState(response.ok && response.headers.get("Content-Type") === "application/pdf"
          && response.headers.get("Content-Disposition") === "inline" ? "loading" : "unavailable");
      }).catch(() => {
        if (!controller.signal.aborted) setState("unavailable");
      });
    }
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [loading, state, url]);

  return <div className="relative h-[55dvh] min-w-0 overflow-hidden rounded-panel border border-rule bg-paper lg:h-full"
    aria-busy={loading}>
    {loading && <div role="status" className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-paper p-4">
      <span className="sr-only">{en ? "Loading PDF…" : "Memuat PDF…"}</span>
      <div aria-hidden="true" className="w-full max-w-sm space-y-6 rounded-panel border border-rule bg-card p-6">
        <SkeletonText lines={4} /><SkeletonText lines={6} />
      </div>
    </div>}
    {(state === "loading" || state === "ready") && <iframe
      data-testid="media-pdf-preview"
      className="block size-full focus-visible:outline-focus"
      title={name}
      src={url + "#view=FitH"}
      onLoad={() => setState("ready")}
      onError={() => setState("unavailable")}
    />}
    {state === "unavailable" && <p role="status" className="grid h-full place-items-center p-5 text-center text-sm text-muted">
      {en ? "Inline preview is unavailable. Open or download the document."
        : "Pratinjau tidak tersedia. Buka dokumen di tab baru atau unduh filenya."}
    </p>}
  </div>;
}
