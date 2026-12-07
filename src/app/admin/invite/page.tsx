import { opaqueToken } from "@/lib/auth-input";
import { LinkForm } from "../link-form";

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const token = opaqueToken.safeParse((await searchParams).token);
  return <>
    <h1 className="font-display text-3xl font-bold">Atur kata sandi undangan</h1>
    {token.success ? <LinkForm token={token.data} endpoint="invite" /> : <p>Tautan tidak valid.</p>}
  </>;
}
