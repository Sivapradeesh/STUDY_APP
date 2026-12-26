"use client";

/** Helpers for exporting a note from what is on screen (formatting, formulas and images included). */

export function safeFileName(title: string) {
  return (title.trim() || "note").replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").slice(0, 120);
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** The app's CSS rules (same-origin sheets only), so an exported file keeps its look. */
function collectCss(): string {
  const parts: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) parts.push(rule.cssText);
    } catch {
      // Cross-origin sheet: skip.
    }
  }
  return parts.join("\n");
}

async function toDataUrl(src: string): Promise<string | null> {
  try {
    const blob = await (await fetch(src)).blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/** A copy of the rendered note without editor-only controls. */
function cleanClone(root: HTMLElement): HTMLElement {
  const clone = root.cloneNode(true) as HTMLElement;
  clone.removeAttribute("contenteditable");
  clone.querySelectorAll("[contenteditable]").forEach((el) => el.removeAttribute("contenteditable"));
  clone.querySelectorAll("button, .column-resize-handle, .ProseMirror-gapcursor, .ProseMirror-separator, .ProseMirror-trailingBreak").forEach((el) => el.remove());
  clone.querySelectorAll("input[type=checkbox]").forEach((el) => {
    const input = el as HTMLInputElement;
    if (input.checked) input.setAttribute("checked", "");
    input.setAttribute("disabled", "");
  });
  return clone;
}

function documentHtml(title: string, body: string, css: string, dark: boolean) {
  return `<!DOCTYPE html>
<html lang="en"${dark ? ' class="dark"' : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${css}</style>
<style>body{margin:0;padding:40px 24px;background:var(--background);} main{max-width:760px;margin:0 auto;} h1.note-title{font-size:32px;font-weight:600;margin:0 0 24px;}</style>
</head>
<body>
<main class="pulsera-prose"><h1 class="note-title">${escapeHtml(title)}</h1>${body}</main>
</body>
</html>`;
}

/** Downloads the note as a single self-contained HTML file (images embedded). */
export async function exportHtml(root: HTMLElement, title: string) {
  const clone = cleanClone(root);
  await Promise.all(
    Array.from(clone.querySelectorAll("img")).map(async (img) => {
      const data = img.src ? await toDataUrl(img.src) : null;
      if (data) img.src = data;
      else img.remove();
    }),
  );
  const html = documentHtml(title, clone.innerHTML, collectCss(), false);
  downloadBlob(new Blob([html], { type: "text/html" }), `${safeFileName(title)}.html`);
}

/** Opens the browser's print dialog for the note (choose "Save as PDF" there). */
export function printNote(root: HTMLElement, title: string) {
  const clone = cleanClone(root);
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument!;
  doc.open();
  doc.write(documentHtml(title, clone.innerHTML, collectCss(), false));
  doc.close();
  const images = Array.from(doc.images);
  Promise.all(images.map((img) => (img.complete ? Promise.resolve() : new Promise((r) => ((img.onload = r), (img.onerror = r)))))).then(() => {
    iframe.contentWindow!.focus();
    iframe.contentWindow!.print();
    window.setTimeout(() => iframe.remove(), 60_000);
  });
}

export function exportText(text: string, title: string) {
  downloadBlob(new Blob([`${title}\n\n${text}`], { type: "text/plain;charset=utf-8" }), `${safeFileName(title)}.txt`);
}
