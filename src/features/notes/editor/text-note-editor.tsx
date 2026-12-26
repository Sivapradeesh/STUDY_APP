"use client";

import "katex/dist/katex.min.css";

import { EditorContent, useEditor, type Editor, type JSONContent } from "@tiptap/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { NameDialog } from "@/components/common/name-dialog";
import { useUserId } from "@/features/auth/auth-provider";
import { NOTE_IMAGE_TYPES, uploadNoteImage } from "@/lib/storage/note-images";
import { errorMessage } from "@/lib/supabase/errors";
import type { Json } from "@/types/database";
import type { Note } from "@/services/notes";
import type { NoteEdit } from "../use-autosave";
import { noteExtensions, type MathClick } from "./extensions";
import { MathDialog, type MathTarget } from "./math-dialog";
import { NoteToolbar } from "./note-toolbar";

/** Rich-text editing surface. Calls onChange with the full note on every edit. */
export function TextNoteEditor({
  note,
  title,
  onChange,
  onEditorReady,
}: {
  note: Note;
  title: string;
  onChange: (edit: NoteEdit) => void;
  onEditorReady?: (editor: Editor | null) => void;
}) {
  const userId = useUserId();
  const [mathTarget, setMathTarget] = useState<MathTarget | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef(title);
  const onChangeRef = useRef(onChange);
  const editorRef = useRef<Editor | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const emit = useCallback((editor: Editor) => {
    const text = editor.getText({ blockSeparator: "\n" });
    onChangeRef.current({
      title: titleRef.current,
      content: editor.getJSON() as Json,
      contentText: text,
      wordCount: editor.storage.characterCount.words(),
    });
  }, []);

  const insertImages = useCallback(
    async (files: File[], at?: number) => {
      const editor = editorRef.current;
      if (!editor) return;
      const images = files.filter((f) => NOTE_IMAGE_TYPES.includes(f.type));
      if (images.length === 0) return toast.error("Choose a JPG, PNG, WebP or GIF image.");
      const id = toast.loading(images.length === 1 ? "Adding image…" : `Adding ${images.length} images…`);
      try {
        for (const file of images) {
          const path = await uploadNoteImage(userId, note.id, file);
          const chain = editor.chain().focus();
          (at !== undefined ? chain.insertContentAt(at, { type: "image", attrs: { path } }) : chain.insertContent({ type: "image", attrs: { path } })).run();
        }
        toast.success(images.length === 1 ? "Image added" : "Images added", { id });
      } catch (error) {
        toast.error(navigator.onLine ? errorMessage(error) : "Images can be added when you're online.", { id });
      }
    },
    [note.id, userId],
  );

  const onMathClick = useCallback<MathClick>((kind, node, pos) => {
    setMathTarget({ kind, latex: (node.attrs.latex as string) ?? "", pos });
  }, []);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: noteExtensions({ onMathClick: (...args) => onMathClick(...args) }),
    content: (note.content as JSONContent | null) ?? "",
    editorProps: {
      attributes: { class: "tiptap min-h-[50vh] px-1 pb-24 focus:outline-none", "aria-label": "Note content", spellcheck: "true" },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []);
        if (files.some((f) => f.type.startsWith("image/"))) {
          void insertImages(files);
          return true;
        }
        return false;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (moved || !files.some((f) => f.type.startsWith("image/"))) return false;
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        void insertImages(files, pos);
        return true;
      },
      handleKeyDown: (_view, event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
          event.preventDefault();
          setLinkOpen(true);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: e }) => emit(e),
  });

  useEffect(() => {
    editorRef.current = editor;
    onEditorReady?.(editor);
    return () => onEditorReady?.(null);
  }, [editor, onEditorReady]);

  // A title change is saved along with the content.
  useEffect(() => {
    if (titleRef.current === title) return;
    titleRef.current = title;
    if (editorRef.current) emit(editorRef.current);
  }, [title, emit]);

  if (!editor) return <div className="min-h-[50vh]" aria-busy />;

  return (
    <>
      <NoteToolbar
        editor={editor}
        onLink={() => setLinkOpen(true)}
        onImage={() => fileRef.current?.click()}
        onMath={(kind) => {
          const { from, to } = editor.state.selection;
          setMathTarget({ kind, latex: editor.state.doc.textBetween(from, to, " "), pos: null });
        }}
      />
      <div className="pulsera-prose mx-auto w-full max-w-3xl px-4 pt-4 sm:px-8">
        <EditorContent editor={editor} />
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={NOTE_IMAGE_TYPES.join(",")}
        multiple
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) void insertImages(files);
        }}
      />
      <NameDialog
        open={linkOpen}
        onOpenChange={setLinkOpen}
        title={editor.isActive("link") ? "Edit link" : "Add link"}
        description="Leave it empty to remove the link."
        label="Web address"
        placeholder="https://example.com"
        submitLabel="Save"
        maxLength={2000}
        initialValue={(editor.getAttributes("link").href as string | undefined) ?? ""}
        onSubmit={async (value) => {
          const href = value.trim();
          const chain = editor.chain().focus().extendMarkRange("link");
          if (!href) return chain.unsetLink().run();
          const safe = /^(https?:|mailto:)/i.test(href) ? href : `https://${href}`;
          if (editor.state.selection.empty && !editor.isActive("link")) {
            return chain.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href: safe } }] }).run();
          }
          return chain.setLink({ href: safe }).run();
        }}
      />
      <MathDialog
        target={mathTarget}
        onOpenChange={(open) => !open && setMathTarget(null)}
        onSubmit={(latex) => {
          if (!mathTarget) return;
          const chain = editor.chain().focus();
          if (mathTarget.pos === null) {
            (mathTarget.kind === "inline" ? chain.deleteSelection().insertInlineMath({ latex }) : chain.insertBlockMath({ latex })).run();
          } else if (mathTarget.kind === "inline") {
            chain.setNodeSelection(mathTarget.pos).updateInlineMath({ latex }).run();
          } else {
            chain.setNodeSelection(mathTarget.pos).updateBlockMath({ latex }).run();
          }
        }}
        onDelete={() => {
          if (!mathTarget || mathTarget.pos === null) return;
          const chain = editor.chain().focus().setNodeSelection(mathTarget.pos);
          (mathTarget.kind === "inline" ? chain.deleteInlineMath() : chain.deleteBlockMath()).run();
        }}
      />
    </>
  );
}
