export const bulletPresets = {
  circle: ["●", "○", "■"],
  diamond: ["❖", "➢", "■"],
  square: ["❏", "❏", "❏"],
  arrow: ["➔", "◆", "●"],
  star: ["★", "○", "■"],
  pointer: ["➢", "○", "■"],
} as const;

export const numberedPresets = {
  decimal: ["1.", "a.", "i."],
  parentheses: ["1)", "a)", "i)"],
  outline: ["1.", "1.1.", "1.1.1."],
  letters: ["A.", "a.", "i."],
  roman: ["I.", "A.", "1."],
  padded: ["01.", "a.", "i."],
} as const;

export const listPresets = { bulletList: bulletPresets, orderedList: numberedPresets } as const;

export function listPreset(type: keyof typeof listPresets, value: unknown) {
  return typeof value === "string" && Object.hasOwn(listPresets[type], value) ? value : null;
}

export function checklistStrike(value: unknown) {
  return value === true || value === "true" ? true : value === false || value === "false" ? false : null;
}
