export const shortcutGroups = {
  document: ["Aksi Dokumen & Publikasi", "Document and Publishing"],
  view: ["Tampilan & Navigasi Editor", "Editor Views and Navigation"],
  format: ["Format Teks & Paragraf", "Text and Paragraph Formatting"],
  structure: ["Daftar, Blok, & Struktur", "Lists, Blocks, and Structure"],
  insert: ["Sisipkan Media & Elemen", "Insert Media and Elements"],
} as const;

type Group = keyof typeof shortcutGroups;
type Scope = "page" | "editor" | "find";
type Binding = readonly [label: string, code: string, keys: string, native?: boolean];

const displayLabels: Readonly<Record<string, string>> = {
  Gambar: "Sisipkan Gambar", Video: "Sisipkan Video", Embed: "Sisipkan Embed",
};

function shortcuts(group: Group, scope: Scope, bindings: readonly Binding[]) {
  return bindings.map(([label, code, keys, native = false]) => ({
    id: label, label: displayLabels[label] ?? label,
    code, keys, group, scope, native,
  }));
}

export const EDITOR_SHORTCUTS = [
  ...shortcuts("document", "page", [
    ["Simpan draf", "KeyS", "Ctrl+Alt+S"],
    ["Preview", "KeyP", "Ctrl+Alt+P"],
    ["Terbitkan", "Enter", "Ctrl+Alt+Enter"],
    ["Bantuan shortcut", "Slash", "Ctrl+/"],
    ["Simpan draf", "KeyS", "Ctrl+S"],
    ["Daftar artikel", "KeyP", "Ctrl+Alt+Shift+P"],
    ["Arsipkan", "KeyA", "Ctrl+Alt+Shift+A"],
    ["Riwayat revisi", "KeyR", "Ctrl+Alt+Shift+R"],
    ["Pindahkan ke Trash", "KeyX", "Ctrl+Alt+Shift+X"],
    ["Pulihkan artikel", "KeyJ", "Ctrl+Alt+Shift+J"],
    ["Kembalikan ke draf", "KeyD", "Ctrl+Alt+Shift+D"],
  ]),
  ...shortcuts("view", "find", [
    ["Cari & Ganti", "KeyH", "Ctrl+H"],
    ["Cari & Ganti", "KeyH", "⌘+H"],
  ]),
  ...shortcuts("view", "page", [
    ["Preferences", "Comma", "Ctrl+Alt+,"],
    ["Compose View", "Digit7", "Ctrl+Alt+7"],
    ["Markdown View", "Digit8", "Ctrl+Alt+8"],
    ["HTML View", "Digit9", "Ctrl+Alt+9"],
  ]),
  ...shortcuts("format", "editor", [
    ["Undo", "KeyZ", "Ctrl+Z"],
    ["Redo", "KeyZ", "Ctrl+Shift+Z"],
    ["Blok teks", "KeyH", "Ctrl+Alt+H"],
    ["Jenis huruf", "KeyF", "Ctrl+Alt+F"],
    ["Ukuran huruf", "KeyF", "Ctrl+Alt+Shift+F"],
    ["Bold", "KeyB", "Ctrl+Alt+B"],
    ["Italic", "KeyI", "Ctrl+Alt+Shift+I"],
    ["Underline", "KeyU", "Ctrl+Alt+U"],
    ["Strikethrough", "KeyK", "Ctrl+Alt+Shift+K"],
    ["Inline Code", "KeyC", "Ctrl+Alt+C"],
    ["Subscript", "Minus", "Ctrl+Alt+-"],
    ["Superscript", "Equal", "Ctrl+Alt+="],
    ["Tautan", "KeyK", "Ctrl+Alt+K"],
    ["Hapus format", "KeyX", "Ctrl+Alt+X"],
    ["Warna Teks", "KeyC", "Ctrl+Alt+Shift+C"],
    ["Warna Sorotan", "KeyH", "Ctrl+Alt+Shift+H"],
    ["Rata Kiri", "Digit1", "Ctrl+Alt+1"],
    ["Rata Tengah", "Digit2", "Ctrl+Alt+2"],
    ["Rata Kanan", "Digit3", "Ctrl+Alt+3"],
    ["Rata Kiri-Kanan", "Digit4", "Ctrl+Alt+4"],
    ["Jarak Baris", "KeyS", "Ctrl+Alt+Shift+S"],
    ["Left-to-Right Text Direction", "Digit5", "Ctrl+Alt+5"],
    ["Right-to-Left Text Direction", "Digit6", "Ctrl+Alt+6"],
    ["Increase Indent", "KeyM", "Ctrl+Alt+M"],
    ["Decrease Indent", "KeyM", "Ctrl+Alt+Shift+M"],
    ["Character Border", "KeyB", "Ctrl+Alt+Shift+B"],
    ["Increase Indent", "KeyM", "Ctrl+M", true],
    ["Decrease Indent", "KeyM", "Ctrl+Shift+M", true],
    ["Increase Indent", "Tab", "Tab", true],
    ["Decrease Indent", "Tab", "Shift+Tab", true],
    ["Undo", "KeyZ", "⌘+Z", true],
    ["Redo", "KeyZ", "⌘+Shift+Z", true],
    ["Redo", "KeyY", "Ctrl/⌘+Y", true],
    ["Bold", "KeyB", "Ctrl/⌘+B", true],
    ["Italic", "KeyI", "Ctrl/⌘+I", true],
    ["Italic", "KeyI", "Ctrl/⌘+Shift+I", true],
    ["Underline", "KeyU", "Ctrl/⌘+U", true],
    ["Underline", "KeyU", "Ctrl/⌘+Shift+U", true],
    ["Strikethrough", "KeyS", "Ctrl/⌘+Shift+S", true],
    ["Inline Code", "KeyE", "Ctrl/⌘+E", true],
    ["Subscript", "Comma", "Ctrl/⌘+,", true],
    ["Superscript", "Period", "Ctrl/⌘+.", true],
    ["Paragraf", "Digit0", "Ctrl/⌘+Alt+0", true],
    // On Ctrl keyboards these digits already run alignment and text direction.
    ...([2, 3, 4, 5, 6] as const).map((level): Binding => [
      "Heading " + (level - 1), "Digit" + level, "⌘+Alt+" + level, true,
    ]),
  ]),
  ...shortcuts("structure", "editor", [
    ["Bullet list", "KeyL", "Ctrl+Alt+L"],
    ["Bullet Library", "KeyL", "Ctrl+Alt+Shift+L"],
    ["Numbered list", "KeyN", "Ctrl+Alt+N"],
    ["Task list", "KeyT", "Ctrl+Alt+Shift+T"],
    ["Mode checklist", "KeyN", "Ctrl+Alt+Shift+N"],
    ["Kutipan", "KeyQ", "Ctrl+Alt+Q"],
    ["Callout", "KeyO", "Ctrl+Alt+O"],
    ["Toggle", "KeyD", "Ctrl+Alt+D"],
    ["Tabel", "KeyT", "Ctrl+Alt+T"],
    ["Blok kode", "KeyU", "Ctrl+Alt+Shift+U"],
    ["Divider", "KeyR", "Ctrl+Alt+R"],
    ["Jump break", "KeyJ", "Ctrl+Alt+J"],
    ["Tambah baris", "Digit1", "Ctrl+Alt+Shift+1"],
    ["Hapus baris", "Digit2", "Ctrl+Alt+Shift+2"],
    ["Tambah kolom", "Digit3", "Ctrl+Alt+Shift+3"],
    ["Hapus kolom", "Digit4", "Ctrl+Alt+Shift+4"],
    ["Header tabel", "Digit5", "Ctrl+Alt+Shift+5"],
    ["Gabung sel", "Digit6", "Ctrl+Alt+Shift+6"],
    ["Pisah sel", "Digit7", "Ctrl+Alt+Shift+7"],
    ["Hapus tabel", "Digit8", "Ctrl+Alt+Shift+8"],
    ["Preset numbered list", "KeyO", "Ctrl+Alt+Shift+O"],
    ["Jenis callout", "KeyY", "Ctrl+Alt+Shift+Y"],
    ["Emoji callout", "Period", "Ctrl+Alt+Shift+."],
    ["Bullet list", "KeyL", "Ctrl+Shift+L", true],
    ["Kutipan", "KeyB", "Ctrl/⌘+Shift+B", true],
    ["Bullet list", "Digit8", "Ctrl/⌘+Shift+8", true],
    ["Numbered list", "Digit7", "Ctrl/⌘+Shift+7", true],
    ["Task list", "Digit9", "Ctrl/⌘+Shift+9", true],
    ["Blok kode", "KeyC", "⌘+Alt+C", true],
  ]),
  ...shortcuts("insert", "editor", [
    ["Karakter khusus", "Period", "Ctrl+Alt+."],
    ["Gambar", "KeyI", "Ctrl+Alt+I"],
    ["Video", "KeyV", "Ctrl+Alt+V"],
    ["Sisipkan Audio", "KeyA", "Ctrl+Alt+A"],
    ["Embed", "KeyE", "Ctrl+Alt+E"],
    ["Sisipkan PDF", "KeyV", "Ctrl+Alt+Shift+V"],
    ["Coret-coretan / Paint", "KeyE", "Ctrl+Alt+Shift+E"],
  ]),
];

