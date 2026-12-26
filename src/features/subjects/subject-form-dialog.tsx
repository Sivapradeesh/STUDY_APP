"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { ColorPicker, IconPicker } from "@/components/common/appearance-pickers";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useUserId } from "@/features/auth/auth-provider";
import { AppError, errorMessage } from "@/lib/supabase/errors";
import type { Subject } from "@/services/subjects";
import { useCreateSubject, useCreateSubjectGroup, useSubjectGroups, useSubjects, useUpdateSubject } from "./hooks";
import { SubjectIconBadge } from "./subject-icon";

const NEW_GROUP = "__new__";
const NO_GROUP = "__none__";

const schema = z
  .object({
    name: z.string().trim().min(1, "Give the subject a name").max(120, "Use 120 characters or fewer"),
    code: z.string().trim().max(40, "Use 40 characters or fewer"),
    group: z.string(),
    new_group: z.string().trim().max(120, "Use 120 characters or fewer"),
    color: z.string(),
    icon: z.string(),
    description: z.string().trim().max(2000, "Use 2,000 characters or fewer"),
  })
  .refine((v) => v.group !== NEW_GROUP || v.new_group.length > 0, { path: ["new_group"], message: "Name the new group" });

type Values = z.infer<typeof schema>;

export function SubjectFormDialog({
  open,
  onOpenChange,
  subject,
  defaultGroupId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject?: Subject | null;
  defaultGroupId?: string | null;
  onSaved?: (subject: Subject) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        {open && (
          <SubjectForm
            key={subject?.id ?? "new"}
            subject={subject}
            defaultGroupId={defaultGroupId}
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

function SubjectForm({
  subject,
  defaultGroupId,
  onDone,
}: {
  subject?: Subject | null;
  defaultGroupId?: string | null;
  onDone: (saved?: Subject) => void;
}) {
  const userId = useUserId();
  const { data: groups = [] } = useSubjectGroups();
  const { data: subjects = [] } = useSubjects();
  const createSubject = useCreateSubject();
  const updateSubject = useUpdateSubject();
  const createGroup = useCreateSubjectGroup();

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: subject?.name ?? "",
      code: subject?.code ?? "",
      group: subject ? (subject.group_id ?? NO_GROUP) : (defaultGroupId ?? NO_GROUP),
      new_group: "",
      color: subject?.color ?? "teal",
      icon: subject?.icon ?? "book-open",
      description: subject?.description ?? "",
    },
  });
  const { errors, isSubmitting } = form.formState;
  const [group, color, icon] = useWatch({ control: form.control, name: ["group", "color", "icon"] });

  async function onSubmit(values: Values) {
    try {
      let groupId: string | null = values.group === NO_GROUP ? null : values.group;
      if (values.group === NEW_GROUP) {
        const created = await createGroup.mutateAsync({ name: values.new_group, position: groups.length });
        groupId = created.id;
      }
      const patch = {
        name: values.name,
        code: values.code || null,
        group_id: groupId,
        color: values.color,
        icon: values.icon,
        description: values.description || null,
      };
      if (subject) {
        const saved = await updateSubject.mutateAsync({ id: subject.id, patch });
        toast.success("Subject updated");
        onDone(saved);
      } else {
        const position = subjects.filter((s) => s.group_id === groupId).length;
        const saved = await createSubject.mutateAsync({ ...patch, user_id: userId, position });
        toast.success(`${saved.name} created`);
        onDone(saved);
      }
    } catch (error) {
      if (error instanceof AppError && error.code === "23505") {
        form.setError("name", { message: "You already have a subject with this name in this group" });
      } else {
        toast.error(errorMessage(error));
      }
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <DialogHeader>
        <DialogTitle>{subject ? "Edit subject" : "New subject"}</DialogTitle>
        <DialogDescription>
          {subject ? "Change how this subject is named and shown." : "A subject holds folders, notes and files for one course."}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup className="my-6">
        <div className="flex items-start gap-3">
          <SubjectIconBadge icon={icon} color={color} size="lg" className="mt-6" />
          <Field data-invalid={!!errors.name} className="flex-1">
            <FieldLabel htmlFor="subject-name">Name</FieldLabel>
            <Input id="subject-name" autoFocus placeholder="e.g. Cloud Computing" aria-invalid={!!errors.name} {...form.register("name")} />
            <FieldError errors={[errors.name]} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.code}>
            <FieldLabel htmlFor="subject-code">Course code</FieldLabel>
            <Input id="subject-code" placeholder="Optional" aria-invalid={!!errors.code} {...form.register("code")} />
            <FieldError errors={[errors.code]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="subject-group">Group</FieldLabel>
            <Controller
              control={form.control}
              name="group"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="subject-group" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_GROUP}>Ungrouped</SelectItem>
                    {groups.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.name}
                      </SelectItem>
                    ))}
                    <SelectSeparator />
                    <SelectItem value={NEW_GROUP}>New group…</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
        </div>

        {group === NEW_GROUP && (
          <Field data-invalid={!!errors.new_group}>
            <FieldLabel htmlFor="subject-new-group">New group name</FieldLabel>
            <Input id="subject-new-group" placeholder="e.g. MCA Semester 4" aria-invalid={!!errors.new_group} {...form.register("new_group")} />
            <FieldError errors={[errors.new_group]} />
          </Field>
        )}

        <Field>
          <FieldLabel>Colour</FieldLabel>
          <Controller control={form.control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={(c) => field.onChange(c ?? "teal")} />} />
        </Field>

        <Field>
          <FieldLabel>Icon</FieldLabel>
          <Controller control={form.control} name="icon" render={({ field }) => <IconPicker value={field.value} color={color} onChange={field.onChange} />} />
        </Field>

        <Field data-invalid={!!errors.description}>
          <FieldLabel htmlFor="subject-description">Description</FieldLabel>
          <Textarea id="subject-description" rows={2} placeholder="Optional" aria-invalid={!!errors.description} {...form.register("description")} />
          <FieldError errors={[errors.description]} />
        </Field>
      </FieldGroup>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={() => onDone()}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Spinner />} {subject ? "Save changes" : "Create subject"}
        </Button>
      </DialogFooter>
    </form>
  );
}
