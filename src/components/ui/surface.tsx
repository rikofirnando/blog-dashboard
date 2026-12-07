import { twMerge } from "tailwind-merge";

export function Card({ className, ...props }: React.ComponentPropsWithoutRef<"section">) {
  return <section className={twMerge("rounded-card border border-rule bg-card p-5 sm:p-6", className)} {...props} />;
}

export function Table({ children }: { children: React.ReactNode }) {
  return <div className="overflow-x-auto rounded-card border border-rule bg-card">
    <table className="w-full text-left text-sm [&_th]:px-4 [&_th]:py-3 [&_td]:px-4 [&_td]:py-3 [&_tbody_tr]:border-t [&_tbody_tr]:border-rule">{children}</table>
  </div>;
}
