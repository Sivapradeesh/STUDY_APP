/// <reference lib="webworker" />
import { detectDocument, processPage, type Pixels, type ScanEdits } from "./image-ops";

type Request =
  | { id: number; op: "process"; width: number; height: number; buffer: ArrayBuffer; edits: ScanEdits; maxSide: number }
  | { id: number; op: "detect"; width: number; height: number; buffer: ArrayBuffer };

self.onmessage = (event: MessageEvent<Request>) => {
  const message = event.data;
  try {
    const src: Pixels = { data: new Uint8ClampedArray(message.buffer), width: message.width, height: message.height };
    if (message.op === "detect") {
      self.postMessage({ id: message.id, quad: detectDocument(src) });
      return;
    }
    const out = processPage(src, message.edits, message.maxSide);
    self.postMessage({ id: message.id, width: out.width, height: out.height, buffer: out.data.buffer }, [out.data.buffer]);
  } catch (error) {
    self.postMessage({ id: message.id, error: error instanceof Error ? error.message : "Processing failed" });
  }
};
