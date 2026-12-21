import "server-only";
import { newsletterLink } from "@/lib/newsletter";
import { applyNewsletterLink } from "@/server/services/newsletter";

export const newsletterHeaders = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

export function newsletterAction(action: "confirm" | "unsubscribe") {
  return async (request: Request) => {
    const params = new URL(request.url).searchParams;
    const parsed = newsletterLink.safeParse(Object.fromEntries(params));
    const reply = (text: string, status = 200, button = false) => new Response(
      '<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<meta name="robots" content="noindex,nofollow"><title>Learn with Riko</title><main><h1>Learn with Riko</h1>' +
      (button ? '<form method="post"><button type="submit">' + text + '</button></form>' : '<p>' + text + '</p>') +
      '<p><a href="/#newsletter">Kembali ke blog</a></p></main></html>',
      { status, headers: { ...newsletterHeaders, "Content-Type": "text/html; charset=utf-8" } });
    const invalid = () => reply("Tautan tidak valid atau sudah kedaluwarsa.", 400);
    if (!parsed.success || params.size !== 1) return invalid();
    const confirm = action === "confirm";
    // Mail scanners may follow GET links. Only a POST changes consent.
    if (request.method !== "POST") return reply(confirm ? "Konfirmasi langganan" : "Berhenti berlangganan", 200, true);
    try {
      if (!await applyNewsletterLink(action, parsed.data.token)) return invalid();
      return reply(confirm ? "Langganan kamu sudah aktif." : "Kamu sudah berhenti berlangganan.");
    } catch {
      return reply("Layanan belum tersedia. Coba lagi nanti.", 503);
    }
  };
}
