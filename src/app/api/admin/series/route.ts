import { taxonomyCollection } from "@/server/auth/taxonomy-routes";

const collection = taxonomyCollection("series");
export const GET = collection.GET;
export const POST = collection.POST;
