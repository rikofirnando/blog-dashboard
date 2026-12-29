"use client";

import { SingleSelect } from "@/components/ui/single-select";
import type { CSSProperties, ReactNode } from "react";
import { twMerge } from "tailwind-merge";
import type { Editor } from "@tiptap/react";
import { Button } from "@/components/ui/button";
import { LineSpacing } from "./line-spacing";
import { blockStyleKey, blockStyles, headingLevels, headingSizes, referenceStyleKey, referenceStyles, validIndent } from "@/editor/appearance";
import { changeTextBlocks, indentArticle, setListStyle } from "@/editor/format-commands";
import { field } from "../../client";
import { callouts, hasJump, insertTools, type ToolPanel } from "./commands";
import { ToolbarControl, ToolbarPicker, ToolbarPopup } from "./toolbar-controls";
import { ToolbarIcon, type ToolbarIconName } from "./toolbar-icons";
import { EditorFontPicker } from "./custom-fonts";
import { ColorPicker } from "./color-picker";
import { BulletTools, NumberedListTools } from "./bullet-tools";
import { ariaShortcuts, shortcutFor, shortcutTitle } from "./shortcuts";

const inlineOptions = [
  ["Tebal", "B", "bold"], ["Miring", "I", "italic"], ["Garis bawah", "U", "underline"],
  ["Coret", "S", "strike"], ["Kode inline", "< >", "code"], ["Subscript", "x₂", "subscript"], ["Superscript", "x²", "superscript"],
] as const;
const inlineFormats = [
  ["Bold", "bold", "bold"], ["Italic", "italic", "italic"], ["Underline", "underline", "underline"],
  ["Strikethrough", "strike", "strike"], ["Inline Code", "code", "code"],
  ["Subscript", "subscript", "subscript"], ["Superscript", "superscript", "superscript"],
] as const;
function stylePreview(css: Record<string, string>): CSSProperties {
  return Object.fromEntries(Object.entries(css).map(([key, value]) =>
    [key.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()), value]));
}
const documentFormats = [
  { value: "paragraph", label: "Normal" },
  ...headingLevels.map((level, index) => ({
    value: String(level), label: "Heading " + (level - 1), style: { fontSize: headingSizes[index] }, className: "font-bold leading-tight",
  })),
  ...(["title", "subtitle", "quote", "intenseQuote", "strong", "caption", "footer", "footnoteReference",
    "footnoteText", "endnoteText", "intenseReference"] as const).map((value) => {
    if (value === "quote") return { value, label: "Quote", className: "border-l-2 border-accent pl-2" };
    const preset = value === "footnoteReference" || value === "intenseReference" ? referenceStyles[value] : blockStyles[value];
    return { value, label: preset.label, style: stylePreview(preset.css) };
  }),
];
const alignments = [
  { value: "left", label: "Rata Kiri", icon: "alignLeft" },
  { value: "center", label: "Rata Tengah", icon: "alignCenter" },
  { value: "right", label: "Rata Kanan", icon: "alignRight" },
  { value: "justify", label: "Rata Kiri-Kanan", icon: "alignJustify" },
] as const;
const insertLabels = { lists: "Daftar dan kutipan", blocks: "Blok artikel", assets: "Media dan simbol" };

function ToolGroup({ label, children, divider = true }: { label: string; children: ReactNode; divider?: boolean }) {
  return <div role="group" aria-label={label} className={"flex flex-wrap items-center gap-0.5" + (divider ? " border-r border-rule pr-2" : "")}>{children}</div>;
}

export function InlineTools({ editor, compact = false, open }: { editor: Editor; compact?: boolean; open: (panel: ToolPanel) => void }) {
  return <div className="flex flex-wrap gap-1">
    {(compact ? inlineOptions.slice(0, 3) : inlineOptions).map(([title, label, name]) =>
      <Button key={name} variant={editor.isActive(name) ? "default" : "ghost"} className="min-h-9 min-w-9 px-2"
        aria-label={title} aria-pressed={editor.isActive(name)} title={shortcutTitle(title)} onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().toggleMark(name).run()}>{label}</Button>)}
    <Button variant="ghost" className="min-h-9 px-2" title={shortcutTitle("Tautan")} onMouseDown={(e) => e.preventDefault()} onClick={() => open("link")}>Tautan</Button>
    {!compact && <Button variant="ghost" className="min-h-9 px-2" title={shortcutTitle("Hapus format")} onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}>Hapus format</Button>}
  </div>;
}

