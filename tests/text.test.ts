import { describe, expect, it } from "vitest";

import { closesAt, trimEnd, words } from "../src/core/text.ts";
import { parseEntry, parseIdentity, splitLine } from "../src/index.ts";

// what code scanning flagged (polynomial ReDoS): each of these took seconds on such a line
const HOSTILE = 50_000;
const fast = (run: () => unknown) => {
  const start = performance.now();
  run();
  return performance.now() - start;
};

describe("text without backtracking", () => {
  it("trims a char off the end", () => {
    expect(trimEnd("a/b///", "/")).toBe("a/b");
    expect(trimEnd("///", "/")).toBe("");
    expect(trimEnd("a", "/")).toBe("a");
  });

  it("splits words, an unclosed opener being a bare word", () => {
    const pairs = { "<": closesAt(">") };
    expect(words(" a <b c> d", pairs)).toEqual([
      { open: null, text: "a" },
      { open: "<", text: "b c" },
      { open: null, text: "d" },
    ]);
    expect(words("<a b", pairs)).toEqual([
      { open: null, text: "<a" },
      { open: null, text: "b" },
    ]);
  });

  it("stays linear on lines made to make a regex backtrack", () => {
    expect(fast(() => words("<".repeat(HOSTILE), { "<": closesAt(">") }))).toBeLessThan(500);
    expect(fast(() => parseEntry(`x ${"<= ".repeat(HOSTILE)}`))).toBeLessThan(500);
    expect(fast(() => parseIdentity(`<${"<=".repeat(HOSTILE)}`))).toBeLessThan(500);
    expect(fast(() => splitLine(`"${'\\\\"!'.repeat(HOSTILE)}`))).toBeLessThan(500);
    expect(fast(() => trimEnd(`${"/".repeat(HOSTILE)}x`, "/"))).toBeLessThan(500);
  });
});

describe("the parsers keep their meaning", () => {
  it("reads an AUTHORS line", () => {
    expect(parseEntry('Cleo\t"Claude Code"\t<c@x>\t(https://x)\t[SIGN::a::b]')).toEqual({
      nickname: "Cleo",
      identity: "Claude Code",
      email: "c@x",
      url: "https://x",
      signs: ["SIGN::a::b"],
    });
  });

  it("reads a git identity as the regex did", () => {
    expect(parseIdentity("Sett <s@x>")).toEqual({ name: "Sett", email: "s@x" });
    expect(parseIdentity("a <b <c>")).toEqual({ name: "a", email: "b <c" });
    expect(parseIdentity("a <b> <c>")).toEqual({ name: "a <b>", email: "c" });
    expect(parseIdentity("<>")).toEqual({ name: "", email: "" });
    expect(parseIdentity("just a name")).toEqual({ name: "just a name", email: "" });
    expect(parseIdentity("  ")).toBeNull();
  });

  it("splits a REPL line with an unclosed quote as before", () => {
    expect(splitLine(`a "b c`)).toEqual(["a", '"b', "c"]);
    expect(splitLine(`'x y' "p \\"q\\""`)).toEqual(["x y", 'p "q"']);
  });
});
