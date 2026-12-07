import { forbidden } from "../auth/errors";
import { hasPermission, type Actor } from "../auth/session";

export function requirePostUpdate(actor: Actor, authorId: string | null) {
  if (hasPermission(actor, "post:update:any")) return;
  if (hasPermission(actor, "post:update:own") && authorId === actor.id) return;
  throw forbidden("post:update:any");
}

export function requirePostRead(actor: Actor, authorId: string | null) {
  if (hasPermission(actor, "post:read") || authorId === actor.id) return;
  throw forbidden("post:read");
}
