// Text taken apart without regular expressions that backtrack: every function here is linear
// in its input, so a hostile line (a thousand "<" never closed, a path of a thousand "/")
// costs no more than a plain one (code scanning: polynomial ReDoS).

// "a/b///" → "a/b" (for char "/")
export function trimEnd(text: string, char: string): string {
  let end = text.length;
  while (end > 0 && text[end - 1] === char) {
    end--;
  }
  return text.slice(0, end);
}

const isSpace = (char: string | undefined) => char !== undefined && /\s/.test(char);

// where the word opened at `from - 1` closes: the index of its closer, -1 if it never does
export type Closer = (line: string, from: number) => number;

export const closesAt =
  (char: string): Closer =>
  (line, from) =>
    line.indexOf(char, from);

// the closer not escaped by a backslash ("say \"hi\"")
export const closesAtUnescaped =
  (char: string): Closer =>
  (line, from) => {
    for (let i = from; i < line.length; i++) {
      if (line[i] === "\\") {
        i++;
      } else if (line[i] === char) {
        return i;
      }
    }
    return -1;
  };

export type Word = { open: string | null; text: string };

// the words of a line, split by spaces; a word opened by one of `pairs` runs to its closer,
// spaces included (open: the opening char, text: what is between). One never closed is a
// bare word like any other, up to the next space. A closer not found from one point is not
// found from any later one either, so it is never searched for again: linear.
export function words(line: string, pairs: Record<string, Closer>): Word[] {
  const found: Word[] = [];
  const unclosed = new Set<string>();
  let i = 0;
  while (i < line.length) {
    const char = line[i] ?? "";
    if (isSpace(char)) {
      i++;
      continue;
    }
    const closer = pairs[char];
    if (closer && !unclosed.has(char)) {
      const end = closer(line, i + 1);
      if (end !== -1) {
        found.push({ open: char, text: line.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
      unclosed.add(char);
    }
    let end = i;
    while (end < line.length && !isSpace(line[end])) {
      end++;
    }
    found.push({ open: null, text: line.slice(i, end) });
    i = end;
  }
  return found;
}
