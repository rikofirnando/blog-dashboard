import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const option = (long, short) => {
  const assigned = args.find((value) => value.startsWith(long + "="));
  if (assigned) return assigned.slice(long.length + 1);
  const index = args.findIndex((value) => value === long || value === short);
  return index < 0 ? undefined : args[index + 1];
};

const appPort = option("--port", "-p") ?? process.env.PORT ?? "3000";
const workerPort = process.env.WORKER_HEALTH_PORT ?? (appPort === "3001" ? "3002" : "3001");
const health = process.env.WORKER_HEALTH_URL || "http://127.0.0.1:" + workerPort + "/health";
const env = {
  ...process.env,
  WORKER_HEALTH_PORT: workerPort,
  WORKER_HEALTH_URL: health,
  INTERNAL_APP_URL: process.env.INTERNAL_APP_URL || "http://127.0.0.1:" + appPort,
};
const children = new Set();
let stopping = false;

function stop(signal, code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill(signal);
}

function start(task, command) {
  const child = spawn(process.execPath, command, { stdio: "inherit", env });
  children.add(child);
  child.on("error", () => {
    console.error(task + " gagal dijalankan.");
    stop("SIGTERM", 1);
  });
  child.on("exit", (code, signal) => {
    children.delete(child);
    if (!stopping) {
      if (task === "Worker" && (signal || code !== 0)) console.error("Worker berhenti. Periksa konfigurasi database dan unggahan.");
      stop("SIGTERM", code ?? 1);
    }
  });
}

const exists = await fetch(health, { redirect: "error", signal: AbortSignal.timeout(800) })
  .then((response) => response.ok, () => false);
for (const [signal, exitCode] of [["SIGINT", 130], ["SIGTERM", 143]]) {
  process.on(signal, () => stop(signal, exitCode));
}
if (!exists) start("Worker", ["--import", "tsx", "src/worker/index.ts"]);
start("Next.js", ["node_modules/next/dist/bin/next", "dev", ...args]);
