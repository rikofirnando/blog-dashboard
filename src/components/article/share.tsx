import { Icon } from "@/components/ui/icon";
import { SocialIcon, socialControl } from "@/components/ui/social-icon";

const platforms = {
  facebook: "Facebook", instagram: "Instagram", threads: "Threads", x: "X",
  linkedin: "LinkedIn", discord: "Discord", whatsapp: "WhatsApp", telegram: "Telegram",
};
type Platform = keyof typeof platforms;

export function ArticleShareBar({ en }: { en: boolean }) {
  return <nav className="public-share flex flex-wrap items-center gap-2" aria-label={en ? "Share article" : "Bagikan artikel"}>
    <span className="mr-1 text-sm font-semibold">{en ? "Share" : "Bagikan"}</span>
    {(Object.keys(platforms) as Platform[]).map((key) => <button key={key} type="button"
      className={socialControl + " public-share-platform rounded-full"} title={platforms[key]} aria-label={platforms[key]} aria-haspopup="dialog" data-share-platform={key}>
      <SocialIcon name={key} />
    </button>)}
    <button type="button" data-share-quick-copy className="public-button public-secondary">
      <Icon name="copy" small />{en ? "Copy link" : "Salin Link"}
    </button>
  </nav>;
}

export function ArticleShareDialog({ en, title, url }: { en: boolean; title: string; url: string }) {
  const link = encodeURIComponent(url);
  const text = encodeURIComponent(title);
  const message = encodeURIComponent(title + "\n" + url);
  const intents: Record<Platform, string> = {
    facebook: "https://www.facebook.com/sharer/sharer.php?u=" + link,
    instagram: "https://www.instagram.com/",
    threads: "https://www.threads.com/intent/post?text=" + message,
    x: "https://twitter.com/intent/tweet?text=" + text + "&url=" + link,
    linkedin: "https://www.linkedin.com/sharing/share-offsite/?url=" + link,
    discord: "https://discord.com/channels/@me",
    whatsapp: "https://wa.me/?text=" + message,
    telegram: "https://t.me/share/url?url=" + link + "&text=" + text,
  };
  return <dialog data-article-share data-title={title} data-url={url} aria-labelledby="share-title"
    className="article-dialog w-[min(92vw,26rem)] max-h-[90dvh] overflow-y-auto rounded-card border border-rule bg-card p-5 text-ink shadow-xl">
    <header className="mb-4 flex items-center justify-between gap-3">
      <h2 id="share-title" className="font-display text-xl font-bold" data-share-heading>{en ? "Share article" : "Bagikan artikel"}</h2>
      <form method="dialog"><button className={socialControl} aria-label={en ? "Close" : "Tutup"}>×</button></form>
    </header>
    <div className="grid gap-2" data-share-options>
      {(Object.keys(platforms) as Platform[]).map((key) => <a key={key} hidden data-post-platform={key}
        data-manual={key === "discord" || key === "instagram" ? "" : undefined} data-platform-label={platforms[key]}
        className="rounded-md border border-rule px-3 py-2 font-semibold hover:bg-[var(--color-hover)]"
        target="_blank" rel="noopener noreferrer" href={intents[key]}>{en ? "Share as a post" : "Bagikan sebagai Postingan"}</a>)}
      <p data-share-manual hidden className="text-sm text-muted">{en
        ? "The title and link will be copied so you can paste them in the app."
        : "Judul dan tautan akan disalin agar bisa ditempel di aplikasi."}</p>
      <button type="button" data-story-open className="rounded-md bg-accent px-3 py-2 text-left font-semibold text-[var(--color-on-accent)]">
        {en ? "Share as a story" : "Bagikan sebagai Story"}
      </button>
    </div>
    <div data-story hidden className="space-y-3">
      <canvas data-story-preview width={1080} height={1920} role="img" aria-label={en ? "Article story preview" : "Pratinjau Story artikel"}
        className="mx-auto max-h-[50dvh] w-auto max-w-full rounded-lg object-contain" />
      <div className="flex flex-wrap justify-center gap-2">
        <a data-story-download className={socialControl} download="blog-story.png" aria-label={en ? "Download image" : "Unduh gambar"}
          title={en ? "Download image" : "Unduh gambar"}><Icon name="download" /></a>
        <button data-story-share type="button" hidden className={socialControl} aria-label={en ? "Share image" : "Bagikan gambar"}
          title={en ? "Share image" : "Bagikan gambar"}><Icon name="link" /></button>
      </div>
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <button type="button" data-share-copy className="rounded-md border border-rule px-3 py-2 text-sm hover:bg-[var(--color-hover)]">
        {en ? "Copy link" : "Salin tautan"}
      </button>
      <button type="button" data-share-native hidden className="rounded-md border border-rule px-3 py-2 text-sm hover:bg-[var(--color-hover)]">
        {en ? "More apps" : "Aplikasi lain"}
      </button>
      <p role="status" className="text-sm text-muted" data-share-feedback />
      <input type="text" aria-label={en ? "Article link" : "Tautan artikel"} data-share-fallback hidden readOnly
        className="w-full rounded-md border border-rule bg-paper px-2 py-1 text-sm text-ink" />
    </div>
  </dialog>;
}
