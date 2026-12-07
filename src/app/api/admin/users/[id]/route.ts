import { mutateUserInput, userId } from "@/lib/auth-input";
import { api, details, input, json, parseId, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission } from "@/server/auth/session";
import { mutateUser, userDetails } from "@/server/services/user-admin";

type Context = { params: Promise<{ id: string }> };

export const GET = api<Context>(async (request, { params }) => {
  await requirePermission("user:manage", sessionToken(request));
  return json(await userDetails(parseId((await params).id, userId)));
});

export const PATCH = api<Context>(async (request, { params }) => {
  const token = sessionToken(request);
  await requirePermission("user:manage", token);
  validateOrigin(request);
  const id = parseId((await params).id, userId);
  return json(await mutateUser(token, id, await input(request, mutateUserInput), details(request)));
});
