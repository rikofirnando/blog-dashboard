export const portfolioDomain = "learnwithriko.my.id";
export const portfolioUrl = "https://" + portfolioDomain;
export const socials = [
  ["linkedin", "LinkedIn", "https://www.linkedin.com/in/riko-firnando/"],
  ["github", "GitHub", "https://github.com/rikofirnando"],
  ["instagram", "Instagram", "https://www.instagram.com/riko_firnando37/"],
  ["x", "X / Twitter", "https://x.com/riko_firnando37"],
  ["facebook", "Facebook", "https://www.facebook.com/firnando.riko73/"],
] as const;
export const author = {
  "@type": "Person", name: "Riko Firnando", url: portfolioUrl,
  sameAs: [portfolioUrl, ...socials.map((entry) => entry[2])],
};
