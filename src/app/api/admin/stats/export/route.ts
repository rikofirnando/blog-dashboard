import { csvCell } from "@/lib/csv";
import { jakartaDay } from "@/lib/public-engagement";
import { statsFilter } from "@/lib/stats-input";
import { api, query, sessionToken } from "@/server/auth/http";
import { requireSession } from "@/server/auth/session";
import { publicationCsvRows, resolveStatsFilter } from "@/server/services/publication-stats";

export const runtime = "nodejs";

export const GET = api(async (request) => {
  const actor = await requireSession(sessionToken(request));
  const filter = query(request, statsFilter);
  const rows = publicationCsvRows(actor, resolveStatsFilter(filter));
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode("\uFEFFJudul,Permalink,Tanggal (WIB),Jam (WIB),Kategori,Status,Views,Pembaca\r\n"));
    },
    async pull(controller) {
      const next = await rows.next();
      if (next.done) { controller.close(); return; }
      const { title, permalink, date, time, category, status, views, readers } = next.value;
      controller.enqueue(encoder.encode([title, permalink, date, time, category, status, views, readers].map(csvCell).join(",") + "\r\n"));
    },
    async cancel() { await rows.return(undefined); },
  });
  return new Response(stream, { headers: {
    "Cache-Control": "private, no-store",
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="blog-stats-${jakartaDay(new Date())}.csv"`,
  } });
});
