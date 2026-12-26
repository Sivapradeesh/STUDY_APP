"use client";

import katex from "katex";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type MathTarget = { kind: "inline" | "block"; latex: string; pos: number | null };

/** Write or edit a LaTeX formula with a live preview. */
export function MathDialog({
  target,
  onOpenChange,
  onSubmit,
  onDelete,
}: {
  target: MathTarget | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (latex: string) => void;
  onDelete: () => void;
}) {
  return (
    <Dialog open={!!target} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {target && (
          <MathForm key={`${target.kind}-${target.pos}`} target={target} onSubmit={onSubmit} onDelete={onDelete} onClose={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function MathForm({ target, onSubmit, onDelete, onClose }: { target: MathTarget; onSubmit: (latex: string) => void; onDelete: () => void; onClose: () => void }) {
  const [latex, setLatex] = useState(target.latex);
  const preview = useMemo(() => {
    try {
      return { html: katex.renderToString(latex || "\\;", { displayMode: target.kind === "block", throwOnError: true }), error: null };
    } catch (error) {
      return { html: null, error: error instanceof Error ? error.message.replace(/^KaTeX parse error: /, "") : "Invalid formula" };
    }
  }, [latex, target.kind]);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!latex.trim()) return;
        onSubmit(latex.trim());
        onClose();
      }}
    >
      <DialogHeader>
        <DialogTitle>{target.pos === null ? "Insert formula" : "Edit formula"}</DialogTitle>
        <DialogDescription>Write LaTeX, for example {"\\frac{a}{b}"}, x^2 or {"\\sum_{i=1}^{n} i"}.</DialogDescription>
      </DialogHeader>
      <div className="my-4 grid gap-3">
        <Label htmlFor="latex">Formula</Label>
        <Textarea
          id="latex"
          value={latex}
          onChange={(event) => setLatex(event.target.value)}
          rows={3}
          className="font-mono text-sm"
          autoFocus
          spellCheck={false}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) event.currentTarget.form?.requestSubmit();
          }}
        />
        <div className="bg-muted/50 min-h-16 overflow-x-auto rounded-md border p-3" aria-live="polite">
          {preview.html ? (
            <div dangerouslySetInnerHTML={{ __html: preview.html }} />
          ) : (
            <p className="text-destructive text-sm">{preview.error}</p>
          )}
        </div>
      </div>
      <DialogFooter className="gap-2 sm:justify-between">
        {target.pos !== null ? (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive"
            onClick={() => {
              onDelete();
              onClose();
            }}
          >
            Remove formula
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!latex.trim() || !!preview.error}>
            {target.pos === null ? "Insert" : "Save"}
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}
