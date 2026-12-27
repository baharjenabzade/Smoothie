import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NARRATION } from "./narration";
import { sentences } from "./speech";

describe("sentences", () => {
  it("goes on after a comma", () => {
    expect(sentences("Say: 'As for me...', 'What was hard...' Then stop.")).toEqual(["Say: 'As for me...', 'What was hard...'", "Then stop."]);
  });
  it("keeps closing quotes and initials with their sentence", () => {
    expect(sentences("It said: 'Ships, 1971. Keeper: E. Morgan.' Then he and I. \"Go!\" she said. Is it 'old?'. Vitamin C."))
      .toEqual(["It said: 'Ships, 1971.", "Keeper: E. Morgan.'", "Then he and I.", "\"Go!\"", "she said.", "Is it 'old?'.", "Vitamin C."]);
  });
});

describe("recorded narration", () => {
  it("has one cue per sentence of its story, in order", () => {
    const library = readFileSync("../backend/app/seed/library.py", "utf8");
    for (const [slug, { cues }] of Object.entries(NARRATION)) {
      const story = library.split(`"slug": "${slug}"`)[1].split('"expressions"')[0];
      const paragraphs = [...story.matchAll(/(?:^ {12,16}|"text": )("(?:[^"\\]|\\.)*")}?,?\r?$/gm)].map((m) => JSON.parse(m[1]) as string);
      expect(cues.length).toBe(paragraphs.flatMap(sentences).length);
      cues.reduce((prev, [start, end]) => { expect(start).toBeGreaterThan(prev); expect(end).toBeGreaterThan(start); return start; }, 0);
    }
  });
});
