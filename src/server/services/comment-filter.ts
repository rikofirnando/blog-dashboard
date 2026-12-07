import type { CommentSettings } from "../../lib/comment-settings";

const substitutions: Record<string, string> = { "0": "o", "2": "z", "3": "e", "4": "a", "5": "s", "6": "g", "7": "t", "8": "b", "9": "g", "@": "a", "$": "s" };

function normalize(text: string, one = "i") {
  return text.normalize("NFKD").toLowerCase().replace(/[\p{M}\p{Cf}]/gu, "")
    .replace(/\b[a-z0-9](?:[.*_-][a-z0-9]){2,}\b/g, (word) => word.replace(/[.*_-]/g, ""))
    .replace(/[0-9@$]/g, (character) => character === "1" ? one : substitutions[character])
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function blockedText(text: string, words: string[]) {
  const padded = " " + text + " ";
  return words.some((word) => {
      const term = normalize(word);
      return term.length > 0 && padded.includes(" " + term + " ");
    });
}

const matchesDomain = (host: string, domain: string) => host === domain || host.endsWith("." + domain);

export function isBlockedComment({ name, email, website, body }: { name: string; email: string | null; website: string; body: string },
  { words, domains, blockCaps }: Pick<CommentSettings, "words" | "domains" | "blockCaps">) {
  const content = body.normalize("NFKC").replace(/\p{Cf}/gu, "");
  if (/<\/?[a-z][^>]*>/i.test(content) || /<\/?[a-z][^>]*>/i.test(name)) return true;
  if (/(\S)\1{7,}/iu.test(content) || /\b[bcdfghjklmnpqrstvwxyz]{18,}\b/i.test(content) ||
    /\b(?:asdf|qwer|zxcv|jkl;){2,}/i.test(content) || !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(content)) return true;
  const letters = content.match(/\p{L}/gu) ?? [];
  if (blockCaps && letters.length >= 10 && letters.filter((letter) => /\p{Lu}/u.test(letter)).length / letters.length >= 0.8) return true;
  const links = commentLinks(content);
  const linkedDomains = [...links, ...(website ? [website] : [])].flatMap((link) => {
    const url = URL.parse(/^https?:/i.test(link) ? link : "https://" + link);
    return url ? [url.hostname.replace(/\.$/, "")] : [];
  });
  if (email) {
    const host = email.split("@").at(-1)!.toLowerCase();
    if (domains.some((domain) => matchesDomain(host, domain))) return true;
  }
  if (linkedDomains.some((host) => /(?:^|[.-])(?:slot|togel|judol|gacor|casino|porn|bokep|xnxx|xvideos|xhamster|redtube)[a-z0-9-]*(?:\.|$)/i.test(host))) return true;
  if (linkedDomains.some((host) => domains.some((domain) => matchesDomain(host, domain)))) return true;
  return [name, body].some((text) => blockedText(normalize(text), words) || (text.includes("1") && blockedText(normalize(text, "l"), words)));
}

export function commentLinks(content: string) {
  return content.match(/(?:https?:\/\/|www\.)[^\s<]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|id|xyz|top|shop|info)(?=[\s/?:.,!?)]|$)/gi) ?? [];
}
