"use client";

import { useId, useLayoutEffect, useRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { mountSingleSelect } from "./single-select-dom";

type Props = Omit<ComponentPropsWithoutRef<"select">, "multiple" | "size" | "onChange"> & {
  variant?: "solid" | "surface";
  size?: "sm" | "md" | "toolbar";
  triggerClassName?: string;
  placeholder?: string;
  searchable?: boolean;
  previews?: ReactNode[];
  triggerContent?: ReactNode;
  notifyOnReselect?: boolean;
  onValueChange?: (value: string, label: string) => void;
  "data-testid"?: string;
};

export function SingleSelect({ id, className, variant = "solid", size = "md", triggerClassName, placeholder, searchable, previews, triggerContent, notifyOnReselect,
  onValueChange, children, "data-testid": testId, ...props }: Props) {
  const generatedId = useId();
  const source = useRef<HTMLSelectElement>(null);
  const control = useRef<ReturnType<typeof mountSingleSelect>>(null);
  useLayoutEffect(() => {
    if (!source.current) return;
    const instance = mountSingleSelect(source.current);
    control.current = instance;
    return instance.destroy;
  }, [id, generatedId]);
  useLayoutEffect(() => { control.current?.sync(); });

  return <span className={className}>
    <select {...props} ref={source} id={id ?? generatedId} data-select-testid={testId} data-select-variant={variant} data-select-size={size}
      data-select-class={triggerClassName} data-placeholder={placeholder} data-select-search={searchable || undefined}
      data-select-reselect={notifyOnReselect || undefined} onChange={(event) => onValueChange?.(event.currentTarget.value, event.currentTarget.selectedOptions[0]?.label ?? "")}>{children}</select>
    {triggerContent && <span hidden data-single-select-display>{triggerContent}</span>}
    {previews && <span hidden data-single-select-previews>{previews.map((preview, index) => <span key={index}>{preview}</span>)}</span>}
  </span>;
}
