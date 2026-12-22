import "../../../public/fonts/ocean-blue.css";
import Script from "next/script";
import type { Metadata } from "next";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export default function PreviewLayout({ children }: { children: React.ReactNode }) {
  return <>
    {children}
    <div data-public-toast className="public-toast" role="status" aria-live="polite" />
    <Script src="/article-audio.js" /><Script src="/article-video.js" /><Script type="module" src="/article-pdf.js" />
    <Script type="module" src="/code-tools/toolbar.js" /><Script type="module" src="/code-tools/article-controls.js" />
  </>;
}