function TaskListTools({ editor }: { editor: Editor }) {
  const active = editor.isActive("taskList");
  const strike = editor.getAttributes("taskList").strikeChecked === true;
  return <div className="inline-flex items-center">
    <ToolbarControl label="Task list" active={active} aria-pressed={active}
      onClick={() => editor.chain().focus().toggleTaskList().run()}><ToolbarIcon name="taskList" /></ToolbarControl>
    <ToolbarPopup compact label="Mode checklist" trigger={<ToolbarIcon name="chevron" small />}>
      {(close) => <div className="grid justify-items-start gap-1">{[true, false].map((strikeChecked) => {
        const label = strikeChecked ? "Strikethrough text when checked" : "Do not strikethrough text when checked";
        return <ToolbarControl key={label} label={label} text active={active && strike === strikeChecked}
          aria-pressed={active && strike === strikeChecked} onClick={() => {
            setListStyle(editor, "taskList", { strikeChecked });
            close();
          }}>
          <ToolbarIcon name="taskList" /><span className={strikeChecked ? "line-through" : ""}>{label}</span>
        </ToolbarControl>;
      })}</div>}
    </ToolbarPopup>
  </div>;
}

export function Toolbar({ editor, open, paint }: { editor: Editor; open: (panel: ToolPanel) => void; paint: () => void }) {
  const heading = headingLevels.find((level) => editor.isActive("heading", { level }));
  const blockType = heading ? "heading" : "paragraph";
  const block = editor.getAttributes(blockType);
  const mark = editor.getAttributes("textStyle");
  const highlight = editor.getAttributes("highlight");
  const direction = block.direction === "rtl" ? "rtl" : "ltr";
  const indent = validIndent(block.indent);
  const referenceStyle = referenceStyleKey(editor.getAttributes("referenceStyle").preset);
  const quote = editor.isActive("blockquote");
  const preset = referenceStyle || (quote ? blockStyleKey(editor.getAttributes("blockquote").documentStyle) || "quote" : undefined)
    || (heading ? String(heading) : blockStyleKey(block.documentStyle)) || "paragraph";
  const chosenFormat = documentFormats.find(({ value }) => value === preset);
  const border = editor.isActive("characterBorder");
  const alignment = alignments.find(({ value }) => value === block.textAlign) ?? alignments[0];
  function changeFontStyle(attrs: Record<string, unknown>) {
    const next = { ...mark, ...attrs };
    const chain = editor.chain().focus();
    if (next.token || next.color || next.fontFamily || next.fontSize) chain.setMark("textStyle", next).run();
    else chain.unsetMark("textStyle").run();
  }

  function applyFormat(value: string) {
    const chain = editor.chain().focus();
    const reference = referenceStyleKey(value);
    if (reference) {
      chain.setMark("referenceStyle", { preset: reference }).run();
      return;
    }
    chain.unsetMark("referenceStyle", { extendEmptyMarkRange: true });
    if (value === "quote" || value === "intenseQuote") {
      if (!quote) chain.wrapIn("blockquote");
      chain.updateAttributes("blockquote", { documentStyle: value === "intenseQuote" ? value : null }).run();
      return;
    }
    if (quote) chain.lift("blockquote");
    const level = Number(value);
    if (headingLevels.includes(level)) chain.setNode("heading", { level }).run();
    else chain.setNode("paragraph", { documentStyle: blockStyleKey(value) ?? null }).run();
  }

  return <div role="group" aria-label="Toolbar editor" className="space-y-1 border-b border-rule p-2 sm:px-3">
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <ToolGroup label="Riwayat edit">
        <ToolbarControl label="Undo" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}><ToolbarIcon name="undo" /></ToolbarControl>
        <ToolbarControl label="Redo" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}><ToolbarIcon name="redo" /></ToolbarControl>
      </ToolGroup>
      <ToolGroup label="Tipografi">
        <ToolbarPicker surface label="Blok teks" value={preset} options={documentFormats} text active={preset !== "paragraph"}
          change={applyFormat}>{preset === "paragraph" ? "Paragraf" : chosenFormat?.label}</ToolbarPicker>
        <EditorFontPicker value={mark.fontFamily ?? ""} change={(value) => changeFontStyle({ fontFamily: value || null })} />
        <SingleSelect aria-label="Ukuran huruf" title={shortcutTitle("Ukuran huruf")} aria-keyshortcuts={ariaShortcuts(shortcutFor("Ukuran huruf"))} variant="surface" size="toolbar" className="inline-flex min-w-0 max-w-full" value={mark.fontSize ?? ""}
          onValueChange={nextValue => changeFontStyle({ fontSize: nextValue || null })}>
          <option value="">Ukuran</option><option value="small">Kecil</option><option value="normal">Normal</option><option value="large">Besar</option><option value="xlarge">Ekstra besar</option>
        </SingleSelect>
      </ToolGroup>
      <ToolGroup label="Format teks">
        {inlineFormats.map(([label, name, glyph]) => {
          const active = editor.isActive(name);
          return <ToolbarControl key={name} label={label} active={active} aria-pressed={active}
            onClick={() => editor.chain().focus().toggleMark(name).run()}><ToolbarIcon name={glyph} /></ToolbarControl>;
        })}
        <ToolbarControl label="Tautan" active={editor.isActive("link")} aria-pressed={editor.isActive("link")} onClick={() => open("link")}>
          <ToolbarIcon name="link" />
        </ToolbarControl>
        <ToolbarControl label="Hapus format" onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}><ToolbarIcon name="clear" /></ToolbarControl>
      </ToolGroup>
      <ToolGroup label="Warna dan perataan">
        <ColorPicker type="text" current={mark} change={(choice) =>
          changeFontStyle({ token: choice?.token ?? null, color: choice?.color ?? null })} />
        <ColorPicker type="highlight" current={highlight} change={(choice) => {
          const chain = editor.chain().focus();
          if (choice) chain.setMark("highlight", { token: choice.token ?? null, color: choice.color ?? null }).run();
          else chain.unsetMark("highlight", { extendEmptyMarkRange: true }).run();
        }} />
        <ToolbarPicker surface label={alignment.label} shortcut={alignments.map(({ label }) => shortcutFor(label)).join(" / ")} value={alignment.value} active={editor.isActive("paragraph") || !!heading}
          change={(value) => changeTextBlocks(editor, { textAlign: value })}
          options={alignments.map((entry) => ({ ...entry, preview: <ToolbarIcon name={entry.icon} /> }))}>
          <ToolbarIcon name={alignment.icon} />
        </ToolbarPicker>
        <LineSpacing editor={editor} block={block} />
      </ToolGroup>
      <ToolGroup label="Arah teks dan indentasi">
        <ToolbarControl label="Character Border" active={border} aria-pressed={border}
          onClick={() => editor.chain().focus().toggleMark("characterBorder").run()}><ToolbarIcon name="characterBorder" /></ToolbarControl>
        <ToolbarControl label="Left-to-Right Text Direction" active={direction === "ltr"} aria-pressed={direction === "ltr"}
          onClick={() => changeTextBlocks(editor, { direction: "ltr" })}><ToolbarIcon name="directionRight" /></ToolbarControl>
        <ToolbarControl label="Right-to-Left Text Direction" active={direction === "rtl"} aria-pressed={direction === "rtl"}
          onClick={() => changeTextBlocks(editor, { direction: "rtl" })}><ToolbarIcon name="directionLeft" /></ToolbarControl>
        <ToolbarControl label="Decrease Indent" onClick={() => indentArticle(editor, -1)}>
          <ToolbarIcon name="indentLess" />
        </ToolbarControl>
        <ToolbarControl label="Increase Indent" active={indent > 0} onClick={() => indentArticle(editor, 1)}>
          <ToolbarIcon name="indentMore" />
        </ToolbarControl>
      </ToolGroup>
      {(["lists", "blocks", "assets"] as const).map((group) => <ToolGroup key={group} label={insertLabels[group]} divider={group !== "assets"}>
        {group === "assets" && <ToolbarControl label="Coret-coretan / Paint" aria-haspopup="dialog" onClick={paint}><ToolbarIcon name="brush" /></ToolbarControl>}
        {insertTools.filter((tool) => tool.group === group && tool.icon !== "link").map((tool) => {
          if (tool.icon === "taskList") return <TaskListTools key={tool.icon} editor={editor} />;
          if (tool.icon === "symbols") return <Symbols key={tool.icon} editor={editor} />;
          if (tool.icon === "bulletList") return <BulletTools key={tool.icon} editor={editor} />;
          if (tool.icon === "orderedList") return <NumberedListTools key={tool.icon} editor={editor} />;
          const active = !!tool.node && editor.isActive(tool.node);
          return <ToolbarControl key={tool.icon} label={tool.label} active={active} aria-pressed={tool.node ? active : undefined}
            disabled={tool.icon === "jumpBreak" && hasJump(editor)} onClick={() => tool.run(editor, open)}>
            <ToolbarIcon name={tool.icon} />
          </ToolbarControl>;
        })}
      </ToolGroup>)}
    </div>
    {editor.isActive("table") && <TableTools editor={editor} />}
    {editor.isActive("callout") && <div className="flex gap-2">
      <SingleSelect aria-label="Jenis callout" title={shortcutTitle("Jenis callout")} aria-keyshortcuts={ariaShortcuts(shortcutFor("Jenis callout"))} size="sm" className="inline-block min-w-0 max-w-full" value={editor.getAttributes("callout").tone ?? "info"} onValueChange={nextValue => {
        const tone = nextValue as keyof typeof callouts;
        editor.chain().focus().updateAttributes("callout", { tone, emoji: callouts[tone] }).run();
      }}>{Object.keys(callouts).map((value) => <option key={value}>{value}</option>)}</SingleSelect>
      <input className={twMerge(field, "w-24 text-sm")} aria-label="Emoji callout" title={shortcutTitle("Emoji callout")} aria-keyshortcuts={ariaShortcuts(shortcutFor("Emoji callout"))} maxLength={16} value={editor.getAttributes("callout").emoji ?? ""}
        onChange={(e) => editor.commands.updateAttributes("callout", { emoji: e.target.value })} />
    </div>}
  </div>;
}

