"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { useLab } from "../client";
import { control, link } from "../common";
import { Combo, download, FileZone, Templates } from "./controls";
import {
  address,
  age,
  clubs,
  empty,
  example,
  fileError,
  genders,
  isRequired,
  keys,
  labels,
  receipt,
  tracks,
  validate,
  type Key,
  type Values,
  type Upload,
} from "./rules";
import "./form.css";

function focusReceipt(el: HTMLHeadingElement | null) {
  el?.focus();
}
export function Registration() {
  const { t, href, toast } = useLab();
  const [data, setData] = useState(empty);
  const [bug, setBug] = useState(false);
  const [seen, setSeen] = useState<Partial<Record<Key, boolean>>>({});
  const [attempt, setAttempt] = useState(false);
  const [rejected, setRejected] = useState<Partial<Record<Upload, string>>>({});
  const [dialog, setDialog] = useState<"reset" | "send">();
  const [loading, setLoading] = useState(false);
  const [proof, setProof] = useState<ReturnType<typeof receipt>>();
  const previousFocus = useRef<HTMLElement | null>(null);
  const timer = useRef<number>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const errors = { ...validate(data, bug, t), ...rejected };
  const invalid = keys.filter((k) => errors[k]);
  const required = keys.filter((k) => isRequired(k, data));
  const done = required.filter((k) => !errors[k]).length;
  const title = (key: Key) =>
    bug && key === "first-name" ? t("Nama Depna", "Frist name") : t(labels[key][0], labels[key][1]);
  const guide = (
    <Link data-testid="reg-guide-link" className={link} href={href("/qa-manual")}>
      {proof
        ? t("Kembali ke Panduan QA Manual", "Back to manual QA")
        : t("Baca panduan QA Manual", "Read the manual QA guide")}{" "}
      →
    </Link>
  );
  function start(values: Values) {
    setData(values);
    setProof(undefined);
    setSeen({});
    setRejected({});
    setAttempt(false);
    setDialog(undefined);
  }
  function update<K extends Key>(key: K, value: Values[K]) {
    setData((prev) => ({ ...prev, [key]: value }));
  }
  const touch = (key: Key) => setSeen((prev) => ({ ...prev, [key]: true }));
  const attrs = (key: Key) => ({
    id: "reg-" + key,
    "data-testid": "reg-" + key,
    "aria-invalid": !!((attempt || seen[key]) && errors[key]),
    "aria-describedby": "reg-help-" + key,
    onBlur: () => touch(key),
  });
  function field(key: Key, children: ReactNode, helper?: ReactNode, wide = false) {
    const locked = key === "domicile-address" && data["same-address"];
    const needed = isRequired(key, data);
    const checked = (attempt || seen[key]) && (!locked || !errors["home-address"]);
    const error = checked && errors[key];
    const label = (
      <>
        {title(key)} {checked && !error && <span className="text-[var(--color-success)]">✓</span>}
      </>
    );
    return (
      <div
        key={key}
        className={"reg-field " + (wide ? "col-span-full" : "")}
        data-state={checked ? (error ? "invalid" : "valid") : undefined}
        role="group"
        aria-labelledby={"label-" + key}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-sm font-semibold">
          {["club", "track", "gender"].includes(key) ? (
            <span id={"label-" + key}>{label}</span>
          ) : (
            <label id={"label-" + key} htmlFor={"reg-" + key}>
              {label}
            </label>
          )}
          <span className="reg-pill" data-required={needed}>
            {locked
              ? t("Terkunci (Read-only)", "Read-only")
              : needed
                ? t("* Wajib", "* Required")
                : t("Opsional", "Optional")}
          </span>
        </div>
        {children}
        <div className="mt-1 text-sm text-muted" id={"reg-help-" + key}>
          {!needed && !locked && <span>{t("Boleh dikosongkan", "May be left blank")} </span>}
          {helper}
          {error && (
            <p
              className="font-semibold text-[var(--color-danger)]"
              data-testid={"reg-" + key + "-error"}
              role="alert"
            >
              {error}
            </p>
          )}
        </div>
      </div>
    );
  }
  function input(
    key: "first-name" | "last-name" | "email" | "phone" | "birth-date" | "score",
    type = "text",
    helper?: ReactNode,
  ) {
    return field(
      key,
      <input
        {...attrs(key)}
        className={control}
        type={type}
        aria-required={isRequired(key, data)}
        inputMode={key === "score" ? "decimal" : undefined}
        value={data[key]}
        onChange={(e) => update(key, e.target.value)}
      />,
      helper,
    );
  }
  function choices(key: "gender" | "track" | "club", options: string[]) {
    return field(
      key,
      <div className="flex flex-wrap gap-2">
        {options.map((item, i) => {
          const selected = key === "club" ? data.club.includes(item) : data[key] === item;
          const id =
            "reg-" +
            key +
            "-" +
            (key === "gender" ? ["male", "female"][i] : item.toLowerCase().replace(/[^a-z]+/g, "-"));
          return (
            <label
              key={item}
              className={
                "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm " +
                (selected ? "border-accent bg-paper" : "border-rule")
              }
            >
              <input
                {...attrs(key)}
                id={id}
                data-testid={id}
                type={key === "club" ? "checkbox" : "radio"}
                name={key}
                value={item}
                checked={selected}
                onChange={() => {
                  if (key !== "club") update(key, item);
                  else if (!selected && data.club.length === 3)
                    toast(t("Pilih maksimal 3 UKM. Lepas satu dulu.", "Choose up to 3 clubs. Remove one first."));
                  else update(key, selected ? data.club.filter((c) => c !== item) : [...data.club, item]);
                }}
              />
              {item}
            </label>
          );
        })}
      </div>,
      key === "club" ? data.club.length + " / 3" : null,
      key !== "gender",
    );
  }
  function upload(key: Upload) {
    return field(
      key,
      <FileZone
        field={key}
        file={data[key]}
        attrs={attrs(key)}
        change={(file, multiple) => {
          const reason = multiple ? t("Pilih satu file saja.", "Select one file.") : file && fileError(file, t);
          setRejected((prev) => {
            const next = { ...prev };
            if (reason) next[key] = reason;
            else delete next[key];
            return next;
          });
          update(key, reason ? null : file);
          touch(key);
          if (reason) toast(reason);
        }}
      />,
    );
  }
  const years = age(data["birth-date"], new Date());
  const reset = dialog === "reset";
  if (proof)
    return (
      <section className="reg-lab reg-card" data-testid="reg-success">
        <h1
          className="col-span-full text-xl font-bold text-[var(--color-success)]"
          tabIndex={-1}
          ref={focusReceipt}
        >
          {t("✓ Pendaftaran Simulasi Berhasil", "✓ Simulation successful")}
        </h1>
        <div className="col-span-full">
          <strong className="font-mono text-2xl" data-testid="reg-success-number">
            {proof.number}
          </strong>{" "}
          · {proof.time}
        </div>
        <table className="col-span-full w-full table-fixed text-left text-sm">
          <tbody>
            {proof.rows.map(([name, value]) => (
              <tr key={name} className="border-b border-rule">
                <th className="w-2/5 py-3 pr-2">{name}</th>
                <td className="whitespace-pre-wrap">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="col-span-full flex flex-wrap items-center gap-3">
          <Button
            data-testid="reg-success-download"
            onClick={() =>
              download(
                proof.number + ".json",
                new Blob([JSON.stringify(proof, null, 2)], { type: "application/json" }),
              )
            }
          >
            {t("Unduh Bukti Pendaftaran", "Download receipt")} (.json)
          </Button>
          <Button
            variant="outline"
            data-testid="reg-new-btn"
            onClick={() => {
              start(empty);
              setBug(false);
            }}
          >
            {t("Daftar Ulang / Form Baru", "New form")}
          </Button>
          {guide}
        </div>
      </section>
    );
  return (
    <section className="reg-lab space-y-5">
      <header className="space-y-3">
        <span className="public-eyebrow">— {t("FORM SIMULASI", "SIMULATION")} · QA MANUAL & AUTOMATION</span>
        <h1 className="font-display text-4xl font-bold tracking-tight sm:text-6xl">
          {t("Form Pendaftaran", "Student")} <span className="text-accent">{t("Mahasiswa", "Registration")}</span>
        </h1>
        <p className="max-w-3xl text-muted">
          {t(
            "Arena latihan pengisian form lengkap yang terinspirasi dari the-internet.herokuapp.com — ada field wajib & opsional, validasi email, date picker, dropdown, upload & drag-drop berkas, hingga unduh template.",
            "Practice required and optional fields, email validation, dates, dropdowns, file drops and downloads. Inspired by the-internet.herokuapp.com.",
          )}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          {guide}
          <Button asChild variant="outline">
            <a href="#reg-files" data-testid="reg-files-link">
              {t("Unduh Template Berkas", "Download templates")} ↓
            </a>
          </Button>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <span>
            <b className="reg-pill" data-required="true">
              {t("* Wajib", "* Required")}
            </b>{" "}
            {t("Tidak boleh dikosongkan", "Must be filled")}
          </span>
          <span>
            <b className="reg-pill">{t("Opsional", "Optional")}</b> {t("Boleh dikosongkan", "May be left blank")}
          </span>
        </div>
      </header>
      <form
        noValidate
        autoComplete="off"
        data-testid="reg-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (loading || dialog) return;
          setAttempt(true);
          if (invalid.length) {
            toast(t("Periksa kembali isian form.", "Check your entries."));
            requestAnimationFrame(() => document.getElementById("reg-summary")?.focus());
            return;
          }
          previousFocus.current = document.activeElement as HTMLElement;
          setDialog("send");
        }}
      >
        <fieldset disabled={loading} className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center gap-3 rounded-card border border-rule bg-card p-4">
            <label className="min-w-48 flex-1 text-sm font-semibold">
              {done} / {required.length} {t("field wajib terisi valid", "valid required fields")}
              <progress
                className="block h-2 w-full"
                data-testid="reg-progress"
                max={required.length}
                value={done}
              />
            </label>
            <Button data-testid="reg-autofill-btn" onClick={() => start(example())}>
              {t("Isi Contoh Valid (Auto-Fill)", "Auto-fill valid example")}
            </Button>
            <Button
              variant="outline"
              data-testid="reg-reset-btn"
              onClick={(e) => {
                previousFocus.current = e.currentTarget;
                setDialog("reset");
              }}
            >
              {t("Reset Form", "Reset form")}
            </Button>
            <label className="flex w-full items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                className="reg-switch"
                role="switch"
                data-testid="reg-bug-mode-toggle"
                checked={bug}
                onChange={(e) => setBug(e.target.checked)}
              />
              {t("Mode Simulasi Bug (Latihan QA Manual)", "Bug simulation mode (Manual QA)")}
            </label>
            {bug && (
              <div className="text-sm">
                <p>
                  {t(
                    "5 bug sengaja diaktifkan. Coba exploratory testing dan tulis bug report sebelum membuka jawaban.",
                    "5 intentional bugs. Explore and report them before revealing the answers.",
                  )}
                </p>
                <details>
                  <summary className={link + " cursor-pointer"} data-testid="reg-bug-spoiler">
                    {t("Lihat daftar bug tersembunyi", "Reveal hidden bugs")}
                  </summary>
                  {t(
                    "Email tanpa @ lolos, tanggal lahir masa depan diterima, label Nama Depan salah ketik, penghitung catatan kelebihan satu karakter, dan ikon dokumen rusak.",
                    "Missing @ accepted, future birth dates accepted, first name typo notes counter off by one, and broken document icon.",
                  )}
                </details>
              </div>
            )}
          </div>
          <section className="reg-card">
            <h2>01 · {t("Data Pribadi", "Personal details")}</h2>
            {input("first-name")}
            {input("last-name")}
            {input("email", "email")}
            {input("phone", "tel", "08 / +628 · 10–14 digit")}
            {input(
              "birth-date",
              "date",
              years >= 15 && years <= 80
                ? t("Umur: " + years + " tahun", "Age: " + years)
                : "15–80 " + t("tahun", "years"),
            )}
            {choices("gender", genders)}
          </section>
          <section className="reg-card">
            <h2>02 · {t("Alamat", "Addresses")}</h2>
            {field(
              "home-address",
              <textarea
                {...attrs("home-address")}
                className={control}
                maxLength={200}
                value={data["home-address"]}
                onChange={(e) => update("home-address", e.target.value)}
              />,
              data["home-address"].length + " / 200",
              true,
            )}
            {field(
              "same-address",
              <input
                {...attrs("same-address")}
                type="checkbox"
                checked={data["same-address"]}
                onChange={(e) => update("same-address", e.target.checked)}
              />,
              null,
              true,
            )}
            {field(
              "domicile-address",
              <textarea
                {...attrs("domicile-address")}
                className={control}
                {...address(data)}
                onChange={(e) => update("domicile-address", e.target.value)}
              />,
              data["same-address"] && <b>{t("Disalin otomatis", "Copied automatically")}</b>,
              true,
            )}
          </section>
          <section className="reg-card">
            <h2>03 · {t("Pilihan Akademik", "Academic choices")}</h2>
            {field(
              "school",
              <Combo attrs={attrs("school")} value={data.school} change={(s) => update("school", s)} />,
            )}
            {field(
              "major",
              <Combo major attrs={attrs("major")} value={data.major} change={(s) => update("major", s)} />,
            )}
            {choices("track", tracks)}
            {input("score", "text", "0–100")}
            {choices("club", clubs)}
            {field(
              "notes",
              <textarea
                {...attrs("notes")}
                className={control}
                maxLength={300}
                value={data.notes}
                onChange={(e) => update("notes", e.target.value)}
              />,
              <>
                {data.notes.length + Number(bug)} / 300{" "}
                <span tabIndex={0} className="group relative cursor-help" data-testid="reg-notes-tip">
                  ⓘ
                  <span
                    role="tooltip"
                    className="absolute bottom-full right-0 hidden w-40 rounded-md border border-rule bg-card p-2 shadow-lg group-hover:block group-focus:block"
                  >
                    {t("Ceritakan alasan memilih jurusan ini.", "Why did you choose this major?")}
                  </span>
                </span>
              </>,
              true,
            )}
          </section>
          <section className="reg-card" id="reg-files">
            <h2>04 · {t("Dokumen & Berkas", "Documents")}</h2>
            <Templates bug={bug} />
            {upload("file-required")}
            {upload("file-optional")}
            {field(
              "agree-terms",
              <input
                {...attrs("agree-terms")}
                type="checkbox"
                checked={data["agree-terms"]}
                onChange={(e) => update("agree-terms", e.target.checked)}
              />,
              null,
              true,
            )}
          </section>
          {attempt && invalid.length > 0 && (
            <div
              id="reg-summary"
              tabIndex={-1}
              role="alert"
              data-testid="reg-error-summary"
              className="rounded-card border border-current p-4 text-[var(--color-danger)]"
            >
              <b>
                {invalid.length} {t("isian perlu diperbaiki", "fields to correct")}
              </b>
              {invalid.map((key) => (
                <a
                  key={key}
                  href={"#reg-" + key}
                  data-testid={"reg-jump-" + key}
                  className="block py-1 underline"
                  onClick={(e) => {
                    e.preventDefault();
                    const el =
                      document.getElementById("reg-" + key) ??
                      document.querySelector<HTMLElement>('[name="' + key + '"]');
                    el?.scrollIntoView({ block: "center" });
                    el?.focus({ preventScroll: true });
                  }}
                >
                  {title(key)} · {errors[key]}
                </a>
              ))}
            </div>
          )}
          <Button type="submit" className="w-full" disabled={loading} data-testid="reg-submit-btn">
            {loading ? (
              <span role="status">
                <span className="inline-block motion-safe:animate-spin">◌</span>{" "}
                {t("Memvalidasi formulir...", "Validating form...")}
              </span>
            ) : (
              t("Kirim Pendaftaran", "Submit registration")
            )}
          </Button>
        </fieldset>
      </form>
      <Modal
        testId="reg-dialog"
        open={!!dialog}
        title={reset ? t("Reset Form?", "Reset form?") : t("Periksa ulang data?", "Review details?")}
        description={
          reset
            ? t("Semua isian akan dihapus.", "All entries will be cleared.")
            : t("Pastikan hanya memakai data simulasi.", "Only use simulated data.")
        }
        onOpenChange={(open) => {
          if (!open) setDialog(undefined);
        }}
        returnFocus={() => previousFocus.current?.focus()}
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" data-testid="reg-cancel" onClick={() => setDialog(undefined)}>
            {reset ? t("Batal", "Cancel") : t("Kembali Edit", "Edit")}
          </Button>
          <Button
            data-testid="reg-confirm"
            disabled={loading}
            onClick={() => {
              if (reset) {
                start(empty);
                setBug(false);
                toast(t("Form telah dikosongkan", "Form cleared"));
                return;
              }
              setDialog(undefined);
              setLoading(true);
              timer.current = window.setTimeout(() => {
                setProof(receipt(data, t));
                setData(empty);
                setLoading(false);
              }, 1200);
            }}
          >
            {reset ? t("Ya, Reset", "Yes, reset") : t("Lanjut Kirim", "Confirm submission")}
          </Button>
        </div>
      </Modal>
    </section>
  );
}
