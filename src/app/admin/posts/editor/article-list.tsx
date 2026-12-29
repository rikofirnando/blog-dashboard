"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/dialog";
import { LoadingRegion } from "../../ui/loading-region";
import { TableSkeleton } from "../../ui/skeleton";
import { field } from "../../client";
import { fetchPosts, PostsTable, type PostListRow } from "../posts-table";
import { ToolbarControl } from "./toolbar-controls";
import { ToolbarIcon } from "./toolbar-icons";

const pageSize = 20;

export function ArticleList({ close, open, canDelete, actorId, editAny, editOwn }: {
  close: () => void; open: (id: string) => void; canDelete: boolean; actorId: string; editAny: boolean; editOwn: boolean;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ query: string; page: number; rows: PostListRow[]; error?: string }>();
  const filters = new URLSearchParams(query.trim() ? { q: query.trim() } : {}).toString();
  const current = result?.query === filters && result.page === page ? result : undefined;

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchPosts(filters, page, pageSize, controller.signal)
        .then((rows) => { if (!controller.signal.aborted) setResult({ query: filters, page, rows }); })
        .catch((error: Error) => {
          if (!controller.signal.aborted) setResult({ query: filters, page, rows: [], error: error.message });
        });
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filters, page, revision]);

  return <Modal title="Daftar artikel" description="Cari artikel dan pilih judulnya untuk membuka editor."
    open onOpenChange={(visible) => { if (!visible) close(); }}>
    <div className="space-y-3">
      <input type="search" aria-label="Cari artikel" placeholder="Cari judul atau permalink" maxLength={100} className={field}
        value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
      {current?.error && <p role="alert">{current.error}</p>}
      {!current && <LoadingRegion testId="editor-article-list-loading"><TableSkeleton rows={4} cols={4} /></LoadingRegion>}
      <div hidden={!current || !!current.error}>
        <PostsTable key={filters} rows={current?.rows ?? []} canDelete={canDelete} filters={filters}
          actorId={actorId} editAny={editAny} editOwn={editOwn} rowOffset={(page - 1) * pageSize}
          onOpen={open} onRefresh={() => setRevision((current) => current + 1)} />
      </div>
      {(page > 1 || current?.rows.length === pageSize) && <div className="flex items-center justify-end gap-2">
        <ToolbarControl label="Halaman sebelumnya" variant="outline" disabled={page === 1}
          onClick={() => setPage(page - 1)}><ToolbarIcon name="previous" /></ToolbarControl>
        <span className="text-sm">{page}</span>
        <ToolbarControl label="Halaman berikutnya" variant="outline" disabled={current?.rows.length !== pageSize}
          onClick={() => setPage(page + 1)}><ToolbarIcon name="next" /></ToolbarControl>
      </div>}
    </div>
  </Modal>;
}
