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

  it("recognises audio recordings and fixes their extension", () => {
    const webm = bytes(0x1a, 0x45, 0xdf, 0xa3, 0x9f);
    const m4a = Uint8Array.from([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41]);
    expect(checkFileType("Lecture.webm", webm)).toMatchObject({ kind: "audio", mime: "audio/webm" });
    expect(checkFileType("Lecture.m4a", m4a)).toMatchObject({ kind: "audio", mime: "audio/mp4" });
    expect(checkFileType("a.ogg", text("OggS\0")).kind).toBe("audio");
    expect(checkFileType("a.mp3", bytes(0x49, 0x44, 0x33, 4)).ext).toBe("mp3");
    expect(checkFileType("a.mp3", bytes(0xff, 0xfb, 0x90)).ext).toBe("mp3");
    expect(checkFileType("a.wav", text("RIFF\0\0\0\0WAVEfmt ")).ext).toBe("wav");
    // Safari records MP4 audio; a wrong ".webm" name is corrected rather than refused.
    expect(checkFileType("Lecture.webm", m4a)).toMatchObject({ ext: "m4a", mime: "audio/mp4" });
    expect(() => checkFileType("song.mp3", text("%PDF-1.7"))).toThrow(UnsupportedFileError);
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
