function MailArt() {
  return <svg className="public-mail-art" viewBox="0 0 360 320" aria-hidden="true" fill="none">
    <defs>
      <linearGradient id="mail-fold" x2=".8" y2="1"><stop stopColor="#38bdf8"/><stop offset="1" stopColor="#0369a1"/></linearGradient>
    </defs>
    <g stroke="#7dd3fc" opacity=".32">
      <circle cx="180" cy="160" r="147"/><circle cx="180" cy="160" r="124" strokeDasharray="4 6"/>
      <path d="M16 92h48l48 48m155 58 44 44h32M223 86l43-43h52"/>
    </g>
    <g fill="#7dd3fc"><circle cx="16" cy="92" r="5"/><circle cx="343" cy="242" r="5"/><circle cx="318" cy="43" r="5"/></g>
    <path d="M66 148 180 58l114 90v110H66Z" fill="#075985" stroke="#7dd3fc"/>
    <g transform="rotate(-6 180 145)">
      <rect x="94" y="70" width="172" height="156" rx="16" fill="#e0f2fe"/>
      <path d="M118 98h55" stroke="#0369a1" strokeWidth="10" strokeLinecap="round"/>
      <path d="M118 127h120m-120 17h99m-99 17h68" stroke="#7dd3fc" strokeWidth="7" strokeLinecap="round"/>
    </g>
    <path d="M66 147l114 71 114-71v99q0 16-16 16H82q-16 0-16-16Z" fill="url(#mail-fold)"/>
    <path d="M71 257l97-66q12-8 24 0l97 66q-5 5-14 5H85q-9 0-14-5" fill="url(#mail-fold)" stroke="#7dd3fc"/>
    <circle cx="261" cy="77" r="27" fill="#082f49" stroke="#7dd3fc" strokeWidth="3"/>
    <path d="m249 77 8 8 16-17" stroke="#7dd3fc" strokeWidth="5" strokeLinecap="round"/>
  </svg>;
}

export function Newsletter({ en }: { en: boolean }) {
  const perks = en ? ["New articles, at most one email a day", "Practical notes and guides to try right away", "Always free, unsubscribe anytime"] :
    ["Update artikel baru, paling banyak 1 email sehari", "Catatan praktik & panduan yang siap langsung dicoba", "Gratis selamanya, bisa berhenti kapan saja"];
  return <div className="public-container">
    <section id="newsletter" className="public-newsletter public-motif" data-testid="public-newsletter-section" aria-labelledby="newsletter-title">
      <div className="min-w-0 space-y-4">
        <span className="public-pill">{en ? "FROM RIKO’S DESK" : "KABAR DARI MEJA NGULIK"}</span>
        <h2 id="newsletter-title">{en ? "New tutorials," : "Tutorial baru,"}<br/><span>{en ? "straight to your inbox." : "langsung mampir ke inbox."}</span></h2>
        <p>{en ? "Get new articles and field notes on networking, servers, DevOps, QA, web, security and AI by email." : "Dapatkan notifikasi artikel dan catatan teknis terbaru seputar jaringan, server, DevOps, QA, web, security, sampai AI langsung ke email kamu."}</p>
        <ul className="space-y-2 text-sm">{perks.map(item => <li className="flex gap-2" key={item}><span aria-hidden="true">✓</span>{item}</li>)}</ul>
        <form action="/api/newsletter/subscribe" method="post" data-testid="public-newsletter-form" data-state="idle" noValidate>
          <div className="public-subscribe">
            <input type="email" name="email" required maxLength={254} autoComplete="email" aria-label={en ? "Email address" : "Alamat email"}
              aria-describedby="newsletter-status" placeholder="nama@emailkamu.com" data-testid="public-newsletter-input" />
            <input hidden name="website" tabIndex={-1} autoComplete="off" />
            <button type="submit" data-testid="public-newsletter-submit">{en ? "Subscribe" : "Berlangganan"}</button>
          </div>
          <p id="newsletter-status" role="status" data-testid="public-newsletter-status" className="mt-2 text-sm empty:hidden" />
        </form>
        <p className="text-sm">{en ? "Article updates only, no spam. " : "Hanya dipakai untuk update artikel, bebas spam. "}
          <a href="/privacy">{en ? "Read the privacy policy." : "Baca Kebijakan Privasi."}</a> <a className="inline-block" href="/rss.xml">{en ? "Or follow via RSS →" : "Atau ikuti via RSS →"}</a></p>
      </div>
      <MailArt />
    </section>
  </div>;
}
