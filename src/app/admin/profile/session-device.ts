export function sessionDevice(agent: string | null) {
  const value = agent ?? "";
  const browser = [
    ["Edge", /\bEdg(?:A|iOS)?\/([0-9]+)/i],
    ["Opera", /\bOPR\/([0-9]+)/i],
    ["Firefox", /\b(?:Firefox|FxiOS)\/([0-9]+)/i],
    ["Chrome", /\b(?:Chrome|CriOS)\/([0-9]+)/i],
    ["Safari", /\bVersion\/([0-9]+).*\bSafari\//i],
  ] as const;
  const match = browser.flatMap(([name, pattern]) => {
    const version = value.match(pattern)?.[1];
    return version ? [`${name} ${version}`] : [];
  })[0];
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(value);
  const os = /Android/i.test(value) ? "Android"
    : /iPhone|iPad|iPod/i.test(value) || (/Macintosh/i.test(value) && mobile) ? "iOS"
    : /Windows/i.test(value) ? "Windows"
    : /CrOS/i.test(value) ? "ChromeOS"
    : /Macintosh|Mac OS/i.test(value) ? "macOS"
    : /Linux/i.test(value) ? "Linux" : undefined;

  return { label: [match, os].filter(Boolean).join(" · "), mobile };
}
