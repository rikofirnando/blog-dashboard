import { profileInput, profilePhotoMaxBytes } from "@/lib/auth-input";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { requireSession } from "@/server/auth/session";
import { mutateProfile, profileDetails } from "@/server/services/profile";
import { listSessions } from "@/server/services/user-admin";

export const GET = api(async (request) => {
  const actor = await requireSession(sessionToken(request));
  const [profile, sessions] = await Promise.all([profileDetails(actor.id), listSessions(actor.id)]);
  return json({
    name: actor.name, email: actor.email, isSuperAdmin: actor.isSuperAdmin,
    totpEnabled: actor.totpEnabled, currentSession: actor.publicId,
    ...profile, sessions,
  });
});

export const PATCH = api(async (request) => {
  const token = sessionToken(request);
  await requireSession(token);
  validateOrigin(request);
  const result = await mutateProfile(token, await input(request, profileInput, Math.ceil(profilePhotoMaxBytes / 3) * 4 + 16_384), details(request));
  if ("token" in result) return json({ ok: true, recoveryCodes: result.recoveryCodes }, 200, result.token);
  if ("logout" in result && result.logout) return json(result, 200, "");
  return json(result);
});
