export async function fingerprint() {
  const { platform, languages, hardwareConcurrency, maxTouchPoints } = navigator;
  const { width, height, colorDepth } = screen;
  const traits = JSON.stringify([platform, languages, hardwareConcurrency, maxTouchPoints, Math.min(width, height), Math.max(width, height), colorDepth,
    Intl.DateTimeFormat().resolvedOptions().timeZone]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(traits));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
