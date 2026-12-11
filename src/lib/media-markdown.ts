export function mediaMarkdown(kind: string, url: string, name: string, alt?: string | null) {
  const label = (kind === "image" ? alt || name : name).replace(/[\r\n]+/g, " ").replace(/[\\[\]]/g, "\\$&");
  const destination = url.replace(/[ ()]/g, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase());
  return (kind === "image" ? "!" : "") + "[" + label + "](" + destination + ")";
}
