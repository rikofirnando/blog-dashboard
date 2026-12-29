import { describe, expect, it } from "vitest";
import { EDITOR_SHORTCUTS, editorShortcut, shortcutFor, shortcutTitle } from "./shortcuts";

function key(code: string, options: Partial<KeyboardEvent> = {}) {
  return {
    code, key: code.startsWith("Key") ? code.slice(3).toLowerCase() : code,
    ctrlKey: true, altKey: false, metaKey: false, shiftKey: false,
    getModifierState: () => false,
    ...options,
  } as KeyboardEvent;
}

describe("editor shortcuts", () => {
  it("has no duplicate keys or conflicts with the command palette", () => {
    const combinations = EDITOR_SHORTCUTS.flatMap(({ keys }) =>
      keys.includes("Ctrl/⌘") ? [keys.replace("Ctrl/⌘", "Ctrl"), keys.replace("Ctrl/⌘", "⌘")] : [keys]);
    expect(new Set(combinations).size).toBe(combinations.length);
    expect(combinations).not.toContain("Ctrl+K");
    expect(combinations).not.toContain("⌘+K");
    expect(EDITOR_SHORTCUTS.filter(({ scope, keys }) =>
      scope === "page" && /^Ctrl\+(?:[WTNRUPJDHLQ]|Shift\+[NTIJC]|Tab|K)$/.test(keys))).toEqual([]);
  });

  it("preserves existing keys and keeps save separate from publication", () => {
    expect(editorShortcut(key("KeyS"), "page")).toBe("Simpan draf");
    expect(editorShortcut(key("KeyS", { altKey: true }), "page")).toBe("Simpan draf");
    expect(editorShortcut(key("Enter", { altKey: true }), "page")).toBe("Terbitkan");
    expect(editorShortcut(key("Slash"), "page")).toBe("Bantuan shortcut");
    expect(shortcutTitle("Perbarui publikasi")).toBe("Perbarui publikasi (Ctrl+Alt+Enter)");
    expect(shortcutTitle("Underline")).toBe("Underline (Ctrl+Alt+U)");
  });

  it("keeps formatting and the legacy Find and Replace shortcut out of page scope", () => {
    const underline = key("KeyU", { altKey: true });
    expect(editorShortcut(underline, "editor")).toBe("Underline");
    expect(editorShortcut(underline, "page")).toBeUndefined();
    expect(editorShortcut(key("KeyH"), "page")).toBeUndefined();
    expect(editorShortcut(key("KeyH"), "find")).toBe("Cari & Ganti");
    expect(editorShortcut(key("KeyH", { ctrlKey: false, metaKey: true }), "find")).toBe("Cari & Ganti");
  });

  it("ignores IME, AltGraph, previously handled events, and the wrong modifiers", () => {
    for (const options of [
      { isComposing: true }, { getModifierState: () => true },
      { defaultPrevented: true }, { altKey: false }, { ctrlKey: false, metaKey: true },
    ]) expect(editorShortcut(key("KeyU", { altKey: true, ...options }), "editor")).toBeUndefined();
  });

  it("distinguishes nearby combinations", () => {
    expect(editorShortcut(key("KeyU", { altKey: true, shiftKey: true }), "editor")).toBe("Blok kode");
  });

  it("resolves each new control to its own action", () => {
    const labels = ["Compose View", "Markdown View", "HTML View", "Preferences",
      "Daftar artikel", "Riwayat revisi", "Arsipkan", "Pindahkan ke Trash", "Pulihkan artikel", "Kembalikan ke draf",
      "Sisipkan PDF", "Coret-coretan / Paint", "Preset numbered list", "Jenis callout", "Emoji callout"];
    for (const label of labels) {
      const binding = EDITOR_SHORTCUTS.find((entry) => entry.id === label);
      expect(binding).toBeDefined();
      if (!binding) continue;
      expect(shortcutFor(label)).toBe(binding.keys);
      expect(editorShortcut(key(binding.code, {
        altKey: true, shiftKey: binding.keys.includes("Shift"),
      }), binding.scope)).toBe(label);
    }
  });
});