const aliases: Record<string, string> = {
  "Simpan perubahan": "Simpan draf", Jadwalkan: "Terbitkan", "Perbarui publikasi": "Terbitkan",
  Tebal: "Bold", Miring: "Italic", "Garis bawah": "Underline", Coret: "Strikethrough", "Kode inline": "Inline Code",
};

export function shortcutFor(label: string, native = false) {
  const bindings = EDITOR_SHORTCUTS.filter((entry) => entry.id === (aliases[label] ?? label) && entry.native === native);
  return bindings.map(({ keys }) => keys).join(" / ");
}

export function shortcutTitle(label: string) {
  const keys = shortcutFor(label);
  return keys ? label + " (" + keys + ")" : label;
}

export function ariaShortcuts(keys: string) {
  return keys.replaceAll("Ctrl", "Control").replace(/⌘\+?/g, "Meta+").replaceAll(" / ", " ") || undefined;
}

export function editorShortcut(event: KeyboardEvent, scope: Scope) {
  if ((!event.ctrlKey && !event.metaKey) || event.defaultPrevented || event.isComposing || event.getModifierState("AltGraph")) return;
  return EDITOR_SHORTCUTS.find((entry) => !entry.native && entry.scope === scope && (scope === "find" ? event.key.toLowerCase() === entry.code.slice(3).toLowerCase() : entry.code === event.code) &&
    event.ctrlKey === entry.keys.includes("Ctrl") && event.metaKey === entry.keys.includes("⌘") &&
    event.altKey === entry.keys.includes("+Alt") && event.shiftKey === entry.keys.includes("Shift"))?.id;
}

export function shortcutBlocked(target: Element) {
  return !!target.closest('[role="dialog"], [role="menu"], [role="listbox"]') ||
    !!document.querySelector('[role="dialog"][data-state="open"], [aria-modal="true"]');
}

export function shortcutButton(root: Element, label: string) {
  return Array.from(root.querySelectorAll<HTMLButtonElement>("button[aria-label]")).find((button) =>
    button.getAttribute("aria-label") === label && !button.matches(':disabled, [aria-disabled="true"]') &&
    !button.closest("[hidden], [inert]"));
}

export const shortcutAlignment: Record<string, string> = {
  "Rata Kiri": "left", "Rata Tengah": "center", "Rata Kanan": "right", "Rata Kiri-Kanan": "justify",
};
