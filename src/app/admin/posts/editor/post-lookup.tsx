"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { field, request } from "../../client";

type Result = { id: string; title: string; permalink: string };
export function PostLookup({ label, language, published, exclude, onPick }:
  { label: string; language?: string; published?: boolean; exclude?: string; onPick: (item: Result) => void }) {
  const [q, setQuery] = useState("");
  const [items, setItems] = useState<Result[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!q.trim()) return;
    let active = true;
    const timer = setTimeout(() => {
      const parameters = new URLSearchParams({ q: q.trim(), limit: "8" });
      if (language) parameters.set("language", language);
      if (published) parameters.set("status", "published");
      request<Result[]>("/api/admin/posts?" + parameters).then((list) => {
        if (active) { setItems(list.filter((item) => item.id !== exclude)); setError(""); }
      }).catch((reason: Error) => { if (active) setError(reason.message); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [q, language, published, exclude]);

  return <div className="space-y-2">
    <label className="block">{label}<input className={field} value={q} maxLength={100}
      onChange={(event) => { setQuery(event.target.value); setItems([]); }} /></label>
    {error && <p role="alert">{error}</p>}
    {!!q && <ul className="space-y-1">{items.map((item) => <li key={item.id}>
      <Button variant="outline" className="w-full justify-start whitespace-normal text-left"
        onClick={() => { setQuery(""); setItems([]); onPick(item); }}>{item.title}</Button>
    </li>)}</ul>}
  </div>;
}
