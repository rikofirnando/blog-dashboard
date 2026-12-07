import { taxonomyItem } from "@/server/auth/taxonomy-routes";

const item = taxonomyItem("series");
export const GET = item.GET;
export const PATCH = item.PATCH;
export const DELETE = item.DELETE;
