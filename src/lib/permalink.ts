import { slugify } from "./slugs";

export function automaticPermalink(title: string) {
  return slugify(title).slice(0, 80).replace(/-+$/, "") || "artikel";
}

export const bloggerArticlePath = (permalink: string) => "/" + permalink + ".html";
