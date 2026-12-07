import { taxonomyCollection } from "@/server/auth/taxonomy-routes";

const collection = taxonomyCollection("categories");
export const GET = collection.GET;
export const POST = collection.POST;
