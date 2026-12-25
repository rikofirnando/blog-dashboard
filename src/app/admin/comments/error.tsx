"use client";

import { CollectionError } from "../ui/feedback";

export default function Error({ retry }: { retry: () => void }) {
  return <div className="mx-auto max-w-5xl p-4 sm:p-6">
    <CollectionError page="comments" message="Gagal memuat komentar." englishMessage="Could not load comments." reload={retry} />
  </div>;
}
