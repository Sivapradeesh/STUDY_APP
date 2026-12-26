"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { AppError, errorMessage } from "@/lib/supabase/errors";

/** Small dialog that asks for one name (new folder, rename, new group…). */
export function NameDialog({
  open,
  onOpenChange,
  title,
  description,
  label = "Name",
  initialValue = "",
  placeholder,
  submitLabel = "Save",
  maxLength = 120,
  onSubmit,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  label?: string;
  initialValue?: string;
  placeholder?: string;
  submitLabel?: string;
  maxLength?: number;
  onSubmit: (name: string) => Promise<unknown>;
  children?: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <NameForm
            title={title}
            description={description}
            label={label}
            initialValue={initialValue}
            placeholder={placeholder}
            submitLabel={submitLabel}
            maxLength={maxLength}
            onSubmit={onSubmit}
            onClose={() => onOpenChange(false)}
          >
            {children}
          </NameForm>
        )}
      </DialogContent>
    </Dialog>
  );
}

function NameForm({
  title,
  description,
  label,
  initialValue,
  placeholder,
  submitLabel,
  maxLength,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  label: string;
  initialValue: string;
  placeholder?: string;
  submitLabel: string;
  maxLength: number;
  onSubmit: (name: string) => Promise<unknown>;
  onClose: () => void;
  children?: ReactNode;
}) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const name = value.trim();
    if (!name) return setError("Enter a name");
    if (name.length > maxLength) return setError(`Use ${maxLength} characters or fewer`);
    setPending(true);
    try {
      await onSubmit(name);
      onClose();
    } catch (err) {
      setError(err instanceof AppError && err.code === "23505" ? "Something with this name already exists here" : errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <div className="my-5 space-y-4">
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor="name-dialog-input">{label}</FieldLabel>
          <Input
            id="name-dialog-input"
            autoFocus
            value={value}
            placeholder={placeholder}
            aria-invalid={!!error}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            onFocus={(e) => e.currentTarget.select()}
          />
          <FieldError>{error}</FieldError>
        </Field>
        {children}
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />} {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
