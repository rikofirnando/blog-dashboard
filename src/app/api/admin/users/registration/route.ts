import { adminRegistrationInput } from "@/lib/modern-auth";
import { api, details, input, json, sessionToken, validateOrigin } from "@/server/auth/http";
import { mutateRegistration, registrationAdminData } from "@/server/services/registration";

export const GET = api(async (request) => json(await registrationAdminData(sessionToken(request))));
export const POST = api(async (request) => {
  validateOrigin(request);
  return json(await mutateRegistration(sessionToken(request), await input(request, adminRegistrationInput), details(request)));
});
