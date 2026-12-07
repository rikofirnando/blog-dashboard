const bindings = [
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
  ["Decrease Indent (Ctrl+Shift+M)", "KeyM", "Ctrl+Alt+Shift+M"],
  ["Character Border", "KeyB", "Ctrl+Alt+Shift+B"],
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
  ["Karakter khusus", "Period", "Ctrl+Alt+."],
  ["Tambah baris", "Digit1", "Ctrl+Alt+Shift+1"],
  ["Hapus baris", "Digit2", "Ctrl+Alt+Shift+2"],
  ["Tambah kolom", "Digit3", "Ctrl+Alt+Shift+3"],
  ["Hapus kolom", "Digit4", "Ctrl+Alt+Shift+4"],
  ["Header tabel", "Digit5", "Ctrl+Alt+Shift+5"],
  ["Gabung sel", "Digit6", "Ctrl+Alt+Shift+6"],
  ["Pisah sel", "Digit7", "Ctrl+Alt+Shift+7"],
  ["Hapus tabel", "Digit8", "Ctrl+Alt+Shift+8"],
  ["Gambar", "KeyI", "Ctrl+Alt+I"],
  ["Video", "KeyV", "Ctrl+Alt+V"],
  ["Sisipkan Audio", "KeyA", "Ctrl+Alt+A"],
  ["Embed", "KeyE", "Ctrl+Alt+E"],
  ["Simpan draf", "KeyS", "Ctrl+Alt+S"],
  ["Preview", "KeyP", "Ctrl+Alt+P"],
  ["Terbitkan", "Enter", "Ctrl+Alt+Enter"],
  ["Bantuan shortcut", "Slash", "Ctrl+/"],
] as const;

const displayNames: Record<string, string> = { Gambar: "Sisipkan Gambar", Video: "Sisipkan Video", Embed: "Sisipkan Embed" };
export function shortcutName(label: string) {
  return displayNames[label] ?? label.replace(/ \(Ctrl.*\)$/, "");
}

export const shortcutHelp = bindings.map(([label, , keys]) => [shortcutName(label), keys] as const);

const aliases: Record<string, string> = {
  "Simpan perubahan": "Simpan draf", Jadwalkan: "Terbitkan", "Perbarui publikasi": "Terbitkan",
  Tebal: "Bold", Miring: "Italic", "Garis bawah": "Underline",
};
export function shortcutFor(label: string) {
  return bindings.find(([tool]) => tool === (aliases[label] ?? label))?.[2];
}

export function editorShortcut(event: KeyboardEvent) {
  if (!event.ctrlKey || event.metaKey || event.isComposing || event.getModifierState("AltGraph")) return;
  return bindings.find(([, code, keys]) => code === event.code && event.altKey === keys.includes("+Alt") && event.shiftKey === keys.includes("+Shift"))?.[0];
}

export const shortcutAlignment: Record<string, string> = {
  "Rata Kiri": "left", "Rata Tengah": "center", "Rata Kanan": "right", "Rata Kiri-Kanan": "justify",
};
