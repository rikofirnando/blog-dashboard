function configuredUrl(value?: string) {
  if (!value) return;
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid origin");
  return url;
}

export async function refreshPublicCache(paths: string[]) {
  const internal = configuredUrl(process.env.INTERNAL_APP_URL);
  const key = process.env.PUBLIC_REVALIDATE_SECRET;
  if (internal && key) {
    const response = await fetch(new URL("/api/internal/revalidate", internal), {
      method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ paths }), signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw new Error("Origin revalidation failed");
  }
  const token = process.env.CF_API_TOKEN;
  const zone = process.env.CF_ZONE_ID;
  const origin = configuredUrl(process.env.APP_URL);
  if (!token || !zone || !origin) return;

  const files = paths.flatMap((path) => {
    const url = new URL(path, origin).href;
    return path.split("?")[0] === "/api/public/posts"
      ? [{ url, headers: {} }, { url, headers: { Origin: "https://learnwithriko.my.id" } }]
      : [{ url, headers: {} }];
  });
  for (let index = 0; index < files.length; index += 30) {
    const response = await fetch("https://api.cloudflare.com/client/v4/zones/" + encodeURIComponent(zone) + "/purge_cache", {
      method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ files: files.slice(index, index + 30) }), signal: AbortSignal.timeout(8000),
    });
    if (!response.ok || (await response.json()).success !== true) throw new Error("Cloudflare purge failed");
  }
}
