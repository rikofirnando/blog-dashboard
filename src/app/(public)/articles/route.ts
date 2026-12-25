import { Listing, listingQuery } from "../listing";

export const GET = (request: Request) => Listing({ query: listingQuery(request), section: "articles" }, request);
