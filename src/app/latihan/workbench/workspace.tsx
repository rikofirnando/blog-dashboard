import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { base, parameters, statuses, type Endpoint, type Scenario } from "@/lib/practice/endpoints";
import { assertions, curl, parseBody, pretty, requestPath, type Result } from "@/lib/practice/console";
import type { PracticeProfile } from "@/lib/practice/schemas";
import { control } from "../common";
import { useLab } from "../client";
import { Method } from "./guide";
import { useConsoleText } from "./text";

type Login = { token: string; profile: PracticeProfile };
type Props = {
  initialScenario?: Scenario; e: Endpoint; revision: number; token?: string; cookie: boolean; authorize: () => void;
  busy: boolean; pending: (value: boolean) => void; install: (value: Login) => void;
  finish: (status: number,ms: number) => void; history: string[];
};
const labels: Record<number,string> = {200:"OK",201:"Created",400:"Bad Request",401:"Unauthorized",403:"Forbidden",404:"Not Found",409:"Conflict",422:"Unprocessable Content",429:"Too Many Requests",500:"Internal Server Error"};
const statusText = (status: number) => status + " " + (labels[status] ?? "");
function Tabs({ names, value, change, prefix }: { names: string[]; value: string; change: (name:string) => void; prefix:string }) {
  return <div className="row" role="tablist" aria-label={prefix}>{names.map((name,i) =>
    <button key={name} role="tab" aria-selected={name===value} tabIndex={name===value?0:-1} className="chip"
      data-testid={`api-${prefix}-${name.split(" ")[0].toLowerCase()}-tab`} onClick={() => change(name)}
      onKeyDown={event => {
        if (!["ArrowRight","ArrowLeft","Home","End"].includes(event.key)) return;
        event.preventDefault();
        const next = event.key==="Home"?0:event.key==="End"?names.length-1:(i+(event.key==="ArrowRight"?1:-1)+names.length)%names.length;
        change(names[next]);
        (event.currentTarget.parentElement?.children[next] as HTMLElement)?.focus();
      }}>{name}</button>)}</div>;
}

function Json({ source }: { source: string }) {
  const tokens = source.split(/("(?:[^"\\]|\\.)*"\s*:?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?)/g);
  return <pre data-testid="api-response-body" tabIndex={0}>{tokens.map((token,i) => i%2 ?
    <span key={i} className={token.endsWith(":")?"text-sky-300":token.startsWith('"')?"text-emerald-300":"text-amber-200"}>{token}</span> : token)}</pre>;
}

