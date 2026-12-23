import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { control } from "../common";
import { useLab } from "../client";
import { majors, size, type Upload } from "./rules";

export function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const templates = [
  [
    "template-surat-pernyataan-mahasiswa.txt",
    "SURAT PERNYATAAN MAHASISWA - SIMULASI\nNama fiktif: __________\nProgram studi: __________\nSaya menyatakan seluruh data ini hanya untuk latihan QA.\nTanggal: __________\nTanda tangan simulasi: __________",
  ],
  [
    "checklist-berkas-pendaftaran.txt",
    "CHECKLIST PENDAFTARAN SIMULASI\n[ ] Data fiktif dan alamat\n[ ] Asal sekolah dan program studi\n[ ] Berkas wajib PDF, JPG, JPEG atau PNG hingga 2 MB\n[ ] Sertifikat opsional\n[ ] Persetujuan",
  ],
];
export function Templates({ bug }: { bug: boolean }) {
  const { toast, t } = useLab();
  return (
    <div className="col-span-full space-y-2">
      <h3 className="font-bold">{t("Unduh Template Berkas", "Download templates")}</h3>
      {templates.map(([name, text], i) => {
        const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
        return (
          <button
            className="block w-full rounded-md border border-rule bg-paper p-3 text-left text-sm text-accent"
            type="button"
            key={name}
            data-testid={"reg-template-download-" + (i + 1)}
            onClick={() => {
              download(name, blob);
              toast(t("Template berhasil diunduh", "Template downloaded"));
            }}
          >
            {i === 0 && bug ? (
              <svg
                className="inline-block size-5"
                role="img"
                aria-label={t("Ikon rusak", "Broken icon")}
                data-testid="reg-broken-image"
                viewBox="0 0 24 24"
                stroke="currentColor"
                fill="none"
                strokeWidth="2"
              >
                <path d="M3 16V3h18v6M21 13v8H3M3 14l5-5 3 3M2 22L22 2" />
              </svg>
            ) : (
              "↓"
            )}{" "}
            {name} · {size(blob.size)}
          </button>
        );
      })}
      <p className="text-sm text-muted">
        {t(
          "TXT untuk dibaca. Untuk latihan unggah, gunakan PDF atau gambar simulasi. Berkas tetap di browser.",
          "Read the TXT files. Practice with a dummy PDF or image. Files stay in the browser.",
        )}
      </p>
    </div>
  );
}
export type Attributes = {
  id: string;
  "data-testid": string;
  "aria-invalid": boolean;
  "aria-describedby": string;
  onBlur: () => void;
};
export function FileZone({
  field,
  attrs,
  file,
  change,
}: {
  field: Upload;
  attrs: Attributes;
  file: File | null;
  change: (file: File | null, multiple?: boolean) => void;
}) {
  const { t } = useLab();
  const input = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLImageElement>(null);
  const [drag, setDrag] = useState(false);
  useEffect(() => {
    if (!file || !preview.current) return;
    const url = URL.createObjectURL(file);
    preview.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const id = "reg-" + field;
  return (
    <>
      <input
        {...attrs}
        ref={input}
        className="sr-only peer"
        type="file"
        accept=".pdf,.png,.jpg,.jpeg"
        data-testid={id + "-input"}
        onChange={(e) => {
          change(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        data-testid={id + "-dropzone"}
        className={
          "w-full rounded-md border-2 border-dashed p-5 text-sm peer-focus-visible:outline " +
          (drag ? "border-accent bg-accent/10" : "border-rule bg-paper")
        }
        onClick={() => input.current?.click()}
        onDragEnter={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          change(e.dataTransfer.files[0] ?? null, e.dataTransfer.files.length > 1);
        }}
      >
        <strong className="pointer-events-none block text-accent">↑ {t("Pilih File (Browse)", "Browse")}</strong>
        {t("atau tarik ke sini", "or drop here")} · PDF/JPG/PNG ≤ 2 MB
      </button>
      {file && (
        <div className="mt-2 rounded-md bg-paper p-3 text-sm" data-testid={id + "-card"}>
          {file.type.startsWith("image/") && (
            // eslint-disable-next-line @next/next/no-img-element -- local blob preview
            <img
              ref={preview}
              className="size-14 rounded-md object-contain"
              alt={t("Pratinjau lokal", "Local preview")}
            />
          )}
          <b>{file.name}</b> · {size(file.size)} <span className="rounded bg-card px-2">{file.type}</span>
          <div>
            <Button variant="ghost" data-testid={id + "-remove"} onClick={() => change(null)}>
              {t("Hapus", "Remove")}
            </Button>
            <Button variant="ghost" data-testid={id + "-replace"} onClick={() => input.current?.click()}>
              {t("Ganti", "Replace")}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

const schools = [
  "SMA Negeri 1 Bandung",
  "SMA Negeri 2 Jakarta",
  "SMK Negeri 1 Surabaya",
  "MA Negeri 1 Yogyakarta",
];
export function Combo({
  major = false,
  value,
  change,
  attrs,
}: {
  major?: boolean;
  value: string;
  change: (s: string) => void;
  attrs: Attributes;
}) {
  const { t } = useLab();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = major ? majors : schools;
  const options = list.filter((item) => item.toLowerCase().includes((major ? query : value).toLowerCase()));
  const id = attrs.id;
  function pick(item: string) {
    change(item);
    setOpen(false);
    attrs.onBlur();
    trigger.current?.focus();
  }
  function show() {
    setOpen(true);
    setActive(-1);
    setQuery("");
  }
  const optionId = (item: string) => id + "-option-" + list.indexOf(item);
  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setOpen(false);
          attrs.onBlur();
        }
      }}
    >
      {major && (
        <button
          type="button"
          {...attrs}
          ref={trigger}
          data-testid="reg-major-trigger"
          className={control + " text-left"}
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => (open ? setOpen(false) : show())}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              show();
            }
          }}
        >
          {value || t("-- Pilih jurusan --", "-- Select major --")} ▾
        </button>
      )}
      {(!major || open) && (
        <input
          {...attrs}
          id={major ? "reg-major-search" : id}
          data-testid={major ? "reg-major-search" : "reg-school-input"}
          aria-label={major ? t("Cari jurusan", "Search majors") : undefined}
          className={control}
          role="combobox"
          aria-autocomplete="list"
          aria-controls={id + "-list"}
          aria-expanded={open}
          aria-activedescendant={open && options[active] ? optionId(options[active]) : undefined}
          ref={(node) => {
            if (major) node?.focus();
          }}
          autoComplete="off"
          value={major ? query : value}
          onFocus={() => {
            if (!major) show();
          }}
          onChange={(e) => {
            setActive(-1);
            setOpen(true);
            if (major) setQuery(e.target.value);
            else change(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              trigger.current?.focus();
            }
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              setOpen(true);
              const next = Math.max(0, Math.min(options.length - 1, active + (e.key === "ArrowDown" ? 1 : -1)));
              setActive(next);
              if (options[next])
                document.getElementById(optionId(options[next]))?.scrollIntoView({ block: "nearest" });
            }
            if (e.key === "Enter" && open) {
              e.preventDefault();
              if (options[active]) pick(options[active]);
              else if (major && options.length) pick(options[0]);
              else setOpen(false);
            }
          }}
        />
      )}
      <ul
        hidden={!open || (!major && !options.length)}
        id={id + "-list"}
        role="listbox"
        aria-label={major ? "Program studi" : "Sekolah"}
        className="absolute z-20 max-h-52 w-full overflow-auto rounded-md border border-rule bg-card p-1 shadow-lg"
      >
        {open &&
          options.map((item, i) => (
            <li
              key={item}
              id={optionId(item)}
              data-testid={optionId(item)}
              role="option"
              aria-selected={value === item}
              className={
                "cursor-pointer rounded-md p-2 hover:bg-paper " + (active === i ? "bg-paper text-accent" : "")
              }
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(item)}
            >
              {item}
            </li>
          ))}
        {open && major && !options.length && <li role="presentation">{t("Tidak ada hasil", "No results")}</li>}
      </ul>
    </div>
  );
}
