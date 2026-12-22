"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { copyText } from "../../../../public/public-copy.js";
import { useLab } from "../client";
import { control } from "../common";
import { download } from "../form-mahasiswa/controls";
import { cases, columns, sheet } from "./sheet";
import { chapters, glossary } from "./data";

export function Jump() {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const sections = chapters.map((_, i) => document.getElementById("bab-" + (i + 1)));
    const track = () =>
      setActive(Math.max(0, sections.filter((el) => el && el.getBoundingClientRect().top < 190).length - 1));
    track();
    window.addEventListener("scroll", track, { passive: true });
    return () => window.removeEventListener("scroll", track);
  }, []);
  useEffect(() => {
    const pill = document.getElementById("qa-pill-" + active);
    const bar = pill?.parentElement;
    if (pill && bar) bar.scrollLeft = pill.offsetLeft - (bar.clientWidth - pill.offsetWidth) / 2;
  }, [active]);
  return (
    <nav className="qa-jumps motion-safe:scroll-smooth" aria-label="Daftar bab">
      {chapters.map((title, i) => (
        <a
          key={title}
          id={"qa-pill-" + i}
          data-testid={"qa-jump-" + (i + 1)}
          aria-current={i === active ? "location" : undefined}
          href={"#bab-" + (i + 1)}
        >
          {i + 1}. {title}
        </a>
      ))}
    </nav>
  );
}
function Copy({ text, label, id }: { text: string; label: string; id: string }) {
  const { t, toast } = useLab();
  const [copied, set] = useState(false);
  useEffect(() => {
    if (copied) {
      const timer = setTimeout(() => set(false), 2200);
      return () => clearTimeout(timer);
    }
  }, [copied]);
  return (
    <Button
      data-testid={"qa-copy-" + id}
      aria-live="polite"
      onClick={async () => {
        try {
          await copyText(text);
          set(true);
        } catch {
          toast(t("Salin secara manual dari contoh.", "Copy manually from the example."));
        }
      }}
    >
      {copied ? t("Tersalin ✓", "Copied ✓") : label}
    </Button>
  );
}
export function Messages({ items, id }: { items: string[][]; id: string }) {
  const [index, set] = useState(0);
  const { t } = useLab();
  return (
    <div className="qa-box">
      {items.length > 1 && (
        <div className="qa-actions" role="group" aria-label={id}>
          {items.map(([title], i) => (
            <Button
              variant={i === index ? "default" : "outline"}
              key={title}
              aria-pressed={i === index}
              onClick={() => set(i)}
              data-testid={"qa-" + id + "-tab-" + i}
            >
              {title}
            </Button>
          ))}
        </div>
      )}
      <pre data-testid={"qa-" + id + "-template"}>{items[index][1]}</pre>
      <Copy
        key={index}
        text={items[index][1]}
        id={id}
        label={
          id === "wa"
            ? t("Salin Pesan", "Copy message")
            : id === "email"
              ? t("Salin Email", "Copy email")
              : t("Salin Bug Report", "Copy bug report")
        }
      />
    </div>
  );
}
export function Csv({ all = false, rows = cases }: { all?: boolean; rows?: string[][] }) {
  const { t } = useLab();
  return (
    <Button
      variant="outline"
      data-testid={all ? "qa-all-download" : "qa-csv-download"}
      onClick={() =>
        download("test-case-mahasiswa.csv", new Blob([sheet(rows, true)], { type: "text/csv;charset=utf-8" }))
      }
    >
      {t("Unduh Template (.csv)", "Download template (.csv)")}
    </Button>
  );
}
export function Sheet() {
  const [index, set] = useState(0);
  const { t } = useLab();
  const rows = index === 0 ? cases : index === 1 ? cases.slice(0, 5) : cases.slice(5);
  return (
    <>
      <div className="qa-actions">
        {[t("Semua (10)", "All (10)"), t("Positif (5)", "Positive (5)"), t("Negatif (5)", "Negative (5)")].map(
          (title, i) => (
            <Button
              data-testid={"qa-filter-" + i}
              key={title}
              variant={index === i ? "default" : "outline"}
              aria-pressed={index === i}
              onClick={() => set(i)}
            >
              {title}
            </Button>
          ),
        )}
      </div>
      <div className="qa-scroll qa-sheet" tabIndex={0} role="region" aria-label="Contoh test case">
        <table data-testid="qa-sheet">
          <thead>
            <tr>
              {columns.map(([title], i) => (
                <th scope="col" key={title}>
                  <small>{String.fromCharCode(65 + i)}</small>
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row[0]}>
                {row.map((value, i) =>
                  i === 0 ? (
                    <th scope="row" key={i}>
                      {value}
                    </th>
                  ) : (
                    <td key={i} data-status={value}>
                      {value}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="qa-actions">
        <Copy
          key={index}
          text={sheet(rows, false)}
          id="sheet"
          label={t("Salin Format Sheet (TSV)", "Copy sheet (TSV)")}
        />
        <Csv rows={rows} />
      </div>
    </>
  );
}
export function Glossary() {
  const [search, set] = useState("");
  const { t } = useLab();
  const matches = glossary.filter((row) => row.join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <>
      <input
        className={control + " max-w-md rounded-full"}
        type="search"
        aria-label={t("Cari istilah", "Search glossary")}
        placeholder={t("Cari istilah, misalnya RCA…", "Search, e.g. RCA…")}
        value={search}
        data-testid="qa-glossary-search"
        onChange={(e) => set(e.target.value)}
      />
      <dl className="qa-grid">
        {matches.map(([term, meaning]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
      {!matches.length && <p role="status">{t("Istilah tidak ditemukan.", "No matches.")}</p>}
    </>
  );
}
