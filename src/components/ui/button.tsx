import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { twMerge } from "tailwind-merge";

const buttonVariants = cva(
  "inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus disabled:pointer-events-none disabled:opacity-50",
  { variants: { variant: {
    default: "bg-accent text-[var(--color-on-accent)] hover:opacity-90",
    outline: "border border-rule bg-card text-ink hover:border-accent",
    ghost: "text-ink hover:bg-[var(--color-hover)] hover:text-accent",
    destructive: "border border-[var(--color-danger)] text-[var(--color-danger)] hover:bg-[var(--color-hover)]",
  } }, defaultVariants: { variant: "default" } },
);

export function Button({ asChild, className, variant, type = "button", ...props }:
  React.ComponentPropsWithoutRef<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : "button";
  return <Component className={twMerge(buttonVariants({ variant }), className)} {...(!asChild && { type })} {...props} />;
}
