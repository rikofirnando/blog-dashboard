// Playwright's server process substitutes Siteverify only for the isolated browser test.
const fetchNetwork = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (String(url) === "https://challenges.cloudflare.com/turnstile/v0/siteverify" &&
      options?.body?.get("secret") === "playwright-fixture-secret") {
    return Response.json({
      success: options.body.get("response") === "playwright-fixture-response",
      action: "comment",
      hostname: "127.0.0.1",
    });
  }
  return fetchNetwork(url, options);
};
