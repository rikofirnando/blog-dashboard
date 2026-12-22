import { resourceRoutes } from "@/server/auth/resource-routes";

export const runtime = "nodejs";
const routes = resourceRoutes("interviews");
export const GET = routes.read;
export const PATCH = routes.update;
export const DELETE = routes.remove;
