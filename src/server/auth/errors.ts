export class AuthError extends Error {
  constructor(public status: number, public body: { error: string; required?: string; retryAfter?: number; retryAfterSeconds?: number; message?: string }) {
    super(body.error);
  }
}
export const unauthorized = () => new AuthError(401, { error: "UNAUTHORIZED" });
export const forbidden = (required: string) => new AuthError(403, { error: "FORBIDDEN", required });
export const conflict = (error: string) => new AuthError(409, { error });
