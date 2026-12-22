import { base, endpoints, parameters, type Endpoint, type Params, type Scenario } from "./endpoints";

export function requestPath(e: Endpoint, params: Params) {
  if (!endpoints.includes(e)) return null;
  const query = new URLSearchParams();
  let path = base + e.path;
  for (const p of parameters(e)) {
    const value = params[p.name];
    if (p.required) {
      if (!/^\d+$/.test(value)) return null;
      path = path.replace("{id}", value);
    } else if (value) query.set(p.name, value);
  }
  return path + (query.size ? "?" + query : "");
}

export const pretty = (value: unknown) => JSON.stringify(value, null, 2);
export function parseBody(source: string) {
  try { return { formatted: pretty(JSON.parse(source)) }; }
  catch (error) {
    const position = Number(String(error).match(/position (\d+)/)?.[1] ?? source.length);
    const lines = source.slice(0, position).split("\n");
    return { error: "JSON · Ln " + lines.length + ", Col " + (lines.at(-1)!.length + 1) };
  }
}

const quote = (input: string) => "'" + input.replaceAll("'", "'\\''") + "'";
export function curl(e: Endpoint, url: string, body?: string, token?: string) {
  const safe = body && e.tag === "Auth" ? pretty({ email: "<EMAIL>", password: "<PASSWORD>",
    ...(e.path === "/auth/register" && { name: "<NAME>", confirmPassword: "<PASSWORD>", acceptTerms: true }) }) : body;
  return [e.method === "HEAD" ? "curl -I" : "curl -X " + e.method, quote(url), "-H 'Accept: application/json'",
    (!e.public || token) && "-H " + quote("Authorization: Bearer " + (token || "<YOUR_TOKEN>")),
    safe && "-H 'Content-Type: application/json' --data-raw " + quote(safe),
  ].filter(Boolean).join(" ");
}

export type Result = { status: number; ms: number; kb: string; headers: Params; bodyLength?: number; json: unknown };
function record(value: unknown): value is Record<string,unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
export function assertions(e: Endpoint, scenario: Scenario, result: Result, params: Params) {
  const { status, headers, ms, json } = result;
  const envelope = record(json) ? json : {};
  const { success, data, error, meta } = envelope;
  const check = (value: boolean, label: string) => ({ value, label });
  const checks = [
    check(scenario.expected.includes(status), "HTTP " + status + " → " + scenario.expected.join(" / ")),
    check(/^application\/json(?:;|$)/i.test(headers["content-type"] ?? ""), "Content-Type · application/json"),
  ];
  if (e.method === "HEAD") {
    checks.push(check(result.bodyLength === 0, "body.length === 0"),check(headers["cache-control"] === "no-store","Cache-Control · no-store"));
    if (status === 200) checks.push(check(e.list ? /^\d+$/.test(headers["x-total-count"] ?? "") :
      headers["x-resource-id"] === String(Number(params.id)), e.fields));
  } else if (status >= 400 || scenario.code) {
    checks.push(check(success === false && data === null && meta === null && record(error) &&
      typeof error.code === "string" && typeof error.message === "string" && (!scenario.code || error.code === scenario.code),
    "error.code · " + (scenario.code ?? (record(error) ? error.code : "string"))));
  } else {
    const valid = (row: unknown) => record(row) && e.fields.split(" ").every(key => Object.hasOwn(row,key));
    checks.push(check(success === true && error === null && (e.list ? Array.isArray(data) && data.every(valid) : meta === null && valid(data)), "data" + (e.list ? "[]" : "") + " · " + e.fields));
    if (e.list) checks.push(check(record(meta) && Array.isArray(data) && meta.limit === Number(params.limit || 10) &&
      meta.offset === Number(params.offset || 0) && typeof meta.total === "number" && Number.isInteger(meta.total) && meta.total >= 0 &&
      data.length === Math.max(0, Math.min(meta.limit, meta.total - meta.offset)), "meta · limit / offset / total"));
  }
  checks.push(check(ms < 500, ms.toFixed(1) + " ms < 500 ms"));
  return checks;
}
