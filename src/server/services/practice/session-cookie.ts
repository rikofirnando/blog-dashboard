import "server-only";
import { cookies } from "next/headers";
import { sessionProfile, sessionSeconds } from "./auth";
import { readPracticeSettings } from "./workspace";

export const practiceCookie = "practice_session";

export function practiceSessionCookie(token: string) {
  const secure = process.env.APP_URL?.startsWith("https://") ?? process.env.NODE_ENV === "production";
  return practiceCookie + "=" + token + "; Path=/; HttpOnly; SameSite=Lax; Max-Age="
    + (token ? sessionSeconds : 0) + (secure ? "; Secure" : "");
}

export async function practiceTokenForSwagger() {
  if (!(await readPracticeSettings()).enabled) return undefined;
  const token = (await cookies()).get(practiceCookie)?.value;
  return await sessionProfile(token) ? token : undefined;
}
