"use client";

import { useId } from "react";
import { SingleSelect } from "@/components/ui/single-select";
import type { Option } from "./sidebar";

export function CategoryCombobox({ value, options, onChange }:
  { value: string | null; options: Option[]; onChange: (id: string | null) => void }) {
  const id = useId();
  return <div className="grid min-w-0 gap-2">
    <label htmlFor={id}>Kategori</label>
    <SingleSelect id={id} variant="surface" placeholder="Pilih kategori" className="flex min-w-0" value={value ?? ""} onValueChange={next => onChange(next || null)}
      data-testid="editor-artikel-kategori-combobox"
      searchable>
      <option value="">Pilih kategori</option>
      {options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
    </SingleSelect>
  </div>;
}
