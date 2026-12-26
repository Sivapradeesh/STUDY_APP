import { describe, expect, it } from "vitest";

import { UnsupportedFileError, checkFileType, cleanFileName, extensionOf, withExtension } from "./file-types";

const bytes = (...values: number[]) => Uint8Array.from(values);
const text = (s: string) => new TextEncoder().encode(s);

describe("checkFileType", () => {
  it("accepts files whose content matches the extension", () => {
    expect(checkFileType("a.pdf", text("%PDF-1.7\n")).kind).toBe("pdf");
    expect(checkFileType("a.docx", bytes(0x50, 0x4b, 0x03, 0x04, 0)).kind).toBe("word");
    expect(checkFileType("a.ppt", bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)).kind).toBe("presentation");
    expect(checkFileType("notes.txt", text("hello\nworld")).kind).toBe("text");
    expect(checkFileType("photo.JPEG", bytes(0xff, 0xd8, 0xff, 0xe0)).ext).toBe("jpg");
  });

  it("corrects an image with the wrong extension", () => {
    const png = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    expect(checkFileType("photo.jpg", png)).toMatchObject({ ext: "png", mime: "image/png" });
  });

  it("rejects mismatched or unsupported files", () => {
    expect(() => checkFileType("virus.pdf", bytes(0x4d, 0x5a, 0x90))).toThrow(UnsupportedFileError);
    expect(() => checkFileType("setup.exe", bytes(0x4d, 0x5a))).toThrow(/aren't supported/);
    expect(() => checkFileType("noext", text("hi"))).toThrow(/extension/);
    expect(() => checkFileType("bin.txt", bytes(0x00, 0x01, 0x02))).toThrow();
  });
});

describe("names", () => {
  it("cleans names", () => {
    expect(cleanFileName("  ../a/b\u0007  c.pdf ")).toBe("..-a-b c.pdf");
    expect(cleanFileName("   ")).toBe("Document");
    expect(extensionOf("Report.Final.PDF")).toBe("pdf");
    expect(withExtension("Report", "pdf")).toBe("Report.pdf");
    expect(withExtension("Report.pdf", "pdf")).toBe("Report.pdf");
  });
});
