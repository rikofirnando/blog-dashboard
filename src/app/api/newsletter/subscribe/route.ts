import { subscriptionInput } from "@/lib/newsletter";
import { AuthError } from "@/server/auth/errors";
import { details, input, validateOrigin } from "@/server/auth/http";
import { subscribe } from "@/server/services/newsletter";
import { newsletterHeaders } from "../response";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    validateOrigin(request);
    const { email } = await input(request, subscriptionInput, 1024);
    const status = await subscribe(email, details(request).ipHash);
    return Response.json({ status }, { headers: newsletterHeaders, status: status === "limited" ? 429 : 200 });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 503;
    return Response.json({ status: status === 400 ? "invalid" : "error" }, { headers: newsletterHeaders, status });
  }
}
