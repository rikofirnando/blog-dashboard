import { join } from "node:path";
import { uploadsRoot } from "../../worker/storage";
import { notionId } from "../../lib/notion-input";
export const notionRoot = () => join(/*turbopackIgnore: true*/ uploadsRoot(), ".notion-import");
export const notionIncoming = () => join(/*turbopackIgnore: true*/ notionRoot(), "incoming");
export const notionArchives = (id: string) => join(/*turbopackIgnore: true*/ notionRoot(), "archives", notionId.parse(id));
export const notionExpiry = 7 * 86_400_000;
