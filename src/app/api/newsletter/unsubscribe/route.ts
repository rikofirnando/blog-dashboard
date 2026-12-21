import { newsletterAction } from "../response";

export const runtime = "nodejs";
export const GET = newsletterAction("unsubscribe");
export const POST = GET;
