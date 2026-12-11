import { api, details, json } from "@/server/auth/http";
import { issueAuthChallenge } from "@/server/services/auth-policy";

export const GET = api(async (request) => json(await issueAuthChallenge(details(request))));
