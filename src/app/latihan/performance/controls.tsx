"use client";

import { useState } from "react";
import { useLab } from "../client";
import { Button } from "@/components/ui/button";

export function Copy({ id, value, template = false }: { id: string; value: string; template?: boolean }) {
  const { t } = useLab();
  const [status, set] = useState("");
  return (
    <Button
      type="button"
      variant="outline"
      aria-live="polite"
      data-testid={"performance-" + id + "-copy-button"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set(t("Tersalin ✓", "Copied ✓"));
        } catch {
          set(t("Pilih teks dan salin manual", "Select and copy manually"));
        }
      }}
    >
      {status || (template ? t("Salin Template", "Copy template") : t("Salin Kode", "Copy code"))}
    </Button>
  );
}

type Guide = { id: string; name: string; code: string; steps: string[]; run: string };
export function Snippets({ guides }: { guides: Guide[] }) {
  const { t } = useLab();
  const [index, select] = useState(0);
  const { id, name, steps, code, run } = guides[index];
  return (
    <div className="perf-panel">
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("Pilih tool", "Choose tool")}>
        {guides.map((g, i) => (
          <Button
            key={g.id}
            variant={index === i ? "default" : "outline"}
            aria-pressed={index === i}
            data-testid={"performance-" + g.id + "-tab"}
            onClick={() => select(i)}
          >
            {g.name}
          </Button>
        ))}
      </div>
      <div key={id} data-testid={"performance-" + id + "-panel"}>
        <ol className="list-decimal pl-5 my-4">
          {steps.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3>{name}</h3>
          <Copy id={id} value={code} />
        </div>
        <pre translate="no" tabIndex={0}>
          <code>{code}</code>
        </pre>
        <h3>{t("Cara menjalankan", "How to run")}</h3>
        <p className="whitespace-pre-wrap">{run}</p>
      </div>
    </div>
  );
}

const rows = [
  ["GET", "/", 4137, 0, 21, 37, 38, 21.22, 4, 38, 20117.16, 40, 0],
  ["GET", "/blog", 1314, 0, 26, 47, 49, 25.69, 3, 49, 19749.39, 14.3, 0],
  ["POST", "/groups/create", 149, 0, 58, 100, 110, 59.1, 5, 109, 3273.26, 1.7, 0],
  ["GET", "/signin", 8199, 0, 26, 47, 49, 26.01, 3, 49, 20070.84, 68, 0],
  ["POST", "/signin", 8199, 0, 83, 120, 120, 82.56, 45, 120, 20082.7, 68, 0],
];
export function Locust() {
  const { t } = useLab();
  const [active, set] = useState(1);
  const tips = [
    t(
      "21.400 user aktif menjalankan skenario. Mereka bisa sedang membaca atau menunggu respons.",
      "21,400 users are active. They may be reading or waiting for responses.",
    ),
    t(
      "6 worker membagi simulasi. Cek CPU tiap worker sebelum menyalahkan server.",
      "6 workers share the simulation. Check their CPU before blaming the server.",
    ),
    t(
      "233,1 RPS untuk 21.400 user bisa berarti jeda panjang. Periksa think time, pacing dan waktu tunggu.",
      "233.1 RPS across 21,400 users may mean long pauses. Check think time, pacing and waits.",
    ),
    t(
      "0% gagal menurut pemeriksaan skrip. Pastikan isi respons juga divalidasi.",
      "0% failed under scripted checks. Validate response bodies too.",
    ),
    t(
      "Median POST /signin 83 ms vs GET 26 ms. Verifikasi kata sandi dan penulisan sesi bisa menjelaskan selisih ini. Cek trace dan SLA.",
      "Median POST /signin 83 ms vs GET 26 ms. Password verification and session writes may explain the gap. Check traces and SLA.",
    ),
    t(
      "POST /signin punya p95 dan p99 120 ms. Bandingkan ekor distribusi dengan SLA. Locust membulatkan bucket sehingga p99 110 bisa melebihi Max 109.",
      "POST /signin p95 and p99 are 120 ms. Compare the tail to SLA. Rounded Locust buckets can put p99 110 above Max 109.",
    ),
    t(
      "GET / berkisar 4–38 ms. Cek kestabilan lintas waktu dan Avg size 20117,16 byte untuk melihat biaya transfer.",
      "GET / spans 4–38 ms. Check stability over time and Avg size 20117.16 bytes for transfer cost.",
    ),
  ];
  function spot(n: number) {
    return (
      <button
        type="button"
        data-testid={"performance-hotspot-" + n + "-button"}
        aria-pressed={active === n}
        aria-controls="locust-note"
        aria-label={
          n + " · " + ["Users", "Workers", "RPS", "Failures", "Median", "p95 / p99", "Min / Max / Avg size"][n - 1]
        }
        onMouseEnter={() => set(n)}
        onFocus={() => set(n)}
        onClick={() => set(n)}
      >
        {n}
      </button>
    );
  }
  return (
    <div className="perf-locust">
      <div className="flex flex-wrap gap-4 p-4">
        {[
          "HOST http://api.initech.com",
          "STATUS RUNNING",
          "USERS 21400",
          "WORKERS 6",
          "RPS 233.1",
          "FAILURES 0%",
        ].map((x, i) => (
          <strong key={x}>
            {x} {i > 1 && spot(i - 1)}
          </strong>
        ))}
      </div>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Locust">
        <table>
          <thead>
            <tr>
              {[
                "Method",
                "Name",
                "Requests",
                "Fails",
                "Median",
                "95%ile",
                "99%ile",
                "Average",
                "Min",
                "Max",
                "Avg size",
                "Current RPS",
                "Current Failures/s",
              ].map((x, i) => (
                <th scope="col" key={x}>
                  {x} {i === 4 ? spot(5) : i === 5 ? spot(6) : i === 9 ? spot(7) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.slice(0, 2).join()}>
                {row.map((v, i) => (
                  <td key={i}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p role="status" id="locust-note">
        {active} / 7 · {tips[active - 1]}
      </p>
    </div>
  );
}
