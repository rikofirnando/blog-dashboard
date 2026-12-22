import { expect, it } from "vitest";
import { GET } from "@/app/api/practice/openapi.json/route";
import { assertions, curl, parseBody, requestPath } from "./console";
import { base, endpoints } from "./endpoints";
import { demoCredentials } from "./schemas";

const catalog = endpoints.find(e => e.list && e.tag === "Products")!;
const patch = endpoints.find(e => e.tag === "Products" && e.method === "PATCH")!;
const ok = { status: 200, headers: { "content-type": "application/json; charset=utf-8" }, ms: 42, kb: "1" };

it("exports only lab operations, with Zod input schemas and no credentials", async () => {
  const spec = await GET().json();
  expect(spec.openapi).toBe("3.1.0");
  expect(JSON.stringify(spec)).not.toContain(demoCredentials.password);
  const operations = Object.entries(spec.paths).flatMap(([path, methods]) =>
    Object.keys(methods as object).map(method => method.toUpperCase()+" "+path));
  expect(operations).toHaveLength(21);
  for (const e of endpoints) {
    expect(operations).toContain(e.method+" "+base+e.path);
    const op = spec.paths[base+e.path][e.method.toLowerCase()];
    expect(Boolean(op.requestBody)).toBe(!!e.scenarios[0].body);
    expect(op.security.length === 0).toBe(!!e.public);
    expect(e.path).toMatch(/^\/(auth|products|cart|checkout|orders|payments|workspace)(\/|$)/);
  }
  expect(spec.paths[base+"/cart/items"].post.requestBody.content["application/json"].schema.properties.quantity.maximum).toBe(99);
});

it("restricts paths and encodes query input without accepting arbitrary URLs", () => {
  for (const id of ["//example.org", "../", "1?x", "%2e", "https://example.org"]) expect(requestPath(patch,{id})).toBeNull();
  expect(requestPath({ ...catalog, path: "//example.org" },{})).toBeNull();
  expect(requestPath(catalog,{ search:"a&limit=101", other:"x" })).toBe(base+"/products?search=a%26limit%3D101");
  expect(requestPath(patch,{id:"1"})).toBe(base+"/products/1");
});

it("masks secrets in shell snippets and reports JSON syntax errors", () => {
  expect(curl(endpoints[0],"url",JSON.stringify(demoCredentials))).not.toContain(demoCredentials.password);
  expect(curl(patch,"url","{}")).toContain("<YOUR_TOKEN>");
  expect(parseBody("{").error).toContain("Ln 1");
  expect(parseBody('{"x":1}').formatted).toBe('{\n  "x": 1\n}');
});

it("checks pagination, field presence, content type and latency against the response", () => {
  const row = { id:1,name:"Keyboard",price:12,stock:1,isSeed:true };
  const json = { success:true,error:null,data:[row],meta:{limit:10,offset:0,total:1} };
  const check = (data: unknown, ms=42) => assertions(catalog,catalog.scenarios[0],{...ok,json:data,ms},{}).map(c => c.value);
  expect(check(json)).toEqual([true,true,true,true,true]);
  expect(check({...json,data:[{}],meta:null},500)).toEqual([true,true,false,false,false]);
  expect(assertions(catalog,catalog.scenarios[0],{...ok,json,headers:{}},{} )[1].value).toBe(false);
});

it("requires the actual validation or seed error, not just the HTTP status", () => {
  for (const e of [catalog,patch]) {
    const s = e.scenarios.find(s => s.code)!;
    const result = (code:string) => assertions(e,s,{...ok,status:s.expected[0],json:{ success:false,data:null,meta:null,error:{ code,message:"Test" } }},{}).every(c => c.value);
    expect(result(s.code!)).toBe(true);
    expect(result("INVALID_ORIGIN")).toBe(false);
  }
});

it("checks HEAD body and metadata independently", () => {
  const e = endpoints.find(item=>item.method==="HEAD" && item.list)!;
  const result = {...ok,json:null,bodyLength:0,headers:{...ok.headers,"cache-control":"no-store","x-total-count":"0"}};
  const pass = (r: typeof result) => assertions(e,e.scenarios[0],r,{}).every(c=>c.value);
  expect(pass(result)).toBe(true);
  expect(pass({...result,bodyLength:1})).toBe(false);
  expect(pass({...result,headers:{...result.headers,"x-total-count":""}})).toBe(false);
});
