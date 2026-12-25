import "server-only";
import { sessionSeconds } from "./auth";

export const practiceCookie = "practice_session";

export function setPracticeSession(headers: Headers, token = "") {
  const secure = process.env.NODE_ENV === "production" || process.env.APP_URL?.startsWith("https://") ? "; Secure" : "";
  const attributes = "; HttpOnly; SameSite=Lax" + secure;
  headers.append("Set-Cookie", practiceCookie + "=" + token + "; Path=/api/practice" + attributes + "; Max-Age=" + (token ? sessionSeconds : 0));
  headers.append("Set-Cookie", practiceCookie + "=; Path=/" + attributes + "; Max-Age=0");
}
