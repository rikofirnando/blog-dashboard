import { api } from "@/server/auth/http";
import { deliverAsset } from "@/server/services/media-delivery";

const deliver = api<{ params: Promise<{ path: string[] }> }>(async (request, { params }) => {
  return deliverAsset(request, (await params).path.join("/"));
});

export const GET = deliver;
export const HEAD = deliver;
