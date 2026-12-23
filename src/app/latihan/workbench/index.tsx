"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { base, endpoints, tags, type Scenario, type Endpoint } from "@/lib/practice/endpoints";
import type { PracticeProfile } from "@/lib/practice/schemas";
import { control } from "../common";
import { useLab } from "../client";
import { progress } from "../progress";
import { Guide, Method, methods } from "./guide";
import { Workspace } from "./workspace";
import { useConsoleText } from "./text";
import { Theory, Bank } from "./theory";
import "./workbench.css";


function Lock({ active = false }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="4" y="10" width="16" height="11" rx="2"/><path d={active?"M7 10V7a5 5 0 0 1 10 0":"M7 10V7a5 5 0 0 1 10 0v3"}/>
  </svg>;
}
type Identity = { token: string; profile: PracticeProfile };

export function Workbench({ initialTag }: { initialTag: string }) {
  const { t, href, profile, refresh } = useLab();
  const loc = useConsoleText();
  const initial = tags.find(tag => tag.toLowerCase() === initialTag);
  const [filter, setFilter] = useState<string>(initial ?? "");
  const [active, setActive] = useState(endpoints.find(e => e.tag === (initial ?? "Products"))!);
  const [challenge,loadChallenge]=useState<{scenario:Scenario; key:number}>();
  const [verb, setVerb] = useState("");
  const [query, search] = useState("");
  const [compact, toggle] = useState(false);
  const [expanded, expand] = useState(false);
  const [busy, pending] = useState(false);
  const [identity, setIdentity] = useState<Identity>();
  const [expired, setExpired] = useState(false);
  const [revision, setRevision] = useState(0);
  function identify(value?: Identity) {
    setIdentity(value);
    setExpired(false);
    setRevision(previous => previous + 1);
  }
  const [history, remember] = useState<string[]>([]);
  const [done, mark] = useState(0);
  const modal = useRef<HTMLDialogElement>(null);
  const [checking, check] = useState(false);
  const [invalid, reject] = useState(false);
  const owner = expired ? undefined : identity?.profile ?? profile;
  const mismatch = !expired && identity && owner?.workspaceId !== profile?.workspaceId;
  const matches = endpoints.filter(e => (!verb || e.method===verb) && (!filter || filter === e.tag) &&
    [e.tag,e.method,base+e.path,e.title].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  function complete(step: number) {
    const saved = progress(step);
    mark(previous => step < 0 ? 0 : previous | saved);
  }
  useEffect(() => {
    const frame = requestAnimationFrame(() => complete(profile ? 1 : 0));
    return () => cancelAnimationFrame(frame);
  }, [profile?.workspaceId]); // eslint-disable-line react-hooks/exhaustive-deps
  function authorize() {
    reject(false);
    modal.current?.showModal();
  }
  function select(e: Endpoint, scenario?:Scenario) {
    if (busy) return;
    loadChallenge(old=>scenario?{scenario,key:(old?.key??0)+1}:undefined);
    setActive(e);
    expand(false);
    requestAnimationFrame(() => document.getElementById("api-request")?.focus());
  }
  function choose(tag: string) {
    if (busy) return;
    setVerb(""); setFilter(tag);
    search("");
    toggle(false);
    select(endpoints.find(e => e.tag === tag)!);
    requestAnimationFrame(() => document.getElementById("api-workbench")?.scrollIntoView());
  }
  async function verify(raw: string) {
    const token = raw.trim().replace(/^Bearer\s+/i,"");
    check(true);
    try {
      if (!/^[a-f\d]{64}$/i.test(token)) throw Error();
      const response = await fetch("/api/practice/auth/me", { headers: { Authorization: "Bearer " + token }, redirect: "error", cache: "no-store" });
      const json = await response.json();
      if (!response.ok || !json.success) throw Error();
      if (!modal.current?.open) return;
      identify({ token, profile: json.data });
      complete(3);
      modal.current.close();
    } catch { reject(true); } finally { check(false); }
  }
  return <div className="api-lab space-y-7">
    <Guide done={done} choose={choose} authorize={authorize} clear={() => complete(-1)}/>
    <Theory/>
    <dialog ref={modal} aria-labelledby="authorize-title" data-testid="api-authorize-dialog" className="panel m-auto w-[min(92vw,28rem)] text-ink backdrop:bg-slate-950/65" onClose={event => event.currentTarget.querySelector("form")?.reset()}>
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        void verify(String(new FormData(event.currentTarget).get("token")));
      }}>
        <div className="row justify-between"><h2 id="authorize-title" className="text-xl font-bold">Authorize</h2>
          <Button variant="ghost" aria-label={t("Tutup","Close")} onClick={() => modal.current?.close()}>✕</Button></div>
        <p>{owner ? owner.name + " · Workspace #" + owner.workspaceId : t("Belum login","Signed out")}</p>
        <label className="block">Bearer token<input name="token" type="password" autoComplete="off" required className={control} data-testid="api-token-input"/></label>
        {invalid && <p role="alert">{t("Token tidak valid atau sesi habis.","Invalid token or expired session.")}</p>}
        <div className="row">
          <Button type="submit" disabled={checking || busy} data-testid="api-token-submit">{checking ? "…" : t("Pasang token","Apply token")}</Button>
          {identity && <Button disabled={checking || busy} variant="outline" onClick={() => { identify(undefined); modal.current?.close(); }}>{t("Hapus Bearer","Remove Bearer")}</Button>}
          {profile ? <Button variant="outline" disabled={checking || busy} data-testid="api-cookie-button" onClick={() => {
            identify(undefined); complete(3); modal.current?.close(); refresh();
          }}>{t("Pakai akun lab","Use lab account")}</Button> : <Link className="action" href={href("/login")}>{t("Masuk","Sign in")}</Link>}
        </div>
        <p className="text-sm text-muted">{t("Tanpa Bearer, browser memakai cookie Akun lab. Gunakan workspace yang sama dengan Shop.","Without Bearer, the browser uses your lab cookie. Use the same workspace as Shop.")}</p>
      </form>
    </dialog>
    <section id="api-workbench" data-testid="api-workbench" className="scroll-mt-24 space-y-5">
      <div className="row justify-between">
        <div><h2 className="font-display text-3xl font-bold">API Workbench</h2>
          <p className="text-sm text-muted">{t("Tersinkron langsung dengan database simulasi Shop & Orders.","Connected to the Shop & Orders simulation database.")}</p></div>
        <Button data-testid="api-authorize-button" aria-haspopup="dialog" disabled={busy} variant="outline" className={owner?"selected":""} onClick={authorize}><Lock active={!!owner}/> Authorize {owner && (identity?"· Bearer":"· Cookie")}</Button>
      </div>
      {expired && <p className="panel" role="alert">{t("Bearer ditolak. Buka Authorize untuk mengganti atau menghapus token.","Bearer rejected. Open Authorize to replace or remove the token.")}</p>}
      {mismatch && <p role="alert" className="panel">{t("Workspace Bearer berbeda dari Shop. Pilih Pakai akun lab agar hasil terlihat di UI.","Bearer workspace differs from Shop. Use your lab account to see changes in the UI.")}</p>}
      <div className="row justify-between">
        <span className="font-mono text-xs text-muted">● Current Origin - Sandbox Lab</span>
        <div className="row">{methods.map(name => <button key={name} className="chip" data-testid={"api-method-"+name.toLowerCase()} aria-pressed={verb===name} disabled={busy} onClick={()=>{
          setVerb(verb===name?"":name); setFilter(""); search(""); expand(true);
          loadChallenge(undefined); if (verb!==name) setActive(endpoints.find(e=>e.method===name)!);
        }}><Method name={name}/></button>)}</div>
        <div className="row">{[t("Fokus","Focus"),t("Ringkas / Semua","Overview")].map((label,i) =>
          <button key={label} className="chip" data-testid={i?"api-overview-button":"api-focus-button"} aria-pressed={compact===!!i} onClick={() => toggle(!!i)}>{label}</button>)}</div>
      </div>
      <div className={compact?"space-y-5":"grid items-start gap-6 lg:grid-cols-[290px_minmax(0,1fr)]"}>
        <nav aria-label="Endpoints" className={"panel min-w-0 " + (compact?"":"lg:sticky lg:top-40 lg:max-h-[calc(100dvh-11rem)] lg:overflow-y-auto")}>
          {!compact && <Button variant="outline" className="w-full lg:hidden" aria-expanded={expanded} data-testid="api-picker-button" onClick={() => expand(!expanded)}>{t("Pilih Endpoint","Pick endpoint")} ({matches.length}) ⌄</Button>}
          <div className={"space-y-4 " + (!compact && !expanded?"hidden lg:block":"")}>
            <input className={control} type="search" data-testid="api-endpoint-search" value={query} aria-label={t("Cari endpoint","Search endpoints")} placeholder={t("Cari endpoint atau tag...","Search endpoints or tags...")} onChange={event => search(event.target.value)}/>
            <div className="row">{["", ...tags].map(tag => <button className="chip" key={tag} data-testid={"api-filter-"+(tag.toLowerCase()||"all")} aria-pressed={filter===tag} onClick={() => setFilter(tag)}>{tag || t("Semua","All")}</button>)}</div>
            {!matches.length && <p role="status">{t("Endpoint tidak ditemukan.","No matching endpoint.")}</p>}
            {tags.map(tag => {
              const group = matches.filter(e => e.tag === tag);
              if (!group.length) return null;
              const title = <span className="font-mono text-xs font-bold text-muted uppercase tabular-nums">{tag} · {group.length}</span>;
              const list = group.map(e => <button key={e.method+e.path} className="endpoint" data-testid={"api-endpoint-"+e.method.toLowerCase()+e.path.replaceAll("/","-").replace("{id}","id")} disabled={busy} aria-current={active===e} onClick={() => select(e)}>
                <Method name={e.method}/><span><code>{e.path}</code><small className="block text-xs text-muted">{loc(e.title)}</small>{compact && <small>{loc(e.why)}</small>}</span>{!e.public && <Lock/>}
              </button>);
              return compact ? <details key={tag} open className="rounded-md border border-rule p-3"><summary>{title}</summary>{list}</details> : <section key={tag}><h3>{title}</h3>{list}</section>;
            })}
          </div>
        </nav>
        <Workspace key={active.method+active.path+challenge?.key} initialScenario={challenge?.scenario} e={active} revision={revision} token={identity?.token} cookie={!!profile} authorize={authorize} busy={busy} pending={pending}
          install={value => { identify(value); complete(3); }}
          finish={(status,ms) => {
            remember(old => [active.method+" "+active.path+" · "+status+" · "+ms.toFixed(1)+" ms",...old].slice(0,8));
            if (status===401 && identity && !active.public) setExpired(true);
            if (status<300 && ["/auth/login","/auth/logout"].includes(active.path)) identify(undefined);
            if (!["GET","HEAD"].includes(active.method) || status===401) refresh();
            if (status<300 && active.path==="/auth/login") complete(1);
            if (active.tag!=="Auth" && (status<300 || status===400 || status===403)) complete(4);
          }} history={history}/>
      </div>
    </section>
    <Bank busy={busy} tryCase={(method,path,scenario)=>{
      const endpoint=endpoints.find(e=>e.method===method&&e.path===path);
      if(!endpoint||busy)return;
      setFilter("");setVerb("");search("");toggle(false);
      select(endpoint,scenario);
      requestAnimationFrame(()=>document.getElementById("api-request")?.scrollIntoView());
    }}/>
  </div>;
}