const symbolGroups = [
  ["Tipografi & Tanda Baca", ["…", "·", "•", "–", "-", "«", "»", "‹", "›", "‘", "’", "“", "”", "¿", "¡", "¶", "†", "‡"]],
  ["Matematika & Ilmiah", ["±", "×", "÷", "≠", "≈", "≤", "≥", "∞", "√", "∑", "∏", "∫", "∂", "∆", "π", "μ", "Ω", "°", "½", "⅓", "¼"]],
  ["Panah", ["←", "→", "↑", "↓", "↖", "↗", "↘", "↙", "↔", "↕", "⇒", "⇐", "⇔", "↩", "↪"]],
  ["Mata Uang", ["$", "€", "£", "¥", "¢", "₩", "₹", "₽", "₿", "₫", "฿", "₺", "₱", "₪"]],
  ["Simbol Teknis/Hukum", ["©", "®", "™", "§", "℗", "✓", "✗", "★", "☆", "⌀", "⌘", "⌥", "⏎", "⏵", "⏸"]],
  ["Emoji", ["😀", "😂", "😊", "🤔", "🙌", "👍", "🎉", "💡", "🚀", "✨", "🔥", "📌", "📝", "⚠️", "✅", "❤️"]],
] as const;

function Symbols({ editor }: { editor: Editor }) {
  return <ToolbarPopup label="Karakter khusus" trigger={<ToolbarIcon name="symbols" />} bottomOnly>
    {(close) => <div className="w-72 max-w-full space-y-2">
      {symbolGroups.map(([label, characters]) => <section key={label} aria-label={label}>
        <h3 className="px-1 text-xs font-semibold text-muted">{label}</h3>
        <div className="grid grid-cols-7 gap-0.5">
          {characters.map((character) => <Button key={character} variant="ghost" className="min-h-8 px-1 py-0"
            onMouseDown={(event) => event.preventDefault()} onClick={() => {
              editor.chain().focus().insertContent({ type: "text", text: character }).run();
              close();
            }}>{character}</Button>)}
        </div>
      </section>)}
    </div>}
  </ToolbarPopup>;
}

function TableTools({ editor }: { editor: Editor }) {
  const actions: [string, ToolbarIconName, () => boolean][] = [
    ["Tambah baris", "rowAdd", () => editor.chain().focus().addRowAfter().run()],
    ["Hapus baris", "rowRemove", () => editor.chain().focus().deleteRow().run()],
    ["Tambah kolom", "columnAdd", () => editor.chain().focus().addColumnAfter().run()],
    ["Hapus kolom", "columnRemove", () => editor.chain().focus().deleteColumn().run()],
    ["Header tabel", "header", () => editor.chain().focus().toggleHeaderRow().run()],
    ["Gabung sel", "merge", () => editor.chain().focus().mergeCells().run()],
    ["Pisah sel", "split", () => editor.chain().focus().splitCell().run()],
    ["Hapus tabel", "tableRemove", () => editor.chain().focus().deleteTable().run()],
  ];
  return <ToolGroup label="Tindakan tabel" divider={false}>
    {actions.map(([label, icon, run]) => <ToolbarControl key={label} label={label} onClick={run}><ToolbarIcon name={icon} /></ToolbarControl>)}
  </ToolGroup>;
}
