import { Icon } from "@/components/ui/icon";
import { SocialIcon } from "@/components/ui/social-icon";

export function ArticleShareBar({ en, title, url }: { en: boolean; title: string; url: string }) {
  const link = encodeURIComponent(url);
  const text = encodeURIComponent(title);
  const platforms = [
    ["whatsapp", "WhatsApp", "https://wa.me/?text=" + text + "%0A" + link],
    ["facebook", "Facebook", "https://www.facebook.com/sharer/sharer.php?u=" + link],
    ["x", "X", "https://twitter.com/intent/tweet?url=" + link + "&text=" + text],
    ["linkedin", "LinkedIn", "https://www.linkedin.com/sharing/share-offsite/?url=" + link],
    ["telegram", "Telegram", "https://t.me/share/url?url=" + link + "&text=" + text],
  ] as const;
  const label = en ? "Share this article" : "Bagikan artikel ini";
  return <nav className="public-share flex flex-wrap items-center gap-2" aria-label={label} data-testid="article-share-bar">
    <span className="mr-auto text-sm font-semibold">{label}</span>
    {platforms.map(([key, name, href]) => <a key={key} href={href} target="_blank" rel="noopener noreferrer"
      data-testid={`article-${key}-link`} className="public-share-platform" title={name}
      aria-label={(en ? "Share via " : "Bagikan via ") + name}><SocialIcon name={key} /></a>)}
    <button type="button" data-share-quick-copy={url} data-testid="article-copy-button" className="public-button public-secondary">
      <Icon name="link" small /><span>{en ? "Copy link" : "Salin tautan"}</span>
    </button>
  </nav>;
}
