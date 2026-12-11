import { registrationInput } from "@/lib/modern-auth";
import { api, details, input, json, validateOrigin } from "@/server/auth/http";
import { recordRegistrationBlock, register } from "@/server/services/registration";

export const runtime = "nodejs";

export const POST = api(async (request) => {
  const context = details(request);
  try {
    validateOrigin(request);
    return json(await register(await input(request, registrationInput), context), 201);
  } catch (error) {
    await recordRegistrationBlock(error, context);
    throw error;
  }
});
