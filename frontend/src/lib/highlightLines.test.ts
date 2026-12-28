import { expect, it } from "vitest";
import { highlightLines } from "./highlightLines";

const mark = (text: string, s: string) => ({ start: text.indexOf(s), end: text.indexOf(s) + s.length, kind: "idiom" as const });
const show = (text: string, ...m: string[]) => highlightLines(text, m.map((s) => mark(text, s)))
  .map((l) => [l.text, ...l.highlights.map((h) => l.text.slice(h.start, h.end))]);

it("gives each highlight its own sentence", () => {
  const text = "I live here. It costs 3.5 pounds a day.\n\nIn short, I love it!";
  expect(show(text, "a day", "In short")).toEqual([["It costs 3.5 pounds a day.", "a day"], ["In short, I love it!", "In short"]]);
  expect(show(text, "live", "here")).toEqual([["I live here.", "live", "here"]]);
  expect(show(text, "here. It costs")).toEqual([["I live here. It costs 3.5 pounds a day.", "here. It costs"]]);
  expect(show("no full stop", "full")).toEqual([["no full stop", "full"]]);
});
