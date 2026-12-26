"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  Code2,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Sigma,
  SquareFunction,
  Strikethrough,
  Table2,
  Underline,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const TEXT_COLORS = [
  { name: "Default", value: null },
  { name: "Grey", value: "#6b7280" },
  { name: "Red", value: "#dc2626" },
  { name: "Orange", value: "#ea580c" },
  { name: "Green", value: "#16a34a" },
  { name: "Teal", value: "#0d9488" },
  { name: "Blue", value: "#2563eb" },
  { name: "Purple", value: "#9333ea" },
];
const HIGHLIGHTS = [
  { name: "None", value: null },
  { name: "Yellow", value: "#fef08a" },
  { name: "Green", value: "#bbf7d0" },
  { name: "Blue", value: "#bfdbfe" },
  { name: "Pink", value: "#fbcfe8" },
  { name: "Orange", value: "#fed7aa" },
];
const SIZES = [
  { label: "Small", value: "14px" },
  { label: "Normal", value: null },
  { label: "Large", value: "20px" },
  { label: "Huge", value: "28px" },
];

function ToolButton({
  icon: Icon,
  label,
  shortcut,
  active,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-pressed={active}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onClick}
          className={cn("shrink-0", active && "bg-accent text-accent-foreground")}
        >
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut && <span className="text-muted-foreground ml-2">{shortcut}</span>}
      </TooltipContent>
    </Tooltip>
  );
}

