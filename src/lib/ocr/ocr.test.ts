import { describe, expect, it } from "vitest";

import { joinPages, tidy } from "./ocr";

describe("OCR text clean-up", () => {
  it("joins words split across lines and drops extra blank lines", () => {
    expect(tidy("Virtual-\nisation lets one\r\nserver   \n\n\n\nrun many")).toBe("Virtualisation lets one\nserver\n\nrun many");
  });

  it("labels pages only when there are several", () => {
    expect(joinPages(["Only page"])).toBe("Only page");
    expect(joinPages(["First", "", "Third"])).toBe("— Page 1 —\nFirst\n\n— Page 3 —\nThird");
  });
});
