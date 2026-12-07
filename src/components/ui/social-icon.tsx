import { siDiscord, siFacebook, siGithub, siInstagram, siTiktok, siTelegram, siThreads, siWhatsapp, siX, siYoutube } from "simple-icons";

const paths = {
  facebook: siFacebook.path, instagram: siInstagram.path, threads: siThreads.path, x: siX.path,
  linkedin: "M20.5 2h-17A1.5 1.5 0 0 0 2 3.5v17A1.5 1.5 0 0 0 3.5 22h17a1.5 1.5 0 0 0 1.5-1.5v-17A1.5 1.5 0 0 0 20.5 2ZM8 19H5V9h3ZM6.5 7.7a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4ZM19 19h-3v-5c0-1.2-.45-2-1.55-2-1.2 0-1.75.85-1.75 2v5h-3V9h2.9v1.35a3.3 3.3 0 0 1 2.85-1.6C17.8 8.75 19 10.2 19 13Z",
  tiktok: siTiktok.path, discord: siDiscord.path, whatsapp: siWhatsapp.path, telegram: siTelegram.path,
  github: siGithub.path, youtube: siYoutube.path,
};

export const socialControl = "inline-grid size-10 place-items-center rounded-md border border-rule bg-card text-accent hover:bg-[var(--color-hover)] focus-visible:outline-focus";

export function SocialIcon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" className="size-[18px]" viewBox="0 0 24 24" fill="currentColor"><path d={paths[name]} /></svg>;
}
