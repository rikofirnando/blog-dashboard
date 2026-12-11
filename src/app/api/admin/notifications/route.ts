import { notificationQuery, notificationReadInput } from "@/lib/dashboard-notifications";
import { api, details, input, json, query, sessionToken, validateOrigin } from "@/server/auth/http";
import { requireSession } from "@/server/auth/session";
import { markNotificationsRead, readNotifications } from "@/server/services/dashboard-notifications";

export const GET = api(async (request) => {
  const actor = await requireSession(sessionToken(request));
  return json(await readNotifications(actor, query(request, notificationQuery)));
});

export const PATCH = api(async (request) => {
  const actor = await requireSession(sessionToken(request));
  validateOrigin(request);
  await markNotificationsRead(actor, await input(request, notificationReadInput), details(request));
  return json({ ok: true });
});
