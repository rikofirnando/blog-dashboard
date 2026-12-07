import { createUserInput } from "@/lib/auth-input";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { requirePermission } from "@/server/auth/session";
import { inviteUser, listUsers } from "@/server/services/user-admin";

export const GET = api(async (request) => {
  const actor = await requirePermission("user:manage", sessionToken(request));
  return json(await listUsers(actor));
});

export const POST = api(async (request) => {
  const token = sessionToken(request);
  await requirePermission("user:manage", token);
  validateOrigin(request);
  return json(await inviteUser(token, await input(request, createUserInput), details(request)), 201);
});
