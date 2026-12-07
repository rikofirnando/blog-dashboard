import { feed } from "@/server/services/public-feeds";
export const GET = (request: Request) => feed(request, "atom");
