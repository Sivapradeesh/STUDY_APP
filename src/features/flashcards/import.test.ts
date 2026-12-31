import { describe, expect, it } from "vitest";

import { parseCardText } from "./import";

describe("pasting cards", () => {
  it("reads tab, double-colon and bar separators", () => {
    const { cards, skipped } = parseCardText("IaaS\tInfrastructure as a service\nPaaS :: Platform as a service\nSaaS | Software | as a service\n\nno separator here");
    expect(cards).toEqual([
      { front: "IaaS", back: "Infrastructure as a service" },
      { front: "PaaS", back: "Platform as a service" },
      { front: "SaaS", back: "Software | as a service" },
    ]);
    expect(skipped).toBe(1);
  });

  it("skips lines with an empty side", () => {
    expect(parseCardText("front |\n| back")).toEqual({ cards: [], skipped: 2 });
  });
});
