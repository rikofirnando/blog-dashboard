import { resourceRoutes } from "@/server/auth/resource-routes";

export const runtime = "nodejs";
const routes = resourceRoutes("interviews");
export const GET = routes.published;
