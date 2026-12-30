"use client";

import { Check, Copy, GitBranch, Maximize2, Minus, Plus, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { copyText } from "../../../public/public-copy.js";
import { mermaidRenderConfig, mermaidRenderSource } from "./mermaid-source";

function subscribeTheme(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

type Diagram = { url: string; width: number };
type RenderResult = { key: string; diagram?: Diagram; error?: "syntax" | "unavailable" };

export function MermaidBlock({ code, source, locale }: { code: string; source: HTMLPreElement; locale: "id" | "en" }) {
  const dark = useSyncExternalStore(subscribeTheme, () => document.documentElement.dataset.theme === "dark", () => false);
  const rawId = useId();
  const renderCount = useRef(0);
  const [result, setResult] = useState<RenderResult>();
  const [showCode, setShowCode] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [copyState, setCopyState] = useState<"copied" | "failed">();
  const copyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dialog = useRef<HTMLDialogElement>(null);
  const enlarge = useRef<HTMLButtonElement>(null);
  const showSource = useCallback((node: HTMLDivElement | null) => {
    if (node) node.replaceChildren(source.cloneNode(true));
  }, [source]);
  const key = String(dark) + code;
  const ready = result?.key === key ? result : undefined;
  const diagram = ready?.diagram;
  const error = ready?.error;
  const codeVisible = showCode || !!error;
  const en = locale === "en";
  const title = en ? "Mermaid diagram" : "Diagram Mermaid";
  const copyLabel = copyState === "copied" ? en ? "Copied" : "Tersalin" : en ? "Copy" : "Salin";

  useEffect(() => {
    let active = true;
    const id = "mermaid-" + rawId.replace(/[^a-zA-Z0-9_-]/g, "") + "-" + ++renderCount.current;
    let errorKind: NonNullable<RenderResult["error"]> = "unavailable";

    async function render() {
      try {
        const [{ default: mermaid }, { default: purifier }] = await Promise.all([import("mermaid"), import("dompurify")]);
        if (!active) return;
        const config = mermaidRenderConfig(dark);
        mermaid.initialize({ startOnLoad: false, securityLevel: "strict", imageLabels: false });
        errorKind = "syntax";
        const { svg } = await mermaid.render(id, mermaidRenderSource(code), { config });
        if (!active) return;
        errorKind = "unavailable";
        const fragment = purifier.sanitize(svg, {
          USE_PROFILES: { svg: true, svgFilters: true },
          FORBID_TAGS: ["script", "iframe", "object", "embed", "foreignObject", "image"],
          FORBID_ATTR: ["onload", "onclick", "onerror", "onmouseover", "href", "xlink:href"],
          RETURN_DOM_FRAGMENT: true,
        });
        const graphic = fragment?.firstElementChild;
        if (!graphic || graphic.localName !== "svg") throw new Error("Missing SVG");
        const width = Number(graphic.getAttribute("viewBox")?.trim().split(/[\s,]+/)[2]);
        if (!Number.isFinite(width) || width <= 0) throw new Error("Missing SVG dimensions");
        // SVG image mode preserves vector quality without adding active SVG or styles to the page.
        const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(graphic));
        setResult({ key, diagram: { url, width } });
      } catch {
        document.getElementById("d" + id)?.remove();
        if (active) setResult({ key, error: errorKind });
      }
    }

    void render();
    return () => { active = false; };
  }, [code, dark, key, rawId]);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  async function copy() {
    clearTimeout(copyTimer.current);
    try {
      await copyText(code);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
    copyTimer.current = setTimeout(() => setCopyState(undefined), 2000);
  }

  const testId = (part: string) => `article-mermaid-${rawId.replace(/[^a-z0-9]/gi, "").toLowerCase()}-${part}`;
  const copyButton = (location: "card" | "dialog") => <button type="button" onClick={copy} data-testid={testId(location + "-copy-button")}>
    {copyState === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copyLabel}
  </button>;
  const closeLabel = en ? "Close" : "Tutup";

  return <div className="mermaid-card" data-testid={testId("card")}>
    <div className="mermaid-bar">
      <strong><GitBranch aria-hidden="true" />{title}</strong>
      <div className="mermaid-actions">
        <div className="mermaid-segments" role="group" aria-label={en ? "Diagram view" : "Tampilan diagram"}>
          <button type="button" data-testid={testId("diagram-button")} aria-pressed={!codeVisible} disabled={!!error} onClick={() => setShowCode(false)}>Diagram</button>
          <button type="button" data-testid={testId("source-button")} aria-pressed={codeVisible} onClick={() => setShowCode(true)}>{en ? "Source" : "Kode"}</button>
        </div>
        <button type="button" data-testid={testId("enlarge-button")} ref={enlarge} disabled={!diagram || codeVisible} aria-haspopup="dialog" onClick={() => {
          setZoom(1);
          dialog.current?.showModal();
        }}><Maximize2 aria-hidden="true" />{en ? "Enlarge" : "Perbesar"}</button>
        {copyButton("card")}
      </div>
    </div>
    <p className="sr-only" role="status">{copyState === "failed" ? en ? "Could not copy code" : "Kode gagal disalin" : copyState ? copyLabel : ""}</p>
    {error && <p className="mermaid-warning" role="status">
      {en ? "Diagram could not be rendered. Showing source code." : "Diagram belum dapat dirender — menampilkan kode sumber."}{" "}
      <small>{error === "syntax" ? en ? "Check the Mermaid syntax." : "Periksa sintaks Mermaid." : en ? "Renderer unavailable." : "Renderer tidak tersedia."}</small>
    </p>}
    <div className="mermaid-source article-code-block" data-code-read-only="" hidden={!codeVisible} ref={showSource} />
    <div className="mermaid-stage" hidden={codeVisible} aria-busy={!ready} tabIndex={diagram ? 0 : undefined}
      role={diagram ? "region" : undefined} aria-label={diagram ? title : undefined}>
      {diagram ? <div className="mermaid-graphic" role="img" aria-label={title}>
        {/* SVG is generated locally and stays vector at every scale. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={diagram.url} alt="" style={{ width: diagram.width, maxWidth: "100%", minWidth: Math.ceil(diagram.width * 0.75) }} />
      </div> : <div className="mermaid-skeleton" role="status" aria-label={en ? "Rendering diagram" : "Merender diagram"} />}
    </div>
    <dialog ref={dialog} className="mermaid-dialog" aria-label={title}
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      onClose={() => enlarge.current?.focus()}>
      <div className="mermaid-dialog-content">
        <div className="mermaid-bar">
          <strong>{title}</strong>
          <div className="mermaid-actions">
            <button type="button" aria-label={en ? "Zoom out" : "Perkecil zoom"} disabled={zoom <= 0.5}
              onClick={() => setZoom(value => Math.max(0.5, value - 0.25))}><Minus aria-hidden="true" /></button>
            <button type="button" aria-label={en ? "Reset zoom" : "Atur ulang zoom"} onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
            <button type="button" aria-label={en ? "Zoom in" : "Perbesar zoom"} disabled={zoom >= 3}
              onClick={() => setZoom(value => Math.min(3, value + 0.25))}><Plus aria-hidden="true" /></button>
            {copyButton("dialog")}
            <button type="button" onClick={() => dialog.current?.close()}><X aria-hidden="true" />{closeLabel}</button>
          </div>
        </div>
        <div className="mermaid-zoom-stage" role="region" aria-label={title} aria-busy={!ready} tabIndex={0}>
          {diagram && <div role="img" aria-label={title} className="mermaid-zoom-graphic" style={{ width: diagram.width * zoom }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={diagram.url} alt="" />
          </div>}
        </div>
      </div>
    </dialog>
  </div>;
}