export function Workspace({ initialScenario, e,revision,token,cookie,authorize,busy,pending,install,finish,history }: Props) {
  const { t,href,toast } = useLab();
  const loc = useConsoleText();
  const first = e.scenarios[0];
  const [scenario, setScenario] = useState(initialScenario ?? first);
  const [params, update] = useState(scenario.params ?? {});
  const [body, edit] = useState(scenario.body ? pretty(scenario.body) : "");
  const [origin, setOrigin] = useState("");
  const [visibleRevision, reveal] = useState(-1);
  const show = revision === visibleRevision;
  const [result, receive] = useState<Result>();
  const [login, save] = useState<Login>();
  const [failure, fail] = useState(false);
  const [checks, evaluate] = useState<ReturnType<typeof assertions>>([]);
  const lock = useRef(false);
  const schema = t("Contoh & Schema","Example & Schema");
  const jsonTab = "Body (JSON)";
  const initialTab = first.body ? jsonTab : "Parameters";
  const [tab, switchTab] = useState(e.path.includes("{id}") && !scenario.params?.id ? "Parameters" : initialTab);
  const [output, inspect] = useState(schema);
  const path = requestPath(e, params);
  const parsed = first.body ? parseBody(body) : { error: undefined, formatted: undefined };
  const command = path ? curl(e, origin+path, first.body ? body : undefined, token && !["/auth/login","/auth/register"].includes(e.path) ? show ? token : "<YOUR_TOKEN>" : undefined) : "";
  const destination = e.tag==="Orders"?"/orders":e.tag==="Cart"?"/cart":"/shop";
  useEffect(() => {
    const frame = requestAnimationFrame(() => setOrigin(location.origin));
    return () => cancelAnimationFrame(frame);
  }, []);
  function preset(s: Scenario) {
    setScenario(s);
    update(s.params ?? {});
    edit(s.body ? pretty(s.body) : "");
    switchTab(s.params && !s.params.id && e.path.includes("{id}") ? "Parameters" : initialTab);
    reveal(-1);
    receive(undefined); save(undefined); fail(false); inspect(schema);
  }
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); toast(t("Tersalin","Copied")); }
    catch { toast(t("Gagal menyalin. Pilih teks secara manual.","Copy failed. Select text manually.")); }
  }
  async function send() {
    if (!path || parsed.error || lock.current) return;
    if ((e.tag==="System" || (e.method==="DELETE" && (e.tag!=="Products" || params.id!=="1"))) &&
      !confirm(t("Hapus data ini di workspace aktif?","Delete this data in the active workspace?"))) return;
    lock.current = true;
    pending(true); fail(false); save(undefined); receive(undefined);
    try {
      const start = performance.now();
      const response = await fetch(path, {
        method: e.method, cache: "no-store", mode: "same-origin", redirect: "error",
        headers: { Accept: "application/json", ...(first.body && { "Content-Type":"application/json" }),
          ...(token && { Authorization:"Bearer "+token }) },
        body: first.body ? body : undefined,
      });
      const raw = await response.text();
      const ms = performance.now()-start;
      const json = e.method==="HEAD" ? null : JSON.parse(raw);
      const actual = { status: response.status, ms, kb: (new TextEncoder().encode(raw).length/1024).toFixed(2),
        headers: Object.fromEntries(response.headers), bodyLength: raw.length, json };
      evaluate(assertions(e,scenario,actual,params));
      if (e.path==="/auth/login" && response.ok && json.data?.access_token) {
        save({ token: json.data.access_token, profile: json.data.user });
        json.data.access_token = "••••••";
      }
      receive(actual); inspect(e.method==="HEAD"?"Headers":jsonTab); reveal(-1);
      finish(response.status,ms);
    } catch { fail(true); } finally { pending(false); lock.current=false; }
  }
  const fields = Object.fromEntries(e.fields.split(" ").map(key => [key,"…"]));
  return <div id="api-request" tabIndex={-1} className="min-w-0 scroll-mt-24 space-y-4">
    <div className="panel space-y-4">
      <div className="row"><Method name={e.method}/><code className="text-sm font-semibold">{base+e.path}</code>
        <button className="action" data-testid="api-copy-path-button" onClick={() => copy(path ?? base+e.path)}>{t("Salin path","Copy path")}</button>
        <small>{e.public?"Public":"Auth Bearer"}</small></div>
      <h3 className="text-xl font-bold">{loc(e.title)}</h3>
      <p className="border-l-2 border-accent pl-3 text-sm text-muted"><strong className="block text-accent">{t("Kenapa ini diuji?","Why test this?")}</strong>{loc(e.why)}</p>
      <div className="row">{(initialScenario ? [...e.scenarios,initialScenario] : e.scenarios).map((s,i) => <button key={s.label} className="chip" disabled={busy} data-testid={"api-scenario-"+i} aria-pressed={scenario===s} onClick={() => preset(s)}>{loc(s.label)}</button>)}</div>
      <fieldset className="min-w-0 space-y-4 border-t border-rule pt-4" disabled={busy}>
        <Tabs names={["Parameters","Headers",...(first.body?[jsonTab]:[]),"cURL"]} prefix="request" value={tab} change={switchTab}/>
        {tab==="Parameters" && <div className="grid gap-3 sm:grid-cols-2">{parameters(e).map(p =>
          <label key={p.name} className="min-w-0 text-sm"><strong>{p.name}</strong> · {p.in} · {p.schema.type} {p.required && " · required"}
            <input className={control} required={p.required} data-testid={"api-param-"+p.name.toLowerCase()+"-input"} value={params[p.name] ?? ""} onChange={event => update({...params,[p.name]:event.target.value})}/>
            <small className="text-muted">{loc(p.description)}</small></label>)}
          {!parameters(e).length && <p className="text-sm text-muted">{t("Tanpa parameter.","No parameters.")}</p>}</div>}
        {tab==="Headers" && <div className="font-mono text-sm">Accept: application/json<br/>{first.body && <>Content-Type: application/json<br/></>}
          Authorization: {token?"Bearer ••••••":cookie?"Cookie · practice_session":"—"} <button className="action" onClick={authorize}>{t("Buka Authorize","Open Authorize")}</button></div>}
        {tab===jsonTab && <div className="space-y-2">
          <textarea aria-label="JSON" data-testid="api-body-input" rows={10} spellCheck={false} autoComplete="off" className={control+" font-mono text-sm"} value={body} onChange={event => edit(event.target.value)}/>
          <div className="row"><Button variant="outline" disabled={!!parsed.error} data-testid="api-format-button" onClick={() => edit(parsed.formatted!)}>Format JSON</Button>
            <button className="action" onClick={() => edit(pretty(scenario.body))}>{t("Reset contoh","Reset example")}</button></div>
        </div>}
        {tab==="cURL" && <div className="space-y-2"><pre className="terminal p-4">{command}</pre>
          <div className="row"><button disabled={!command} className="action" data-testid="api-copy-curl-button" onClick={() => copy(command)}>{t("Salin cURL","Copy cURL")}</button>
            {token && !["/auth/login","/auth/register"].includes(e.path) && <label><input type="checkbox" checked={show} onChange={() => reveal(show ? -1 : revision)}/> {t("Tampilkan token","Show token")}</label>}</div></div>}
        {(!path || parsed.error) && <p role="alert" className="text-sm text-[var(--color-danger)]">{parsed.error ?? t("Isi ID angka di Parameters.","Enter a numeric ID in Parameters.")}</p>}
      </fieldset>
      <div className="row"><Button disabled={busy || !path || !!parsed.error} onClick={send} data-testid="api-execute-button">
        {busy && <span className="size-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"/>}{t("Kirim Request","Send request")}</Button>
        <Button variant="outline" disabled={busy} onClick={() => preset(first)} data-testid="api-reset-button">Reset</Button>
        <small className="text-muted">HTTP {scenario.expected.join(" / ")}</small></div>
      {failure && <p role="alert">{t("Respons JSON tidak tersedia. Cek koneksi lalu coba lagi.","No JSON response. Check your connection and retry.")}</p>}
    </div>
    <section className="terminal space-y-4 p-4 sm:p-5" aria-label="Response">
      {result && <div className="row text-sm tabular-nums" role="status">
        <strong data-testid="api-response-status" className={result.status<300?"text-emerald-300":"text-rose-300"}>{statusText(result.status)}</strong>
        <span data-testid="api-response-time">{result.ms.toFixed(1)} ms</span><span>{result.kb} KB</span>
        {e.method!=="HEAD" && <button className="action" data-testid="api-copy-json-button" onClick={() => copy(pretty(result.json))}>{t("Salin JSON","Copy JSON")}</button>}
        {login && <button className="action" data-testid="api-install-token-button" onClick={() => { install(login); save(undefined); }}>{t("Pasang access_token ke Authorize","Apply access_token to Authorize")}</button>}
        <Link className="action" href={href(destination)} data-testid="api-verify-link">{t("Verifikasi di","Verify in")} {destination==="/cart"?t("Keranjang","Cart"):destination==="/orders"?"Orders":"Shop"} →</Link>
      </div>}
      <Tabs prefix="response" value={output} names={result?[jsonTab,"Headers",schema]:[schema]} change={inspect}/>
      {output===schema || !result ? <>
        <p className="text-xs leading-6 text-slate-300">{statuses(e).map(statusText).join(" · ")}</p>
        {e.method==="HEAD" ? <p>{e.fields} · 0 bytes</p> : <Json source={pretty(scenario.code ? { success:false, data:null,error:{code:scenario.code,message:"…",details:null},meta:null } :
          { success:true, data:e.list?[fields]:fields, error:null, meta:e.list?{limit:10,offset:0,total:1}:null })}/> }
      </> : e.method==="HEAD" && output!== "Headers" ? <pre data-testid="api-response-body"/> : <Json source={pretty(output==="Headers"?result.headers:result.json)}/>}
    </section>
    {result && <section className="panel space-y-3"><h4 className="font-bold">QA · Auto-Assertion</h4>
      <ul className="space-y-2 font-mono text-xs" data-testid="api-assertion-list">{checks.map(({value,label}) =>
        <li key={label}><strong className={value?"text-accent":"text-[var(--color-danger)]"}>{value?"✓ PASS":"✕ FAIL"}</strong>　{label}</li>)}</ul></section>}
    <details className="panel text-sm" data-testid="api-history-panel"><summary className="font-semibold">{t("Riwayat Request","Request history")} ({history.length})</summary>
      {history.map((line,i) => <p key={i} className="mt-2 font-mono">{line}</p>)}</details>
  </div>;
}
