const emDash = String.fromCharCode(0x2014);
export function stripEmDash(text: string) {
  if (!text.includes(emDash)) return text;
  return text.replace(/https?:\/\/[^\s<>]+|\u{2014}/gu, match => match === emDash ? "-" : match);
}
