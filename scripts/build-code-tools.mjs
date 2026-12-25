import { cp, mkdir } from "node:fs/promises";
import { build } from "esbuild";

await mkdir("public/code-tools/pdf", { recursive: true });
await Promise.all([
  ...["pdf", "pdf.worker"].map((file) => cp("node_modules/pdfjs-dist/build/" + file + ".min.mjs", "public/code-tools/pdf/" + file + ".mjs")),
  ...["cmaps", "standard_fonts", "iccs", "wasm"].map((dir) => cp("node_modules/pdfjs-dist/" + dir, "public/code-tools/pdf/" + dir, { recursive: true })),
  cp("node_modules/pdfjs-dist/LICENSE", "public/code-tools/pdf/LICENSE"),
]);

await build({
  entryPoints: {
    toolbar: "src/components/article/code-toolbar.ts",
    "single-select": "src/components/ui/single-select-dom.ts",
    "article-controls": "src/components/article/article-controls.ts",
  },
  outdir: "public/code-tools",
  bundle: true,
  splitting: true,
  format: "esm",
  target: "es2022",
  minify: true,
  chunkNames: "chunks/[name]-[hash]",
});
