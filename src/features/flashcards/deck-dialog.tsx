"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { ColorPicker } from "@/components/common/appearance-pickers";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useSubjects } from "@/features/subjects/hooks";
import { LIMITS, type Deck } from "@/services/revision";
import { parseCardText } from "./import";
import { useCreateDeck, useUpdateDeck } from "./hooks";

const NONE = "__none__";

const schema = z.object({
  name: z.string().trim().min(1, "Give the deck a name").max(LIMITS.deckName, `Use ${LIMITS.deckName} characters or fewer`),
  description: z.string().trim().max(LIMITS.deckDescription, `Use ${LIMITS.deckDescription} characters or fewer`),
  subject: z.string(),
  color: z.string(),
  cards: z.string(),
});
type Values = z.infer<typeof schema>;

export function SubjectSelect({ id, value, onChange }: { id: string; value: string | null; onChange: (value: string | null) => void }) {
  const { data: subjects = [] } = useSubjects();
  return (
    <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>No subject</SelectItem>
        {subjects
          .filter((s) => !s.is_archived || s.id === value)
          .map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {s.name}
            </SelectItem>
          ))}
      </SelectContent>
    </Select>
  );
}

export function DeckDialog({
  open,
  onOpenChange,
  deck,
  defaultSubjectId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deck?: Deck | null;
  defaultSubjectId?: string | null;
  onSaved?: (deck: Deck) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        {open && (
          <DeckForm
            deck={deck}
            defaultSubjectId={defaultSubjectId ?? null}
            onDone={(saved) => {
              onOpenChange(false);
              if (saved) onSaved?.(saved);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function DeckForm({ deck, defaultSubjectId, onDone }: { deck?: Deck | null; defaultSubjectId: string | null; onDone: (saved?: Deck) => void }) {
  const create = useCreateDeck();
  const update = useUpdateDeck();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: deck?.name ?? "",
      description: deck?.description ?? "",
      subject: deck ? (deck.subject_id ?? NONE) : (defaultSubjectId ?? NONE),
      color: deck?.color ?? "teal",
      cards: "",
    },
  });
  const { errors, isSubmitting } = form.formState;

  async function onSubmit(values: Values) {
    const patch = {
      name: values.name,
      description: values.description || null,
      subject_id: values.subject === NONE ? null : values.subject,
      color: values.color,
    };
    try {
      if (deck) {
        const saved = await update.mutateAsync({ id: deck.id, patch });
        toast.success("Deck updated");
        onDone(saved);
        return;
      }
      const { cards, skipped } = parseCardText(values.cards);
      const saved = await create.mutateAsync({ deck: patch, cards, source: cards.length ? "import" : "manual" });
      toast.success(cards.length ? `${saved.name} created with ${cards.length} card${cards.length === 1 ? "" : "s"}` : `${saved.name} created`, {
        description: skipped ? `${skipped} line${skipped === 1 ? "" : "s"} had no separator and were skipped.` : undefined,
      });
      onDone(saved);
    } catch {
      // The mutation already showed the error.
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <DialogHeader>
        <DialogTitle>{deck ? "Edit deck" : "New flashcard deck"}</DialogTitle>
        <DialogDescription>{deck ? "Change the deck's name, subject or colour." : "A deck is a set of cards you review with spaced repetition."}</DialogDescription>
      </DialogHeader>
      <FieldGroup className="my-6">
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="deck-name">Name</FieldLabel>
          <Input id="deck-name" autoFocus placeholder="e.g. Cloud service models" aria-invalid={!!errors.name} {...form.register("name")} />
          <FieldError errors={[errors.name]} />
        </Field>
        <Field>
          <FieldLabel htmlFor="deck-subject">Subject</FieldLabel>
          <Controller control={form.control} name="subject" render={({ field }) => <SubjectSelect id="deck-subject" value={field.value === NONE ? null : field.value} onChange={(v) => field.onChange(v ?? NONE)} />} />
        </Field>
        <Field data-invalid={!!errors.description}>
          <FieldLabel htmlFor="deck-description">Description</FieldLabel>
          <Textarea id="deck-description" rows={2} placeholder="Optional" aria-invalid={!!errors.description} {...form.register("description")} />
          <FieldError errors={[errors.description]} />
        </Field>
        <Field>
          <FieldLabel>Colour</FieldLabel>
          <Controller control={form.control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={(c) => field.onChange(c ?? "teal")} />} />
        </Field>
        {!deck && (
          <Field>
            <FieldLabel htmlFor="deck-cards">Cards (optional)</FieldLabel>
            <Textarea id="deck-cards" rows={5} className="font-mono text-xs" placeholder={"IaaS | Infrastructure as a service\nPaaS | Platform as a service"} {...form.register("cards")} />
            <FieldDescription>One card per line: front and back separated by a tab, “::” or “|”. You can also add cards later.</FieldDescription>
          </Field>
        )}
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onDone()}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Spinner />} {deck ? "Save" : "Create deck"}
        </Button>
      </DialogFooter>
    </form>
  );
}
