"use client";

import Image from "@tiptap/extension-image";
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { ImageOff } from "lucide-react";
import { useEffect, useState } from "react";

import { Spinner } from "@/components/ui/spinner";
import { noteImageUrl } from "@/lib/storage/note-images";
import { cn } from "@/lib/utils";

/**
 * Images live in a private storage bucket, so the note stores only the file's
 * path; a short-lived link is created whenever the image is shown.
 */
export const NoteImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      src: { default: null, rendered: false },
      path: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-path"),
        renderHTML: (attributes) => (attributes.path ? { "data-path": attributes.path } : {}),
      },
      width: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-width"),
        renderHTML: (attributes) => (attributes.width ? { "data-width": attributes.width } : {}),
      },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(NoteImageView);
  },
}).configure({ inline: false, allowBase64: false });

const WIDTHS = [
  { value: "33", label: "S" },
  { value: "66", label: "M" },
  { value: null, label: "L" },
] as const;

function NoteImageView({ node, selected, updateAttributes, editor }: ReactNodeViewProps) {
  const path = node.attrs.path as string | null;
  const width = node.attrs.width as string | null;
  const [state, setState] = useState<{ path: string | null; url: string | null; failed: boolean }>({ path: null, url: null, failed: false });

  useEffect(() => {
    if (!path) return;
    let active = true;
    noteImageUrl(path)
      .then((url) => active && setState({ path, url, failed: false }))
      .catch(() => active && setState({ path, url: null, failed: true }));
    return () => {
      active = false;
    };
  }, [path]);

  const current = state.path === path ? state : { url: null, failed: !path };

  return (
    <NodeViewWrapper className="my-3" data-drag-handle>
      <figure
        className={cn("relative mx-auto max-w-full", selected && "ring-primary rounded-md ring-2 ring-offset-2")}
        style={{ width: width ? `${width}%` : "100%" }}
      >
        {current.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- private, signed, short-lived URL
          <img src={current.url} alt={(node.attrs.alt as string) ?? ""} className="w-full rounded-md" draggable={false} />
        ) : (
          <div className="bg-muted text-muted-foreground flex aspect-video w-full items-center justify-center gap-2 rounded-md text-sm">
            {current.failed ? (
              <>
                <ImageOff className="size-4" /> Image is shown when you&apos;re online
              </>
            ) : (
              <Spinner />
            )}
          </div>
        )}
        {selected && editor.isEditable && (
          <div className="bg-popover absolute top-2 right-2 flex gap-1 rounded-md border p-1 shadow-sm">
            {WIDTHS.map((w) => (
              <button
                key={w.label}
                type="button"
                className={cn(
                  "hover:bg-accent rounded px-2 py-0.5 text-xs font-medium",
                  width === w.value && "bg-accent",
                )}
                onClick={() => updateAttributes({ width: w.value })}
                aria-label={`Image size ${w.label}`}
              >
                {w.label}
              </button>
            ))}
          </div>
        )}
      </figure>
    </NodeViewWrapper>
  );
}
