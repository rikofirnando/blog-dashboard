import { expect, it } from "vitest";
import { presentArticleHtml } from "./article-presentation";

const render = (html: string, afterParagraph?: number, minParagraphs = 4) => presentArticleHtml(html, "id", {
  middle: { afterParagraph, minParagraphs, attributes: {
    "data-ad-slot": "middle", "data-placement": "article_in_content", "data-testid": "article-middle-slot", style: {},
  } },
});
const blocks = "<pre><code>code</code></pre><table><tbody><tr><td><p>cell</p></td></tr></tbody></table>" +
  "<ul><li><p>list</p></li></ul><ol><li><p>list</p></li></ol><blockquote><p>[!NOTE] info</p></blockquote>";
const article = "<p>A</p>" + blocks + "<h2>Heading</h2><p>B</p><h3>Next</h3><p>C</p><p>D</p>";

it("menyisipkan satu slot setelah paragraf utama kedua tanpa memecah blok atau judul", async () => {
  const html = await render(article);
  expect(html.match(/data-ad-slot/g)).toHaveLength(1);
  expect(html).toContain('<p>B</p><div data-ad-slot="middle"');
  expect(html.replace(/<div data-ad-slot[^>]*><\/div>/, "")).toBe(await presentArticleHtml(article, "id"));
});
it("menghormati posisi manual dan ambang panjang artikel", async () => {
  expect(await render(article, 3)).toContain('<p>C</p><div data-ad-slot="middle"');
  for (const html of [await render(article, 4), await render(article, 7), await render(article, 2, 5),
    await render(blocks + "<p>A</p><p>B</p><p>C</p><p> </p>")]) expect(html).not.toContain("data-ad-slot");
});
