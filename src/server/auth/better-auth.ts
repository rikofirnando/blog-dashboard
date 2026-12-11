import { betterAuth } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { symmetricEncrypt } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Transaction } from "../services/security";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { captcha, twoFactor } from "better-auth/plugins";
import { getDb } from "@/db/client";
import { betterAuthAccounts, betterAuthSessions, betterAuthTwoFactors, betterAuthVerifications, users } from "@/db/schema";
import { checkPassword, hashPassword } from "./crypto";

const internalSession = {
  id: "dashboard-internal-session",
  endpoints: {
    mintFactorSession: createAuthEndpoint.serverOnly({
      method: "POST", body: z.object({ userId: z.uuid() }),
    }, async (ctx) => {
      const user = await ctx.context.internalAdapter.findUserById(ctx.body.userId);
      if (!user) throw APIError.fromStatus("UNAUTHORIZED");
      const session = await ctx.context.internalAdapter.createSession(user.id);
      if (!session) throw APIError.fromStatus("INTERNAL_SERVER_ERROR");
      await setSessionCookie(ctx, { session, user }, true);
      return { token: session.token };
    }),
  },
};

function createAuth(tx?: Transaction) {
  return betterAuth({
    appName: "Blog Dashboard",
    telemetry: { enabled: false },
    baseURL: process.env.APP_URL,
    secret: process.env.AUTH_SECRET,
    database: drizzleAdapter(tx ?? getDb(), {
      provider: "pg", transaction: !tx,
      schema: { user: users, session: betterAuthSessions, account: betterAuthAccounts, verification: betterAuthVerifications, twoFactor: betterAuthTwoFactors },
    }),
    advanced: { database: { generateId: "uuid" }, useSecureCookies: true, ipAddress: { disableIpTracking: true } },
    user: { fields: { image: "avatarUrl" } },
    emailAndPassword: {
      enabled: true, disableSignUp: true, password: { hash: hashPassword, verify: ({ hash, password }) => checkPassword(hash, password) },
    },
    plugins: [
      internalSession,
      twoFactor({ issuer: "Blog Dashboard", allowPasswordless: true, totpOptions: { digits: 6, period: 30 },
        schema: { user: { fields: { twoFactorEnabled: "totpEnabled" } } }, backupCodeOptions: { amount: 8 },
      }),
    ],
  });
}

let auth: ReturnType<typeof createAuth> | undefined;
export const getBetterAuth = () => auth ??= createAuth();

export async function verifyTurnstile(token: string, secretKey: string) {
  const origin = new URL(process.env.APP_URL!);
  const plugin = captcha({ provider: "cloudflare-turnstile", secretKey,
    endpoints: ["/portal-challenge"], allowedHostnames: [origin.hostname],
  });
  const result = await plugin.onRequest!(new Request(new URL("/api/auth/portal-challenge", origin), {
    headers: { "x-captcha-response": token },
  }), (await getBetterAuth().$context) as unknown as Parameters<NonNullable<typeof plugin.onRequest>>[1]);
  return !result?.response;
}

export async function verifyBetterAuthTotp(tx: Transaction, userId: string, secret: string, code: string) {
  // The signed plugin session and factor row exist only inside the app's security transaction.
  const instance = createAuth(tx);
  const context = await instance.$context;
  const cipher = await symmetricEncrypt({ key: context.secretConfig, data: "base32:" + secret });
  await tx.insert(betterAuthTwoFactors).values({ userId, secret: cipher, backupCodes: "[]" });
  const { headers, response } = await instance.api.mintFactorSession({ body: { userId }, returnHeaders: true });
  const sessionCookie = headers.getSetCookie().find((cookie) => cookie.startsWith(context.authCookies.sessionToken.name + "="));
  if (!sessionCookie) throw new Error("Sesi verifikasi Authenticator tidak tersedia.");
  try {
    await instance.api.verifyTOTP({ body: { code }, headers: new Headers({ Cookie: sessionCookie.split(";")[0] }) });
    return true;
  } catch (error) {
    if (!(error instanceof APIError) || error.statusCode >= 500) throw error;
    return false;
  } finally {
    await tx.delete(betterAuthSessions).where(eq(betterAuthSessions.token, response.token));
    await tx.delete(betterAuthTwoFactors).where(eq(betterAuthTwoFactors.userId, userId));
  }
}