function Group({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 items-center gap-0.5">{children}</div>;
}

const Sep = () => <Separator orientation="vertical" className="mx-1 h-5! shrink-0" />;

export function NoteToolbar({
  editor,
  onLink,
  onImage,
  onMath,
}: {
  editor: Editor;
  onLink: () => void;
  onImage: () => void;
  onMath: (kind: "inline" | "block") => void;
}) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      link: e.isActive("link"),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      code: e.isActive("codeBlock"),
      table: e.isActive("table"),
      left: e.isActive({ textAlign: "left" }),
      center: e.isActive({ textAlign: "center" }),
      right: e.isActive({ textAlign: "right" }),
      color: (e.getAttributes("textStyle").color as string | undefined) ?? null,
      size: (e.getAttributes("textStyle").fontSize as string | undefined) ?? null,
      highlight: (e.getAttributes("highlight").color as string | undefined) ?? null,
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();
  const style = s.h1 ? "Heading 1" : s.h2 ? "Heading 2" : s.h3 ? "Heading 3" : "Text";
  const sizeLabel = SIZES.find((x) => x.value === s.size)?.label ?? "Normal";

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="bg-background/95 supports-backdrop-filter:bg-background/80 sticky top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-20 flex items-center gap-0.5 overflow-x-auto border-b px-2 py-1.5 backdrop-blur [scrollbar-width:none]"
    >
      <Group>
        <ToolButton icon={Undo2} label="Undo" shortcut="Ctrl+Z" disabled={!s.canUndo} onClick={() => chain().undo().run()} />
        <ToolButton icon={Redo2} label="Redo" shortcut="Ctrl+Y" disabled={!s.canRedo} onClick={() => chain().redo().run()} />
      </Group>
      <Sep />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="sm" className="w-24 shrink-0 justify-start" onMouseDown={(e) => e.preventDefault()}>
            {style}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => chain().setParagraph().run()}>Text</DropdownMenuItem>
          <DropdownMenuItem className="text-xl font-bold" onSelect={() => chain().toggleHeading({ level: 1 }).run()}>
            Heading 1
          </DropdownMenuItem>
          <DropdownMenuItem className="text-lg font-semibold" onSelect={() => chain().toggleHeading({ level: 2 }).run()}>
            Heading 2
          </DropdownMenuItem>
          <DropdownMenuItem className="font-semibold" onSelect={() => chain().toggleHeading({ level: 3 }).run()}>
            Heading 3
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="sm" className="w-20 shrink-0 justify-start" aria-label="Text size" onMouseDown={(e) => e.preventDefault()}>
            {sizeLabel}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {SIZES.map((size) => (
            <DropdownMenuItem
              key={size.label}
              style={size.value ? { fontSize: size.value } : undefined}
              onSelect={() => (size.value ? chain().setFontSize(size.value).run() : chain().unsetFontSize().run())}
            >
              {size.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Sep />
      <Group>
        <ToolButton icon={Bold} label="Bold" shortcut="Ctrl+B" active={s.bold} onClick={() => chain().toggleBold().run()} />
        <ToolButton icon={Italic} label="Italic" shortcut="Ctrl+I" active={s.italic} onClick={() => chain().toggleItalic().run()} />
        <ToolButton icon={Underline} label="Underline" shortcut="Ctrl+U" active={s.underline} onClick={() => chain().toggleUnderline().run()} />
        <ToolButton icon={Strikethrough} label="Strikethrough" active={s.strike} onClick={() => chain().toggleStrike().run()} />
        <SwatchPopover
          icon={Baseline}
          label="Text colour"
          swatches={TEXT_COLORS}
          current={s.color}
          onPick={(value) => (value ? chain().setColor(value).run() : chain().unsetColor().run())}
          text
        />
        <SwatchPopover
          icon={Highlighter}
          label="Highlight"
          swatches={HIGHLIGHTS}
          current={s.highlight}
          onPick={(value) => (value ? chain().setHighlight({ color: value }).run() : chain().unsetHighlight().run())}
        />
      </Group>
      <Sep />
      <Group>
        <ToolButton icon={AlignLeft} label="Align left" active={s.left} onClick={() => chain().setTextAlign("left").run()} />
        <ToolButton icon={AlignCenter} label="Centre" active={s.center} onClick={() => chain().setTextAlign("center").run()} />
        <ToolButton icon={AlignRight} label="Align right" active={s.right} onClick={() => chain().setTextAlign("right").run()} />
      </Group>
      <Sep />
      <Group>
        <ToolButton icon={List} label="Bulleted list" active={s.bullet} onClick={() => chain().toggleBulletList().run()} />
        <ToolButton icon={ListOrdered} label="Numbered list" active={s.ordered} onClick={() => chain().toggleOrderedList().run()} />
        <ToolButton icon={ListChecks} label="Checklist" active={s.task} onClick={() => chain().toggleTaskList().run()} />
        <ToolButton icon={Quote} label="Quote" active={s.quote} onClick={() => chain().toggleBlockquote().run()} />
        <ToolButton icon={Code2} label="Code block" active={s.code} onClick={() => chain().toggleCodeBlock().run()} />
      </Group>
      <Sep />
      <Group>
        <ToolButton icon={Link2} label="Link" shortcut="Ctrl+K" active={s.link} onClick={onLink} />
        <ToolButton icon={ImagePlus} label="Image" onClick={onImage} />
        <TableMenu editor={editor} active={s.table} />
        <ToolButton icon={Sigma} label="Inline formula" onClick={() => onMath("inline")} />
        <ToolButton icon={SquareFunction} label="Formula block" onClick={() => onMath("block")} />
        <ToolButton icon={Minus} label="Divider" onClick={() => chain().setHorizontalRule().run()} />
        <ToolButton icon={RemoveFormatting} label="Clear formatting" onClick={() => chain().unsetAllMarks().clearNodes().run()} />
      </Group>
    </div>
  );
}

function SwatchPopover({
  icon: Icon,
  label,
  swatches,
  current,
  onPick,
  text,
}: {
  icon: LucideIcon;
  label: string;
  swatches: { name: string; value: string | null }[];
  current: string | null;
  onPick: (value: string | null) => void;
  text?: boolean;
}) {
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={label} className="relative shrink-0" onMouseDown={(e) => e.preventDefault()}>
              <Icon />
              <span className="absolute inset-x-2 bottom-1 h-0.5 rounded-full" style={{ background: current ?? "transparent" }} />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <PopoverContent className="w-auto p-2" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="grid grid-cols-4 gap-1.5">
          {swatches.map((swatch) => (
            <button
              key={swatch.name}
              type="button"
              title={swatch.name}
              aria-label={swatch.name}
              aria-pressed={current === swatch.value}
              onClick={() => onPick(swatch.value)}
              className={cn(
                "flex size-8 items-center justify-center rounded-md border text-sm font-semibold",
                current === swatch.value && "ring-primary ring-2 ring-offset-1",
              )}
              style={text ? { color: swatch.value ?? undefined } : { background: swatch.value ?? undefined }}
            >
              {text ? "A" : swatch.value ? "" : "∅"}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function TableMenu({ editor, active }: { editor: Editor; active: boolean }) {
  const chain = () => editor.chain().focus();
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Table"
              className={cn("shrink-0", active && "bg-accent")}
              onMouseDown={(e) => e.preventDefault()}
            >
              <Table2 />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Table</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onSelect={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>Insert table (3 × 3)</DropdownMenuItem>
        {active && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => chain().addRowAfter().run()}>Add row below</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => chain().addColumnAfter().run()}>Add column right</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => chain().deleteRow().run()}>Delete row</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => chain().deleteColumn().run()}>Delete column</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => chain().toggleHeaderRow().run()}>Toggle header row</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => chain().mergeOrSplit().run()}>Merge or split cells</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => chain().deleteTable().run()}>
              Delete table
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
