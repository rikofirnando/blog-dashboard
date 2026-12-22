import { Cards, Curve, Table, type Translate } from "./visuals";

export function Basics({ t }: { t: Translate }) {
  return (
    <>
      <section id="basics">
        <small>02 / Non-Functional Testing</small>
        <h2>
          {t("Kasirnya benar. Tapi seberapa panjang antreannya?", "The bill is correct. How long is the queue?")}
        </h2>
        <p>
          {t(
            "Hari biasa kasir bisa menghitung kembalian. Saat flash sale Harbolnas, seratus orang datang bareng. Performance testing mengukur seberapa cepat dan stabil layanan saat trafik atau data bertambah.",
            "On a quiet day the cashier gives correct change. Now a flash sale brings a hundred shoppers at once. Performance testing measures speed and stability as traffic or data grows.",
          )}
        </p>
        <Table
          headers={[t("Pertanyaan", "Question"), "Functional", "Non-Functional / Performance"]}
          rows={[
            [
              t("Katalog", "Catalog"),
              t("Produk sesuai filter?", "Correct filter?"),
              t("Masih cepat saat ramai?", "Still fast at peak?"),
            ],
            ["Cart", t("Jumlah tepat?", "Correct count?"), t("Stabil setelah 8 jam?", "Stable after 8 hours?")],
            [
              "Checkout",
              t("Invoice terbit?", "Invoice issued?"),
              t("Berapa transaksi per detik?", "Transactions per second?"),
            ],
          ]}
        />
        <h3>{t("Kapan mulai?", "When to start?")}</h3>
        <ol className="perf-flow">
          {[
            "Unit Test",
            "Integration / API Functional Test",
            t("System / E2E / UAT stabil", "Stable System / E2E / UAT"),
            t("Performance Testing · staging mirip produksi", "Performance Testing · production-like staging"),
            "Go-Live & Monitoring",
          ].map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
        <p>
          {t(
            "Stabilkan fungsi dulu. Login yang selalu gagal bisa terlihat cepat karena server tak pernah sampai ke checkout.",
            "Stabilize the flow first. Broken login may look fast because requests never reach checkout.",
          )}
        </p>
        <div className="perf-pair">
          <aside className="perf-panel text-success">
            <h3>{t("Kenapa wajib?", "Why test?")}</h3>
            {t(
              "Cegah downtime saat puncak, buktikan SLA/SLO dan ukur kebutuhan server. Memperbaiki bottleneck sebelum rilis lebih murah.",
              "Prevent peak downtime, validate SLA/SLO and size servers. Fixing bottlenecks before release costs less.",
            )}
          </aside>
          <aside className="perf-panel text-danger">
            <h3>{t("Kalau dilewatkan?", "What if we skip it?")}</h3>
            {t(
              "CPU, RAM atau pool DB habis. Antrean macet, timeout, 502/504 hingga crash. Pembeli kabur, transaksi dan reputasi hilang, tagihan cloud darurat naik.",
              "Exhausted CPU, RAM or DB pools cause queues, timeouts, 502/504 and crashes. Lost customers, sales and trust come with emergency cloud costs.",
            )}
          </aside>
        </div>
        <h3>{t("Lima tujuan, empat peran", "Five goals, four roles")}</h3>
        <p>
          {t(
            "Ukur waktu respons, stabilitas jangka panjang, skalabilitas dan kapasitas maksimum. Cari titik yang paling menghambat.",
            "Measure response time, long-term stability, scalability and maximum capacity. Locate the bottleneck.",
          )}
        </p>
        <Cards
          rows={[
            [
              "QA Automation / Performance Engineer / SDET",
              t("Rancang profil beban dan periksa hasil.", "Model traffic and verify outcomes."),
            ],
            ["Backend / Developer", t("Telusuri kode dan query lambat.", "Trace code and slow queries.")],
            ["DevOps / SRE", t("Pantau server dan siapkan pemulihan.", "Monitor servers and plan recovery.")],
            [
              "Product / Business / PM",
              t("Tentukan target puncak dan dampak bisnis.", "Set peak targets and business impact."),
            ],
          ]}
        />
      </section>
      <section id="flow">
        <small>03 / {t("Cara kerja", "Test design")}</small>
        <h2>{t("Pantau 2 sisi!", "Watch both sides!")}</h2>
        <ol className="perf-flow">
          <li>1. Test Script & Load Profile</li>
          <li>
            2. Load Generator
            <br />
            k6 / Locust / JMeter
            <br />
            {t("N VU paralel", "N parallel VUs")}
          </li>
          <li>
            3. App / API Server
            <br />↕<br />
            DB / Cache / External Service
          </li>
          <li>
            4. Aggregated Report
            <br />
            p50 · p95 · p99 · RPS · Error %
          </li>
          <li>5. {t("Analisis bottleneck", "Bottleneck analysis")} → Tuning → Re-test</li>
        </ol>
        <Cards
          rows={[
            [
              "Client-side",
              t(
                "Baca waktu respons dan RPS dari tool. Tandai detik saat grafik berubah.",
                "Read response time and RPS. Mark when the curve shifts.",
              ),
            ],
            [
              "Server-side · Monitoring",
              t(
                "Di detik yang sama, cek CPU, RAM, DB pool, jaringan dan log. Antrean koneksi naik duluan? Mulai investigasi di sana.",
                "At the same time check CPU, RAM, DB pool, network and logs. Did the connection queue grow first? Start there.",
              ),
            ],
          ]}
        />
      </section>
    </>
  );
}

export function Profiles({ t }: { t: Translate }) {
  const tests = [
    [
      "Smoke / Baseline",
      "M2 84L24 77H215L238 84",
      t("Cek skrip dan catat patokan sehat.", "Check the script and record a healthy reference."),
      "1–5 VU · 1 min",
      t("Awal", "Start"),
      "Assertion",
    ],
    [
      "Load · 100%",
      "M2 84L60 46H180L238 84",
      t("Buktikan SLA di puncak normal sesuai prediksi bisnis.", "Verify the SLA at normal predicted peak."),
      "100% · 5 min",
      t("Rilis", "Release"),
      "p95 ↑",
    ],
    [
      "Load · 150% / Headroom",
      "M2 84L60 26H180L238 84",
      t(
        "Uji ruang napas di 1,5× target saat trafik meleset dari prediksi.",
        "Check spare capacity at 1.5× the forecast.",
      ),
      "150% · 5 min",
      t("Promo", "Sale"),
      "Error ↑",
    ],
    [
      "Stress",
      "M2 84L55 64H80L120 40H145L195 7L220 84H238",
      t(
        "Naikkan sampai breaking point. Gagal terkendali atau crash? Turunkan dan ukur waktu pulih.",
        "Find the breaking point. Graceful errors or a crash? Lower load and time recovery.",
      ),
      ">150% ↗",
      t("Cari batas", "Limits"),
      "Crash",
    ],
    [
      "Spike",
      "M2 78H96L100 8H130L134 78H238",
      t(
        "Kirim lonjakan promo mendadak lalu turunkan cepat. Cek pemulihan.",
        "Simulate a sudden promo burst and drop. Check recovery.",
      ),
      "1 min",
      t("Notifikasi", "Push"),
      "502/504",
    ],
    [
      "Soak / Endurance",
      "M2 84L12 39H228L238 84",
      t(
        "Endurance sama dengan Soak. Tahan beban sedang–tinggi berjam-jam. Cari kebocoran memori/koneksi, disk penuh dan perlambatan yang luput dalam 5 menit.",
        "Endurance means soak. Sustain moderate to high load for hours to catch memory or connection leaks, full disks and gradual slowdowns.",
      ),
      "4–24 h",
      "24/7",
      "RAM ↗",
    ],
    [
      "Scalability",
      "M2 72H80V50H158V16H238",
      t(
        "Saat pod atau CPU bertambah, apakah kapasitas RPS naik sebanding?",
        "Does RPS scale with more pods or CPU?",
      ),
      "1 → 2 → 4 pods",
      "Scaling",
      "RPS →",
    ],
    [
      "Volume / Flood",
      "M2 83Q160 82 238 8",
      t(
        "Perbesar data di DB, tahan jumlah user. Cari index yang hilang, pagination lambat atau RAM habis.",
        "Grow the database with fixed users. Check missing indexes, slow pagination and memory.",
      ),
      "100K–10M rows",
      t("Migrasi", "Migration"),
      "Query ↑",
    ],
    [
      "Configuration",
      "M2 48H238",
      t(
        "Beban tetap. Ubah satu hal saja, misalnya limit 10 vs 100, pool DB, cache atau jumlah worker.",
        "Keep load fixed. Change only page size 10 vs 100, DB pool, cache or worker count.",
      ),
      "2 × 5 min",
      "Tuning",
      "Δ p95",
    ],
    [
      "Capacity",
      "M2 80H40V65H80V50H120V35H160V20H200V35H238",
      t(
        "Catat VU dan RPS tertinggi yang masih lolos batas error dan latensi SLA.",
        "Record maximum VUs and RPS within error and latency limits.",
      ),
      " +10 VU / min",
      t("Anggaran", "Budget"),
      "SLA ✕",
    ],
  ];
  return (
    <section id="profiles">
      <small>04 / Load profiles</small>
      <h2>{t("Jenis tes dan bentuk beban", "Test types and load shapes")}</h2>
      <div className="perf-scale">
        {["50% · Baseline", "100% · Target", "150% · Buffer"].map((x, i) => (
          <strong key={x}>
            <meter min="0" max="3" value={i + 1} />
            {x}
          </strong>
        ))}
      </div>
      <div className="perf-grid">
        {tests.map(([name, path, focus, duration], i) => {
          const axis = (i === 7 ? "Data" : i === 6 ? "Pods" : "VUs") + " ↑ · " + t("Waktu", "Time") + " →";
          return (
            <article className="perf-panel" key={name}>
              <h3>{name}</h3>
              <Curve path={path} label={name + " · " + axis} />
              <div className="flex justify-between text-xs text-muted">
                {axis}
                <b>{duration}</b>
              </div>
              <p>{focus}</p>
            </article>
          );
        })}
      </div>
      <details data-testid="performance-matrix-details">
        <summary>{t("Bandingkan 10 jenis tes", "Compare all 10 tests")}</summary>
        <Table
          headers={[
            "Test",
            t("Fokus", "Focus"),
            t("Beban / durasi", "Load / duration"),
            t("Kapan", "When"),
            t("Sinyal", "Signal"),
          ]}
          rows={tests.map(([name, , ...rest]) => [name, ...rest])}
        />
      </details>
    </section>
  );
}

export function Glossary({ t }: { t: Translate }) {
  return (
    <section id="metrics">
      <small>05 / {t("Istilah & grafik", "Metrics & charts")}</small>
      <h2>{t("Kenapa Average itu menipu?", "Why can averages mislead?")}</h2>
      <div className="perf-panel">
        <div className="flex h-36 items-end gap-2" aria-hidden>
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className={i === 9 ? "h-full flex-1 bg-danger" : "h-[1%] flex-1 bg-accent"} />
          ))}
        </div>
        <p>9 × 20 ms + 1 × 2000 ms</p>
        <strong>Average = 218 ms · p50 = 20 ms · p95 = 2000 ms</strong>
        <p>
          {t(
            "Urutkan dari tercepat. Dengan nearest rank, posisi p95 dibulatkan ke atas dari 9,5 ke 10. Satu orang menunggu dua detik! Tool bisa memakai interpolasi lain.",
            "Sort fastest first. Nearest rank rounds position 9.5 up to 10 for p95. One person waited two seconds! Tools may interpolate differently.",
          )}
        </p>
      </div>
      <Cards
        rows={[
          [
            "VUs · Virtual Users",
            t(
              "Pengguna robot yang menjalankan skenario bersamaan.",
              "Simulated users running scenarios together.",
            ),
          ],
          [
            "Concurrent vs Total",
            t(
              "10.000 akun terdaftar, mungkin hanya 100 aktif bersamaan.",
              "10,000 accounts, perhaps only 100 active at once.",
            ),
          ],
          [
            "RPS · Requests Per Second",
            t(
              "Throughput permintaan per detik. Pisahkan yang sukses karena angka total bisa mencakup gagal.",
              "Requests per second. Separate successes since total throughput can include failures.",
            ),
          ],
          [
            "Think time & pacing",
            t(
              "Beri 1–3 detik untuk membaca. Pacing mengatur jarak antarawal putaran. Tanpa jeda trafik bisa mirip serangan.",
              "Allow 1–3 seconds to read. Pacing spaces iteration starts. Continuous requests can resemble an attack.",
            ),
          ],
          [
            "Ramp-up → Steady state → Ramp-down",
            t(
              "Naikkan bertahap, ukur saat stabil di puncak, lalu turunkan.",
              "Increase gradually, measure on the plateau, then taper off.",
            ),
          ],
          [
            "Latency / Response time",
            t(
              "Cek batas ukur tool, dari menunggu byte pertama hingga respons lengkap. Min/Max paling cepat/lambat, Average rata-rata. Median/p50, p90, p95, p99 adalah batas waktu bagi 50%, 90%, 95%, 99% sampel.",
              "Check first-byte vs full response timing. Min/Max are extremes, Average the mean. Median/p50, p90, p95 and p99 cover 50%, 90%, 95% and 99% of samples.",
            ),
          ],
          [
            "Error / Failure rate",
            t(
              "Persen gagal karena timeout, 5xx, koneksi putus atau validasi. Di k6 pantau checks juga.",
              "Failure share from timeouts, 5xx, disconnects or validation. Check k6 checks separately.",
            ),
          ],
          [
            "SLI → SLO → SLA",
            t(
              "SLI angka terukur, SLO target internal (p95 < 500 ms), SLA janji resmi ke pelanggan.",
              "SLI measures, SLO sets an internal target (p95 < 500 ms), SLA promises a customer outcome.",
            ),
          ],
          [
            "Correlation",
            t(
              "Teruskan access_token, productId dan cartItemId dari respons ke langkah berikutnya.",
              "Pass access_token, productId and cartItemId from responses to later steps.",
            ),
          ],
          [
            "Bottleneck",
            t(
              "Titik antrean akibat CPU atau RAM penuh, query lambat, pool habis atau API luar lambat.",
              "Queue caused by exhausted CPU, RAM or pools, slow queries or external APIs.",
            ),
          ],
          [
            "Worker / Distributed generator",
            t(
              "Bagi VU ke beberapa proses atau mesin supaya CPU dan RAM penguji cukup.",
              "Split VUs across processes or machines to avoid exhausting generator CPU and RAM.",
            ),
          ],
        ]}
      />
    </section>
  );
}
