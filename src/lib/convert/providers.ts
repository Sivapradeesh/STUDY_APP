import "server-only";

/**
 * Server-side document conversion. Office files need LibreOffice (or a hosted
 * service), which can't run in the browser or in a plain serverless function,
 * so a provider is configured with environment variables:
 *
 * - GOTENBERG_URL (+ optional GOTENBERG_BASIC_AUTH "user:password"):
 *   a Gotenberg server, https://gotenberg.dev. Office → PDF only.
 * - CLOUDCONVERT_API_KEY: CloudConvert, https://cloudconvert.com.
 *   Office → PDF, and PDF → DOCX / PPTX.
 *
 * Only the file itself is sent, under a generic name; no account details.
 */

export type ConvertTarget = "pdf" | "docx" | "pptx";
export type Provider = "gotenberg" | "cloudconvert";

export class ConvertError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
  }
}

export function configuredProvider(): { provider: Provider | null; targets: ConvertTarget[] } {
  if (process.env.CLOUDCONVERT_API_KEY) return { provider: "cloudconvert", targets: ["pdf", "docx", "pptx"] };
  if (process.env.GOTENBERG_URL) return { provider: "gotenberg", targets: ["pdf"] };
  return { provider: null, targets: [] };
}

const TIMEOUT_MS = 100_000;

async function withTimeout<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await work(controller.signal);
  } catch (error) {
    if (controller.signal.aborted) throw new ConvertError("The conversion took too long. Try a smaller file.", 504);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function gotenberg(file: Blob, ext: string): Promise<Uint8Array> {
  const base = process.env.GOTENBERG_URL!.replace(/\/+$/, "");
  const form = new FormData();
  form.append("files", file, `document.${ext}`);
  const headers: Record<string, string> = {};
  if (process.env.GOTENBERG_BASIC_AUTH) headers.Authorization = `Basic ${Buffer.from(process.env.GOTENBERG_BASIC_AUTH).toString("base64")}`;
  return withTimeout(async (signal) => {
    const response = await fetch(`${base}/forms/libreoffice/convert`, { method: "POST", body: form, headers, signal });
    if (!response.ok) throw new ConvertError(response.status === 400 ? "The converter couldn't read this file. It may be damaged or protected." : "The conversion service didn't respond properly. Try again later.");
    return new Uint8Array(await response.arrayBuffer());
  });
}

type CcTask = { name: string; operation: string; status: string; message?: string; result?: { form?: { url: string; parameters: Record<string, string> }; files?: { url: string }[] } };

async function cloudconvert(file: Blob, ext: string, target: ConvertTarget): Promise<Uint8Array> {
  const key = process.env.CLOUDCONVERT_API_KEY!;
  const auth = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  return withTimeout(async (signal) => {
    const created = await fetch("https://api.cloudconvert.com/v2/jobs", {
      method: "POST",
      headers: auth,
      signal,
      body: JSON.stringify({
        tasks: {
          upload: { operation: "import/upload" },
          convert: { operation: "convert", input: "upload", input_format: ext, output_format: target },
          download: { operation: "export/url", input: "convert" },
        },
      }),
    });
    if (!created.ok) throw new ConvertError(created.status === 401 || created.status === 403 ? "The conversion service isn't set up correctly." : "The conversion service is unavailable. Try again later.");
    const job = (await created.json()) as { data: { id: string; tasks: CcTask[] } };
    const form = job.data.tasks.find((t) => t.name === "upload")?.result?.form;
    if (!form) throw new ConvertError("The conversion service didn't accept the file.");

    const upload = new FormData();
    for (const [name, value] of Object.entries(form.parameters)) upload.append(name, value);
    upload.append("file", file, `document.${ext}`);
    const sent = await fetch(form.url, { method: "POST", body: upload, signal });
    if (!sent.ok) throw new ConvertError("The file couldn't be sent to the conversion service.");

    const waited = await fetch(`https://sync.api.cloudconvert.com/v2/jobs/${job.data.id}`, { headers: auth, signal });
    if (!waited.ok) throw new ConvertError("The conversion service didn't finish.");
    const done = (await waited.json()) as { data: { status: string; tasks: CcTask[] } };
    const failed = done.data.tasks.find((t) => t.status === "error");
    if (done.data.status === "error" || failed) throw new ConvertError(failed?.message ? `The conversion failed: ${failed.message.slice(0, 200)}` : "The conversion failed.");
    const url = done.data.tasks.find((t) => t.name === "download")?.result?.files?.[0]?.url;
    if (!url) throw new ConvertError("The converted file wasn't returned.");
    const result = await fetch(url, { signal });
    if (!result.ok) throw new ConvertError("The converted file couldn't be downloaded.");
    return new Uint8Array(await result.arrayBuffer());
  });
}

function looksLike(bytes: Uint8Array, target: ConvertTarget) {
  if (target === "pdf") return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
  return bytes[0] === 0x50 && bytes[1] === 0x4b; // ZIP (DOCX/PPTX)
}

export async function convertFile(file: Blob, ext: string, target: ConvertTarget): Promise<{ bytes: Uint8Array; provider: Provider }> {
  const { provider, targets } = configuredProvider();
  if (!provider) throw new ConvertError("Document conversion isn't set up on this server.", 503);
  if (!targets.includes(target)) throw new ConvertError(`Converting to ${target.toUpperCase()} isn't available with the conversion service set up here.`, 503);
  const bytes = provider === "cloudconvert" ? await cloudconvert(file, ext, target) : await gotenberg(file, ext);
  if (!looksLike(bytes, target)) throw new ConvertError("The conversion service returned something unexpected.");
  return { bytes, provider };
}
