/**
 * The file types Pulsera stores, and checks that a file really is what its name
 * says (by its first bytes), so a renamed program can't slip in as a "PDF".
 */

export type DocumentKind = "pdf" | "word" | "presentation" | "spreadsheet" | "text" | "image" | "audio" | "other";

type TypeInfo = { mime: string; kind: DocumentKind; label: string; signature: Signature };
type Signature = "pdf" | "png" | "jpeg" | "webp" | "zip" | "ole" | "text";

export const FILE_TYPES: Record<string, TypeInfo> = {
  pdf: { mime: "application/pdf", kind: "pdf", label: "PDF", signature: "pdf" },
  doc: { mime: "application/msword", kind: "word", label: "Word", signature: "ole" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", kind: "word", label: "Word", signature: "zip" },
  ppt: { mime: "application/vnd.ms-powerpoint", kind: "presentation", label: "PowerPoint", signature: "ole" },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", kind: "presentation", label: "PowerPoint", signature: "zip" },
  xls: { mime: "application/vnd.ms-excel", kind: "spreadsheet", label: "Excel", signature: "ole" },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", kind: "spreadsheet", label: "Excel", signature: "zip" },
  txt: { mime: "text/plain", kind: "text", label: "Text", signature: "text" },
  jpg: { mime: "image/jpeg", kind: "image", label: "JPG image", signature: "jpeg" },
  jpeg: { mime: "image/jpeg", kind: "image", label: "JPG image", signature: "jpeg" },
  png: { mime: "image/png", kind: "image", label: "PNG image", signature: "png" },
  webp: { mime: "image/webp", kind: "image", label: "WebP image", signature: "webp" },
};

/** For `<input accept>`: extensions plus MIME types (some phones only match one). */
export const DOCUMENT_ACCEPT = [
  ...Object.keys(FILE_TYPES).map((ext) => `.${ext}`),
  ...new Set(Object.values(FILE_TYPES).map((t) => t.mime)),
].join(",");

export const IMAGE_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";
export const PDF_ACCEPT = ".pdf,application/pdf";

export const SUPPORTED_LIST = "PDF, Word, PowerPoint, Excel, TXT, JPG, PNG and WebP";

export function extensionOf(name: string): string {
  const match = /\.([a-z0-9]{1,10})$/i.exec(name.trim());
  return match ? match[1].toLowerCase() : "";
}

export function typeInfo(ext: string): TypeInfo | undefined {
  return FILE_TYPES[ext.toLowerCase()];
}

export function kindLabel(kind: string): string {
  switch (kind) {
    case "pdf":
      return "PDF";
    case "word":
      return "Word";
    case "presentation":
      return "PowerPoint";
    case "spreadsheet":
      return "Excel";
    case "text":
      return "Text";
    case "image":
      return "Image";
    case "audio":
      return "Audio";
    default:
      return "File";
  }
}

function startsWith(bytes: Uint8Array, prefix: number[], offset = 0) {
  if (bytes.length < offset + prefix.length) return false;
  return prefix.every((value, i) => bytes[offset + i] === value);
}

function matchesSignature(bytes: Uint8Array, signature: Signature): boolean {
  switch (signature) {
    case "pdf": {
      // "%PDF-" may follow a little junk; readers accept it within the first 1 KB.
      const head = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
      return head.includes("%PDF-");
    }
    case "png":
      return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "jpeg":
      return startsWith(bytes, [0xff, 0xd8, 0xff]);
    case "webp":
      return startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8);
    case "zip":
      return startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]);
    case "ole":
      return startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case "text":
      return looksLikeText(bytes);
  }
}

/** Plain text: no NUL bytes and valid UTF-8 (or UTF-16 with a byte-order mark). */
function looksLikeText(bytes: Uint8Array): boolean {
  if (startsWith(bytes, [0xff, 0xfe]) || startsWith(bytes, [0xfe, 0xff])) return true;
  const sample = bytes.subarray(0, 8192);
  if (sample.includes(0)) return false;
  try {
    // Cut a possibly split multi-byte character at the end of the sample.
    new TextDecoder("utf-8", { fatal: true }).decode(sample.length === 8192 ? sample.subarray(0, 8188) : sample);
    return true;
  } catch {
    return false;
  }
}

export type CheckedType = { ext: string; mime: string; kind: DocumentKind; label: string };

export class UnsupportedFileError extends Error {}

/**
 * Validates a file by extension and content. JPG/PNG/WebP files with the wrong
 * extension are accepted under their real type; anything else that doesn't match
 * is rejected with a readable reason.
 */
export function checkFileType(name: string, head: Uint8Array): CheckedType {
  const ext = extensionOf(name);
  const info = typeInfo(ext);
  if (!info) {
    throw new UnsupportedFileError(ext ? `.${ext} files aren't supported. Upload ${SUPPORTED_LIST}.` : `Files need an extension such as .pdf. Upload ${SUPPORTED_LIST}.`);
  }
  if (matchesSignature(head, info.signature)) {
    return { ext: ext === "jpeg" ? "jpg" : ext, mime: info.mime, kind: info.kind, label: info.label };
  }
  if (info.kind === "image") {
    for (const real of ["jpg", "png", "webp"] as const) {
      const realInfo = FILE_TYPES[real];
      if (matchesSignature(head, realInfo.signature)) return { ext: real, mime: realInfo.mime, kind: "image", label: realInfo.label };
    }
  }
  throw new UnsupportedFileError(`This file isn't a valid ${info.label} file, or it is damaged.`);
}

export async function readHead(file: Blob, bytes = 8192): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, bytes).arrayBuffer());
}

/** A name that is safe to store and to download: no path parts or control characters. */
export function cleanFileName(name: string, fallback = "Document"): string {
  const base = name
    .replace(/[\\/]/g, "-")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 255);
  return base || fallback;
}

/** "Lecture 3.pdf" → "Lecture 3". */
export function baseName(name: string): string {
  return name.replace(/\.[a-z0-9]{1,10}$/i, "") || name;
}

/** Keeps the extension when a document is renamed without one. */
export function withExtension(name: string, ext: string): string {
  const cleaned = cleanFileName(name);
  return extensionOf(cleaned) === ext ? cleaned : `${cleaned}.${ext}`;
}
