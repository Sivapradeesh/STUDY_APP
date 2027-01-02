import { describe, expect, it } from "vitest";

import { backupContents, BackupError, chunkRows, orderFolders, parseBackup } from "./backup";

const owner = "6f1c2c3e-1111-4a2b-9c3d-123456789abc";

function file(tables: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ app: "Pulsera", format: 1, exported_at: "2026-12-31T10:00:00.000Z", tables, ...extra });
}

describe("parseBackup", () => {
  it("reads the tables it can restore and the account the backup came from", () => {
    const backup = parseBackup(
      file({
        profiles: [{ id: owner, full_name: "x" }],
        subjects: [{ id: "a", user_id: owner, name: "Maths" }, { name: "no id" }, 42],
        documents: [{ id: "d1" }, { id: "d2" }],
        notifications: [{ id: "n" }],
      }),
    );
    expect(backup.sourceUser).toBe(owner);
    expect(backup.tables.subjects).toHaveLength(1);
    expect(backup.fileCount).toBe(2);
    expect(Object.keys(backup.tables)).toEqual(["subjects"]);
    expect(backupContents(backup)).toEqual([{ table: "subjects", label: "Subjects", count: 1 }]);
  });

  it("falls back to the owner of the rows, and ignores an owner that isn't an id", () => {
    expect(parseBackup(file({ notes: [{ id: "n", user_id: owner }] })).sourceUser).toBe(owner);
    expect(parseBackup(file({ profiles: [{ id: "x' or 1=1" }] })).sourceUser).toBeNull();
  });

  it("refuses files that aren't Pulsera backups", () => {
    expect(() => parseBackup("not json")).toThrow(BackupError);
    expect(() => parseBackup(JSON.stringify({ app: "Other", format: 1, tables: {} }))).toThrow(BackupError);
    expect(() => parseBackup(file({}, { format: 2 }))).toThrow(/newer version/);
    expect(() => parseBackup(file({ notes: "nope" }))).toThrow(/damaged/);
  });
});

describe("orderFolders", () => {
  it("puts every parent before its subfolders, and loops last", () => {
    const rows = [
      { id: "c", parent_id: "b" },
      { id: "b", parent_id: "a" },
      { id: "x", parent_id: "y" },
      { id: "y", parent_id: "x" },
      { id: "a", parent_id: null },
      { id: "orphan", parent_id: "missing" },
    ];
    const order = orderFolders(rows).map((r) => r.id);
    expect(order.indexOf("a")).toBeLessThan(order.indexOf("b"));
    expect(order.indexOf("b")).toBeLessThan(order.indexOf("c"));
    expect(order.slice(-2).sort()).toEqual(["x", "y"]);
    expect(order).toHaveLength(rows.length);
  });
});

describe("chunkRows", () => {
  it("splits by count and by size, never leaving a chunk empty", () => {
    const rows = Array.from({ length: 450 }, (_, i) => ({ id: String(i) }));
    expect(chunkRows(rows).map((c) => c.length)).toEqual([200, 200, 50]);
    const big = [{ text: "x".repeat(600) }, { text: "y".repeat(600) }, { text: "z" }];
    expect(chunkRows(big, 200, 1000).map((c) => c.length)).toEqual([1, 2]);
    expect(chunkRows([], 10)).toEqual([]);
  });
});
