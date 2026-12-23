import { useEffect, useState } from "react";
import type { Scenario } from "@/lib/practice/endpoints";
import { Method, methods } from "./guide";
import { useConsoleText } from "./text";
import { lessons, risks, challenges, snippets } from "./lessons";

const grid = "grid gap-4 md:grid-cols-2";
const heading = "font-display text-2xl font-bold";
const best = [
  "Uji alur normal dan gagal.|Test success and failure.",
  "Coba batas 0, 1, 100 dan 101.|Try boundaries 0, 1, 100 and 101.",
  "Cocokkan status dan header.|Verify status and headers.",
  "Periksa bentuk JSON, tipe dan nilai.|Check JSON shape, types and values.",
  "Ukur waktu pada kondisi yang sama.|Time requests under similar conditions.",
  "Pisahkan workspace uji lalu bersihkan datanya.|Isolate and clean test data.",
  "Simpan token di luar repo. Uji izin dengan dua akun lab.|Keep secrets out of Git. Check permissions with two lab accounts.",
  "Ulangi GET, PUT dan DELETE. Efek akhirnya harus sama meski status bisa berubah.|Repeat GET, PUT and DELETE. The final state should match even if the status changes.",
];
function Examples() {
  const l = useConsoleText();
  const [origin, setOrigin] = useState("https://blog.learnwithriko.my.id");
  const [tab, set] = useState(0);
  const [copied, mark] = useState("");
  useEffect(() => {
    const frame = requestAnimationFrame(() => setOrigin(location.origin));
    return () => cancelAnimationFrame(frame);
  }, []);
  const items = snippets(origin);
  async function copy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      mark(key);
    } catch {
      mark("error");
    }
  }
  return (
    <div className="terminal space-y-4 p-5">
      <p>
        {l(
          "Coba URL ini. Untuk Bruno, pisahkan bagian Pre Request dan Tests ke panel masing-masing.|Try this URL. In Bruno, paste the Pre Request and Tests parts into their respective panels.",
        )}
      </p>
      <p>GET {origin}/api/practice/products?limit=10&amp;offset=0</p>
      <div className="row">
        {items.map(([label], i) => (
          <button
            key={label}
            className="chip"
            aria-pressed={tab === i}
            data-testid={"api-snippet-" + i}
            onClick={() => {
              set(i);
              mark("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <pre tabIndex={0}>{items[tab][1]}</pre>
      <div className="row">
        <button className="chip" data-testid="api-snippet-copy" onClick={() => copy("code", items[tab][1])}>
          {l(copied === "code" ? "Tersalin ✓|Copied ✓" : "Salin Kode|Copy code")}
        </button>
        <button className="chip" data-testid="api-base-copy" onClick={() => copy("base", origin + "/api/practice")}>
          {l(copied === "base" ? "Tersalin ✓|Copied ✓" : "Salin semua URL base|Copy base URL")}
        </button>
        <a className="action" data-testid="api-snippet-download" download="practice.json" href="/api/practice/openapi.json">
          {l("Unduh OpenAPI JSON|Download OpenAPI JSON")}
        </a>
        {copied === "error" && <span role="alert">{l("Pilih dan salin teks secara manual.|Select and copy manually.")}</span>}
      </div>
    </div>
  );
}

export function Theory() {
  const l = useConsoleText();
  return (
    <>
      <section id="basics" className="panel space-y-5">
        <h2 className={heading}>{l("Belajar Dasar API|API basics")}</h2>
        <p>
          {l(
            "Bayangkan kamu memesan makan. Kamu pelanggan, API pelayan, server dan database dapurnya. API menyepakati cara memesan dan bentuk jawaban. Shop bisa membaca stok, aplikasi lain bisa terhubung, QA bisa menguji tanpa klik layar.|You order food. The API is your waiter, the server and database are the kitchen. This contract lets Shop read stock, other apps connect and QA test without clicking through screens.",
          )}
        </p>
        <div className="lesson-flow">
          {[
            ["01 · Client →", "Browser / Postman · Request → Method + URL + Header + Body"],
            [
              "02 · API Server ↔ Database",
              l("Periksa izin lalu baca atau simpan data.|Check permissions, then read or write data."),
            ],
            ["03 · Response → Client", "Status + Header + JSON (GET)"],
          ].map(([title, body], i) => (
            <details open className="panel" key={title}>
              <summary data-testid={"api-flow-" + i}>{title}</summary>
              {body}
            </details>
          ))}
        </div>
        <h3>{l("Bedah URL · pilih segmen|URL anatomy · pick a segment")}</h3>
        <div className="lesson-url">
          {[
            ["https://", "Protocol · HTTPS"],
            ["blog.learnwithriko.my.id", l("Domain · nama server|Domain · server name")],
            [
              "/api/practice/products/123",
              l("Path · lokasi produk. 123 adalah path param.|Path · resource location. 123 is a path parameter."),
            ],
            ["?limit=10&search=kabel", l("Query · filter untuk daftar /products|Query · filters for the /products list")],
          ].map(([part, hint], i) => (
            <details key={part}>
              <summary data-testid={"api-url-" + i}>{part}</summary>
              {hint}
            </details>
          ))}
        </div>
        <p>
          {l(
            "Endpoint menggabungkan method dan path. GET /api/practice/products membaca katalog. Parameter header seperti Accept menentukan format yang diminta.|An endpoint pairs method and path. GET /api/practice/products reads the catalog. A header parameter like Accept requests a format.",
          )}
        </p>
        <div className={grid}>
          <div className="panel space-y-2">
            <h3>Request ↗</h3>
            <code>Accept: application/json</code>
            <p>
              {l(
                "Header seperti label amplop. Content-Type menjelaskan isi, User-Agent mengenalkan pengirim. Body adalah isi paket, biasanya JSON.|Headers label the envelope. Content-Type describes the body, User-Agent identifies the client. The payload is often JSON.",
              )}
            </p>
            <p>
              {l(
                "Cookie seperti gelang sesi yang dikirim otomatis oleh browser. Untuk Bearer, pasang kartu akses sendiri di Authorization. Token bisa berupa JWT. Lab memakai token acak.|Browsers send session cookies automatically. You attach a Bearer credential to Authorization. A token may be a JWT. This lab uses random tokens.",
              )}
            </p>
            <code>Authorization: Bearer &lt;token&gt;</code>
          </div>
          <div className="panel space-y-2">
            <h3>Response ↙</h3>
            <code>Content-Type: application/json</code>
            <p>
              {l(
                "Status seperti lampu lalu lintas. Baca juga header dan isi jawabannya.|Status is a traffic light. Read the headers and body too.",
              )}
            </p>
            {[
              "2xx · OK",
              "3xx · Redirect",
              "4xx · " + l("input atau izin|input or permission"),
              "5xx · " + l("gangguan server|server error"),
            ].map((v) => (
              <p className="font-mono" key={v}>
                {v}
              </p>
            ))}
          </div>
        </div>
        <table className="w-full text-left text-sm">
          <tbody>
            <tr>
              <th>{l("Wajib|Required")}</th>
              <td>POST / PUT · name, price, stock, category, availableDate + description (PUT)</td>
              <td>400 / 422</td>
            </tr>
            <tr>
              <th>{l("Opsional|Optional")}</th>
              <td>GET · search, offset, limit</td>
              <td>offset=0 · limit=10</td>
            </tr>
          </tbody>
        </table>
        <p>
          {l(
            "Endpoint privat perlu sesi cookie atau Bearer. Tandai kolom wajib di OpenAPI atau BRD agar tim tahu apa yang perlu diuji saat hilang. Parameter opsional yang dilewatkan memakai nilai bawaan.|Private endpoints require a session cookie or Bearer. Mark required fields in OpenAPI or the BRD to agree on missing-field tests. Omitted optional parameters use defaults.",
          )}
        </p>
      </section>
      <section id="methods" className="space-y-4">
        <h2 className={heading}>{l("Method & Perbandingan|Compare methods")}</h2>
        <p>
          {l(
            "Frekuensi ini gambaran umum. Contoh perubahan memakai sesi aktif dan ID produk buatanmu.|Frequency is indicative. For changes, use an active session and your own product ID.",
          )}
        </p>
        <div className={grid}>
          {lessons.map(([name, desc, positive, a, b], i) => (
            <article className="panel space-y-3" key={name}>
              <div className="row">
                <Method name={name} />
                <small>
                  {l(
                    i < 2
                      ? "Sangat sering dipakai|Very common"
                      : i === 5
                        ? "Cukup jarang / spesifik|Specialized"
                        : "Sering dipakai|Common",
                  )}
                </small>
              </div>
              <h3>{l(desc)}</h3>
              <code>✓ {positive}</code>
              <details>
                <summary data-testid={"api-spoiler-" + name.toLowerCase()}>
                  {l("Coba pikir dulu - Lihat 2 contoh skenario negatif ▾|Think first - Reveal two negative cases ▾")}
                </summary>
                <p>{l(a)}</p>
                <p>{l(b)}</p>
                <a className="action" data-testid={"api-more-" + i} href="#negative">
                  {l("Lihat skenario negatif lainnya →|More negative cases →")}
                </a>
              </details>
            </article>
          ))}
        </div>
        <div className={grid}>
          {["PUT", "PATCH"].map((name, i) => (
            <div key={name} className="terminal p-4">
              <b>
                {name} · {l(i ? "ubah harga|change price" : "ganti semua|replace all")}
              </b>
              <pre>
                {"{\n"}
                <span className={i ? "opacity-70" : "text-sky-300"}>{'  "name": "Monitor",\n'}</span>
                <strong className="text-sky-300">{'  "price": 9000,\n'}</strong>
                <span className={i ? "opacity-70" : "text-sky-300"}>{'  "stock": 7\n'}</span>
                {"}"}
              </pre>
            </div>
          ))}
        </div>
        <p>
          {l(
            "Ilustrasi tiga kolom. Biru berarti dikirim. Di lab, PUT juga perlu category, description dan availableDate.|Three-field illustration. Blue means sent. Lab PUT also requires category, description and availableDate.",
          )}
        </p>
      </section>
      <section id="scripts" className="space-y-4">
        <h2 className={heading}>{l("Anatomi & Snippet|Anatomy & snippets")}</h2>
        <div className="panel space-y-4">
          <h3>{l("Kenapa 200 saja tidak cukup?|Why is 200 not enough?")}</h3>
          <code className="terminal block p-4">{'200 OK   ✕   {"success":false,"data":[]}'}</code>
          <p>
            {l(
              "Assertion adalah pemeriksaan bukti otomatis. Kalau cuma cek 200, tes di atas lolos padahal operasi gagal. Ini false positive. Cek juga pemilik data.|Assertions check evidence automatically. A status-only test passes despite failure. That is a false positive. Verify ownership too.",
            )}
          </p>
          <h3>8 · API testing best practices</h3>
          <ol className={grid}>
            {best.map((v, i) => (
              <li key={v}>
                {i + 1}. {l(v)}
              </li>
            ))}
          </ol>
        </div>
        <div className="lesson-flow">
          {[
            "1 · Pre-request · " + l("siapkan variabel|set variables"),
            "2 · Request → Response",
            "3 · Post-response · " + l("uji dan simpan ID|assert and save ID"),
          ].map((v) => (
            <strong className="panel" key={v}>
              {v}
            </strong>
          ))}
        </div>
        <Examples />
      </section>
    </>
  );
}

export function Bank({ busy, tryCase }: { busy: boolean; tryCase: (method: string, path: string, scenario: Scenario) => void }) {
  const l = useConsoleText();
  const [verb, setVerb] = useState("");
  const [risk, setRisk] = useState("");
  const [open, setOpen] = useState<number[]>([]);
  const rows = challenges
    .map(([method, index, title, q, answer, trial], id) => ({ method, index, title, q, answer, trial, id }))
    .filter((r) => (!verb || r.method === verb) && (!risk || risks[r.index] === risk));
  return (
    <section id="negative" className="panel space-y-4">
      <h2 className={heading}>{l("Bank Skenario Negatif|Negative scenarios")}</h2>
      <p>
        {l(
          "Gunakan sesi aktif dan data valid untuk kolom lain, kecuali saat menguji izin.|Use a valid session and valid remaining fields unless testing access.",
        )}
      </p>
      {[methods, risks].map((options, i) => (
        <div className="row" key={i}>
          {["", ...options].map((v, j) => (
            <button
              className="chip"
              key={v}
              aria-pressed={(i ? risk : verb) === v}
              data-testid={"api-bank-filter-" + i + "-" + j}
              onClick={() => {
                (i ? setRisk : setVerb)(v);
                setOpen([]);
              }}
            >
              {l(v || "Semua|All")}
            </button>
          ))}
        </div>
      ))}
      <div className="row">
        <button className="action" data-testid="api-bank-expand" onClick={() => setOpen(rows.map((r) => r.id))}>
          {l("Buka semua|Expand all")}
        </button>
        <button className="action" data-testid="api-bank-collapse" onClick={() => setOpen([])}>
          {l("Tutup semua|Collapse all")}
        </button>
      </div>
      {!rows.length && <p>{l("Tidak ada skenario yang cocok.|No matches.")}</p>}
      {rows.map(({ method, title, q, answer, trial, id }) => (
        <article key={id} className="space-y-2 border-t border-rule pt-3">
          <h3>
            <Method name={method} /> {l(title)}
          </h3>
          <p>{l(q)}</p>
          <button
            className="action"
            data-testid={"api-answer-" + id}
            aria-expanded={open.includes(id)}
            onClick={() => setOpen(open.includes(id) ? open.filter((k) => k !== id) : [...open, id])}
          >
            {l(open.includes(id) ? "Tutup jawaban ▴|Hide answer ▴" : "Buka jawaban ▾|Show answer ▾")}
          </button>
          {open.includes(id) && (
            <>
              <code className="terminal block p-3">{answer}</code>
              {trial && (
                <button
                  className="chip"
                  disabled={busy}
                  data-testid={"api-try-" + id}
                  onClick={() =>
                    tryCase(method, trial.path, { ...trial, label: title, expected: [400], code: "VALIDATION_ERROR" })
                  }
                >
                  {l("Uji di Workbench ↑|Try in Workbench ↑")}
                </button>
              )}
            </>
          )}
        </article>
      ))}
    </section>
  );
}
