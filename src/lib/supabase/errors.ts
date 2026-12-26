import type { PostgrestError } from "@supabase/supabase-js";

/** Error with a message that is safe and useful to show to the user. */
export class AppError extends Error {
  readonly code?: string;
  readonly hint?: string;
  readonly status?: number;

  constructor(message: string, options: { code?: string; hint?: string; status?: number; cause?: unknown } = {}) {
    super(message, { cause: options.cause });
    this.name = "AppError";
    this.code = options.code;
    this.hint = options.hint;
    this.status = options.status;
  }
}

const FRIENDLY: Record<string, string> = {
  "23505": "Something with that name already exists here.",
  "23503": "That item no longer exists. Refresh and try again.",
  "23514": "Some of the values aren't allowed. Check the form and try again.",
  "42501": "You don't have permission to do that.",
  PGRST116: "That item could not be found.",
  "28000": "Your session has ended. Please sign in again.",
};

/** Readable text for the error codes our own database functions raise. */
const OWN_MESSAGES: Record<string, string> = {
  session_not_running: "That session isn't running any more. It may have been changed on another device.",
  session_not_paused: "That session isn't paused any more. It may have been changed on another device.",
  session_not_active: "That session has already ended.",
  invalid_status: "That action isn't allowed.",
  note_not_found: "That note no longer exists. It may have been deleted on another device.",
  page_not_found: "That page no longer exists. It may have been deleted on another device.",
  version_not_found: "That version is no longer in the history.",
  upload_missing: "The file didn't finish uploading. Try again.",
  document_file_locked: "A document's file can't be changed. Save the result as a new document instead.",
  "Storage quota exceeded": "Your storage is full. Delete files (and empty the recycle bin) to make room.",
};

export function toAppError(error: PostgrestError | Error | { message: string; code?: string; hint?: string }): AppError {
  if (error instanceof AppError) return error;
  const code = "code" in error ? (error.code as string | undefined) : undefined;
  const hint = "hint" in error ? ((error as { hint?: string }).hint ?? undefined) : undefined;
  // Errors raised by our own database functions carry a readable message (P0001/P0002).
  const own = code === "P0001" || code === "P0002" || code === "22023";
  const message = own
    ? (OWN_MESSAGES[error.message] ?? error.message)
    : (code && FRIENDLY[code]) || error.message || "Something went wrong.";
  return new AppError(message, { code, hint, cause: error });
}

type AnyResult = { data: unknown; error: PostgrestError | null };
/** The `data` type of a Supabase response when the request succeeded. */
type Success<R> = R extends { error: null; data: infer D } ? D : never;

/** Unwraps a Supabase response, throwing an AppError on failure. */
export function unwrap<R extends AnyResult>(result: R): NonNullable<Success<R>> {
  if (result.error) throw toAppError(result.error);
  return result.data as NonNullable<Success<R>>;
}

/** Like unwrap, for `.maybeSingle()` queries where "no row" is a normal answer. */
export function unwrapMaybe<R extends AnyResult>(result: R): NonNullable<Success<R>> | null {
  if (result.error) throw toAppError(result.error);
  return (result.data ?? null) as NonNullable<Success<R>> | null;
}

export function errorMessage(error: unknown): string {
  if (error instanceof AppError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}
