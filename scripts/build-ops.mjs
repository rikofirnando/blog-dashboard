import { build } from "esbuild";

await build({
  entryPoints: {
    migrate: "scripts/migrate.ts",
    "seed-admin": "scripts/seed-admin.ts",
    worker: "src/worker/index.ts",
  },
  outdir: "dist",
  bundle: true,
  platform: "node",
  target: "node22",
  packages: "external",
  format: "cjs",
});
