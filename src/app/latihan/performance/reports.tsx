import { Locust, Copy } from "./controls";
import { Table, type Translate } from "./visuals";

const cycles = [
  ["1 · Baseline 50%", 50, 180, 70, 0],
  ["2 · Target 100%", 100, 360, 132, 0.2],
  ["3 · Headroom 150%", 150, 900, 135, 2],
  ["4 · Retest 150%", 150, 405, 162, 0.4],
] as const;
const units = ["p95 (ms)", "RPS", "Error (%)"];
export function Reports({ t }: { t: Translate }) {
  return (
    <>
      <section id="locust">
        <small>06 / {t("Bedah Report Locust", "Locust report")}</small>
        <h2>
          {t("Contoh Ilustrasi Report Locust (Simulasi Belajar)", "Sample Locust report (learning simulation)")}
        </h2>
        <p>
          {t(
            "Pilih angka 1–7. Geser tabel untuk melihat kolom kanan. Durasi dalam ms, ukuran dalam byte. Lima baris ini cuplikan dari total host.",
            "Select 1–7. Scroll the table for more columns. Times in ms, sizes in bytes. Five rows from the host totals.",
          )}
        </p>
        <Locust />
        <h3>{t("Checklist cara baca laporan dalam 30 detik", "30-second report checklist")}</h3>
        <ol className="list-decimal pl-6">
          {[
            t(
              "Failures di atas nol? Cari endpoint dan kode di Failures / Exceptions. Cek batas tim, misalnya 1%.",
              "Any failures? Find endpoints and codes in Failures / Exceptions. Check the team limit, e.g. 1%.",
            ),
            t(
              "Bandingkan p95 dan p99 dengan SLA. Average bisa menyembunyikan antrean.",
              "Compare p95 and p99 with SLA. Averages can hide queues.",
            ),
            t(
              "Users naik tapi RPS mentok? Periksa saturasi server dan generator.",
              "Users rise while RPS stalls? Check server and generator saturation.",
            ),
            t(
              "Urutkan Average Size (bytes). JSON tanpa pagination membebani bandwidth dan parsing.",
              "Sort by Average Size (bytes). Unpaged JSON costs bandwidth and parsing time.",
            ),
          ].map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
        <Table
          headers={["Locust", "k6", "JMeter"]}
          rows={[
            ["Median", "med", "Median"],
            ["95%ile", "p(95)", "95% Line"],
            ["99%ile", "p(99)", "99% Line"],
            ["RPS", "http_reqs/s", "Throughput (/s)"],
            ["Failures", "http_req_failed", "Error %"],
          ]}
        />
      </section>
      <section id="cycles">
        <small>07 / Cycle 1–4</small>
        <h2>{t("Contoh Studi Kasus — API Katalog & Checkout", "Sample case — Catalog & Checkout API")}</h2>
        <p>
          {t(
            "Simulasi 5 menit stabil per cycle. Target bisnis",
            "Five steady minutes per cycle. Business targets",
          )}{" "}
          · p95 &lt; 500 ms · Error &lt; 0.5%
        </p>
        <Table
          headers={["Cycle", "VU", ...units, "Status"]}
          rows={cycles.map((r, i) => [...r, i === 2 ? "FAIL" : "PASS"])}
        />
        <div className="perf-grid">
          {units.map((unit, i) => {
            const col = ([2, 3, 4] as const)[i];
            const max = Math.max(...cycles.map((row) => row[col]));
            return (
              <figure className="perf-panel" key={unit}>
                <figcaption>{unit}</figcaption>
                {cycles.map((row, j) => (
                  <div key={j} className="perf-bar">
                    C{j + 1}
                    <meter min={0} max={max} value={row[col]} aria-label={unit + " C" + (j + 1)} />
                    {row[col]}
                  </div>
                ))}
              </figure>
            );
          })}
        </div>
        <p>
          {t(
            "C1 memberi patokan sehat. C2 lolos. Di C3 pool DB penuh, RPS cuma naik 3 dan p95 melonjak. Setelah menambah index, ulangi 150% di C4.",
            "C1 sets the baseline. C2 passes. At C3 the DB pool fills, RPS gains just 3 and p95 surges. Add an index and repeat at 150% in C4.",
          )}
        </p>
        <p>
          Δ ={" "}
          {t(
            "(baru − lama) / lama × 100%. C2 → C3 menunjukkan dampak beban",
            "(new − old) / old × 100%. C2 → C3 shows load impact",
          )}{" "}
          <b className="text-danger">p95 +150%</b>. C3 → C4{" "}
          <b className="text-success">p95 −55% · RPS +20% · Error −80%</b>.
        </p>
        <aside className="perf-panel">
          <b>Apple-to-apple</b> ·{" "}
          {t(
            "Samakan profil, ramp-up, durasi, volume DB (reset), spesifikasi server dan komposisi request. Hentikan job dan backup. Pisahkan 400/401 disengaja dari 2xx.",
            "Match load, ramp-up, duration, reset DB volume, hardware and request mix. Pause jobs and backups. Separate intentional 400/401 from 2xx.",
          )}
        </aside>
      </section>
    </>
  );
}

export function Summary({ t }: { t: Translate }) {
  const templates = [
    [
      "pass",
      "PASS",
      t(
        "Layak rilis. Di 100% dan 150%, p95 310/420 ms dan error 0,1/0,3%. Pool stabil. Pantau saat promo.",
        "Go. At 100% and 150%, p95 310/420 ms and errors 0.1/0.3%. Pool stable. Monitor during promotions.",
      ),
    ],
    [
      "notes",
      "PASS WITH NOTES / CONDITIONAL",
      t(
        "100% lolos (360 ms, 0,2%). Di 150%, p95 900 ms dan error 2%. Pool penuh. Rilis terbatas setelah SRE menyiapkan scaling dan tes ulang sebelum promo.",
        "100% passes (360 ms, 0.2%). At 150%, p95 900 ms and errors 2%. Pool full. Limit rollout pending SRE scaling and retest before promotion.",
      ),
    ],
    [
      "fail",
      "FAIL / NO-GO",
      t(
        "Tunda rilis. Di 100%, p95 820 ms dan error 3%. Diduga query katalog menahan koneksi. Backend cek query plan, tambah index bila perlu, ulangi 100%.",
        "Hold release. At 100%, p95 820 ms and errors 3%. Catalog queries may hold connections. Backend to inspect plans, index if needed and repeat at 100%.",
      ),
    ],
  ];
  return (
    <section id="summary">
      <a className="float-right text-accent underline" data-testid="performance-checklist-link" href="#checklist">
        Checklist ↓
      </a>
      <small>08 / Summary</small>
      <h2>{t("Ringkasan siap salin", "Copy-ready reports")}</h2>
      <p>
        {t(
          "Checklist wajib. Ganti angka contoh dan lengkapi semua kolom sebelum dikirim.",
          "Required checklist. Replace examples and complete all fields before sending.",
        )}
      </p>
      <div className="perf-grid">
        {templates.map(([id, status, note]) => {
          const value = [
            status,
            "Build/Env […] · " + t("Tanggal", "Date") + " […] · Tool […]",
            "VU / " + t("Durasi", "Duration") + " […] · SLA p95 < 500 ms / Error < 0.5%",
            "p50/p95/p99 […] · RPS […] · Error % […]",
            "CPU/RAM/DB […]",
            "Go/No-Go · " + note,
          ].join("\n");
          return (
            <article key={id} className="perf-panel">
              <h3>{status}</h3>
              <p className="whitespace-pre-line">{value.slice(status.length + 1)}</p>
              <Copy template id={id} value={value} />
            </article>
          );
        })}
      </div>
    </section>
  );
}
