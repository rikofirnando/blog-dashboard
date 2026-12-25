import { Listing, listingQuery } from "../../listing";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return Listing({ query: listingQuery(request), section: "category", keyName: (await params).slug }, request);
}
