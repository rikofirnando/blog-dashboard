import { Snippets } from "./controls";
import { guides } from "./guides";
import { Table, type Translate } from "./visuals";

export function Practice({ t }: { t: Translate }) {
  return (
    <>
      <section id="strategy">
        <small>09 / {t("Strategi", "Strategy")}</small>
        <h2>{t("Satu API atau satu perjalanan?", "One API or one journey?")}</h2>
        <Table
          headers={[t("Model", "Model"), t("Kapan", "When"), t("Contoh", "Example")]}
          rows={[
            [
              "Isolated endpoint",
              t("Cari query lambat atau uji konfigurasi.", "Investigate a slow query or test configuration."),
              "GET /products?limit=100 vs limit=10",
            ],
            [
              "Weighted mix",
              t("Tiru proporsi trafik produksi.", "Model production traffic."),
              t(
                "60% katalog · 25% detail · 10% keranjang · 5% checkout",
                "60% catalog · 25% detail · 10% cart · 5% checkout",
              ),
            ],
            [
              "End-to-end API flow",
              t(
                "Regresi rilis. Buktikan item yang dipilih benar-benar masuk ke keranjang user yang login.",
                "Release regression. Verify the selected item reaches the signed-in user’s cart.",
              ),
              "Login → Products → Detail → Add → Cart → (Checkout)",
            ],
          ]}
        />
      </section>
      <section id="tools">
        <small>10 / 2026</small>
        <h2>{t("Tool & praktik Shop", "Tools & Shop practice")}</h2>
        <Table
          headers={["Tool", "Runtime", t("Pilih saat…", "Use for…")]}
          rows={[
            [
              "Grafana k6",
              "JS ES6 · Go",
              t(
                "Dev/SDET butuh CI ringan. Modelkan smoke, load, stress, soak, spike dan breakpoint dengan stages, executors dan thresholds.",
                "Light CI for developers/SDETs. Model smoke, load, stress, soak, spike and breakpoint with stages, executors and thresholds.",
              ),
            ],
            [
              "Locust 2.x",
              "Python 3.10+",
              t(
                "Flow kompleks, Web UI real-time, HttpUser/FastHttpUser, LoadTestShape dan master-worker. Cek versi Python sesuai rilis.",
                "Complex flows, live Web UI, HttpUser/FastHttpUser, LoadTestShape and master-worker. Match Python to the release.",
              ),
            ],
            [
              "Apache JMeter",
              "Java",
              t(
                "Enterprise multi-protokol. Desain lewat GUI, wajib CLI saat uji beban, baca dashboard HTML.",
                "Enterprise multi-protocol. Design in GUI, load test in CLI and read HTML reports.",
              ),
            ],
            [
              "Postman",
              "App / CLI / Cloud",
              t(
                "Mulai dari Collection. Cek paket dan kuota berbayar Cloud. File data CSV/JSON untuk run lokal perlu paket berbayar. Cloud memakai dataset.",
                "Start from a Collection. Check paid Cloud plans and quotas. CSV/JSON data files for local runs require a paid plan. Cloud uses datasets.",
              ),
            ],
            [
              "Insomnia",
              "API client / Inso CLI",
              t(
                "Rancang OpenAPI, scripting dan smoke fungsional. Pindah ke generator beban untuk trafik tinggi.",
                "OpenAPI design, scripts and functional smoke. Move to a load generator for high traffic.",
              ),
            ],
          ]}
        />
        <p>
          {t("Alternatif", "Alternatives")} · Artillery, Gatling · Autocannon / Vegeta / hey{" "}
          {t("untuk micro-benchmark satu endpoint.", "for single-endpoint microbenchmarks.")}
        </p>
        <h3>{t("Kontrak Shop · urutan request", "Shop contract · request order")}</h3>
        <p>
          {t(
            "Gunakan akun demo dari Workbench di lingkungan lokal terisolasi. Set LAB_EMAIL dan LAB_PASSWORD di shell sebelum menjalankan tool. Tiap login demo membuat workspace baru. Jangan gunakan akun berisi data penting.",
            "Use Workbench demo credentials in an isolated local environment. Set LAB_EMAIL and LAB_PASSWORD in the shell. Each demo login creates a fresh workspace. Avoid accounts with valuable data.",
          )}
        </p>
        <pre translate="no" tabIndex={0}>{`BASE_URL = http://localhost:3000
{{BASE_URL}}/api/practice · Content-Type: application/json

POST /auth/login   {"email":"{{email}}","password":"{{password}}"}
  → token = data.access_token
Authorization: Bearer {{token}}
GET /products?limit=10  → productId = data.find(p => p.stock > 0).id
GET /products/{{productId}}
POST /cart/items   {"productId":{{productId}},"quantity":1}
  → 201 / 200 · cartItemId = data.id
GET /cart          → data.items
DELETE /cart/items/{{cartItemId}}`}</pre>
        <p>
          {t(
            "Untuk flow pembelian, ganti DELETE dengan POST /checkout sesuai OpenAPI. GET /orders membaca riwayat. Jalankan POST /workspace/reset hanya di workspace uji sendiri setelah selesai. Pisahkan limit=101 → 400 dalam run negatif.",
            "For purchases replace DELETE with POST /checkout per OpenAPI. GET /orders reads history. Use POST /workspace/reset only on your own test workspace afterwards. Keep limit=101 → 400 in a separate negative run.",
          )}
        </p>
        <Snippets guides={guides(t)} />
      </section>
      <section id="checklist">
        <small>11 / Checklist</small>
        <h2>{t("Sebelum, selama dan sesudah tes", "Before, during and after")}</h2>
        <ol className="list-decimal pl-6">
          {[
            t(
              "Pastikan izin, BASE_URL, data fiktif, SLO, batas berhenti dan dashboard CPU/RAM/DB siap.",
              "Confirm authorization, BASE_URL, dummy data, SLO, stop conditions and CPU/RAM/DB dashboards.",
            ),
            t(
              "Smoke 1 VU → baseline → 100% → 150%. Pakai think time dan pantau generator serta server. Berhenti jika melewati batas.",
              "Smoke 1 VU → baseline → 100% → 150%. Use think time, monitor generator and server. Stop at limits.",
            ),
            t(
              "Jadwalkan stress, spike atau soak sesuai risiko. Simpan laporan dan log, reset data uji, optimasi lalu tes ulang dan kirim keputusan.",
              "Schedule stress, spike or soak by risk. Save reports and logs, reset fixtures, tune, retest and share the decision.",
            ),
          ].map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
        <h3>{t("7 kesalahan yang bikin hasil meleset", "7 common mistakes")}</h3>
        <ol className="perf-grid list-decimal list-inside">
          {[
            t("Cuma baca Average, melewatkan p95/p99.", "Ignoring p95/p99 for averages."),
            t("Tanpa think time, trafik tak realistis.", "No think time, unrealistic traffic."),
            t("Mencampur 400/401 sengaja dengan 2xx.", "Mixing intentional 400/401 with 2xx."),
            t("Tanpa metrik server, penyebab lambat tak terlihat.", "Missing server metrics hide causes."),
            t("GUI JMeter menghabiskan RAM saat tes.", "JMeter GUI consumes RAM under load."),
            t("CPU, port atau Wi-Fi laptop penuh duluan.", "Generator CPU, ports or Wi-Fi saturate first."),
            t(
              "ID statis selalu kena cache atau duplicate key. Variasikan data.",
              "Static IDs hit cache or duplicate keys. Vary data.",
            ),
          ].map((x) => (
            <li key={x} className="perf-panel">
              {x}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
