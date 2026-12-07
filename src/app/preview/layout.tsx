import Script from "next/script";
import type { Metadata } from "next";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export default function PreviewLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<Script src="/article-audio.js" /><Script src="/article-video.js" /><Script type="module" src="/article-pdf.js" /><Script type="module" src="/code-tools/toolbar.js" /></>;
}
