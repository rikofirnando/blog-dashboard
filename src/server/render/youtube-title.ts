import "server-only";

export async function youtubeTitle(id: string) {
  const endpoint = new URL("https://www.youtube.com/oembed");
  endpoint.searchParams.set("url", "https://www.youtube.com/watch?v=" + id);
  endpoint.searchParams.set("format", "json");
  try {
    const response = await fetch(endpoint, {
      signal: AbortSignal.timeout(3000),
      next: { revalidate: 7 * 86400 },
      redirect: "error",
    });
    if (response.ok) {
      const data: { title?: unknown } | null = await response.json();
      if (typeof data?.title === "string") return data.title.trim().slice(0, 300);
    }
  } catch {
    // A missing title still leaves the caption and player available.
  }
}
