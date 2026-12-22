"use client";
import { useEffect, useState } from "react";
import { copyText } from "../../../../public/public-copy.js";
import { useLab } from "../client";

export function RegistrationLocators() {
  const { t, toast } = useLab();
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    const root = document.querySelector(".reg-lab");
    if (!root) return;
    const refresh = () => {
      const next = Array.from(
        document.querySelectorAll<HTMLElement>('[data-testid^="reg-"]'),
        (el) => el.dataset.testid!,
      );
      setIds((previous) => (previous.join() === next.join() ? previous : next));
    };
    const observer = new MutationObserver(refresh);
    observer.observe(root, { childList: true, subtree: true });
    observer.observe(document.body, { childList: true });
    const frame = requestAnimationFrame(refresh);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);
  return (
    <div
      data-inspector-control
      className="hidden min-w-0 basis-full group-has-[[name=inspector]:checked]/lab:block"
    >
      <h3 className="mb-2 font-semibold">
        {t("Locator aktif", "Active locators")} · {ids.length}
      </h3>
      <div className="flex max-h-52 flex-wrap gap-2 overflow-y-auto">
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            data-testid={"locator-" + id}
            className="rounded-md border border-rule bg-paper p-2 font-mono text-xs"
            onClick={async () => {
              try {
                await copyText('[data-testid="' + id + '"]');
                toast(t("Locator disalin.", "Locator copied."));
              } catch {
                toast(id);
              }
            }}
          >
            {id}
          </button>
        ))}
      </div>
    </div>
  );
}
