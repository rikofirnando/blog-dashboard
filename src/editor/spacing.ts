export const lineSpacings = ["1", "1.15", "1.5", "2", "3"] as const;
export const lineSpacingPattern = /^(?:0\.(?:5\d?|[6-9]\d?)|[1-4](?:\.\d{1,2})?|5(?:\.0{1,2})?)$/;
export const blockSpacingPattern = /^(?:\d{1,2}(?:\.\d{1,2})?|100(?:\.0{1,2})?)px$/;

export function validLineSpacing(value: unknown) {
  return (typeof value === "string" || typeof value === "number") && lineSpacingPattern.test(String(value)) ? String(value) : null;
}

export function validBlockSpacing(value: unknown) {
  return (typeof value === "string" || typeof value === "number") && blockSpacingPattern.test(String(value) + "px") ? Number(value) : null;
}
