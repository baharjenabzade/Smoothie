import { expect, test } from "vitest";
import { findPassage, passageOf } from "./passage";

function page(html: string) { document.body.innerHTML = `<main>${html}</main>`; return document.querySelector("main")!; }
function select(from: Node, a: number, to: Node, b: number) { const r = document.createRange(); r.setStart(from, a); r.setEnd(to, b); return r; }

test("the second copy of the same words is found again, also after a redraw", () => {
  const html = "<p>He was <b>late</b> again.</p><p>He was <b>late</b> again.</p>";
  let main = page(html);
  const p = main.querySelectorAll("p")[1];
  const got = passageOf(main, select(p.firstChild!, 3, p.querySelector("b")!.firstChild!, 4))!;
  expect(got).toEqual({ quote: "was late", nth: 1 });
  main = page(html);
  const r = findPassage(main, got)!;
  expect(r.toString()).toBe("was late");
  expect(main.querySelectorAll("p")[1].contains(r.startContainer)).toBe(true);
});

test("a selection over two paragraphs keeps a space between them", () => {
  const main = page("<p>First end.</p><p>Second start.</p>");
  const [a, b] = main.querySelectorAll("p");
  const got = passageOf(main, select(a.firstChild!, 5, b.firstChild!, 6))!;
  expect(got.quote).toBe("end. Second");
  const r = findPassage(main, got)!;
  expect([r.startOffset, r.endOffset, r.endContainer]).toEqual([6, 6, b.firstChild]);
  // a triple click ends at the start of the next paragraph
  expect(passageOf(main, select(a.firstChild!, 0, b, 0))!.quote).toBe("First end.");
});

test("notes are not page text, and changed text is not found", () => {
  const main = page("<aside data-notes>halting</aside><p>A halting talk.</p>");
  expect(findPassage(main, { quote: "halting", nth: 0 })!.startContainer).toBe(main.querySelector("p")!.firstChild);
  expect(passageOf(main, select(main.querySelector("aside")!.firstChild!, 0, main.querySelector("aside")!.firstChild!, 7))).toBeNull();
  expect(findPassage(main, { quote: "fluent", nth: 0 })).toBeNull();
  expect(findPassage(main, { quote: "", nth: 0 })).toBeNull();
});
