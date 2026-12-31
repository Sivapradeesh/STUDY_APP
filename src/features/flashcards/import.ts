/**
 * Reads pasted cards, one per line: "front<TAB>back" (as copied from a
 * spreadsheet or exported from other flashcard apps), "front :: back" or
 * "front | back". The line is split at the first separator only, so the back
 * may contain more. Lines without a separator are counted, not guessed.
 */
export function parseCardText(text: string): { cards: { front: string; back: string }[]; skipped: number } {
  const cards: { front: string; back: string }[] = [];
  let skipped = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const sep = raw.includes("\t") ? "\t" : line.includes("::") ? "::" : line.includes("|") ? "|" : null;
    const at = sep ? raw.indexOf(sep) : -1;
    const front = at >= 0 ? raw.slice(0, at).trim() : "";
    const back = at >= 0 && sep ? raw.slice(at + sep.length).trim() : "";
    if (!front || !back) {
      skipped += 1;
      continue;
    }
    cards.push({ front, back });
  }
  return { cards, skipped };
}
