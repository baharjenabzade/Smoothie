/*
 * Pointing at a passage of the page. A passage is kept as its own words plus which occurrence of them it is, so it is
 * found again after the page is drawn anew, and is simply "not here" if the text has changed.
 */
export interface Passage { quote: string; nth: number }
export const MAX_QUOTE = 300;

const BLOCK = "p, li, dt, dd, td, th, h1, h2, h3, h4, blockquote, button, summary, label, div, section, article, header";
const SKIP = "[data-notes], dialog, svg, select, textarea, script, style"; // the notes themselves are not page text

/** The text under `root`, with a space between blocks, and where each text node starts in it. */
function read(root: Element) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (n) =>
    n instanceof Element ? (n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP) : NodeFilter.FILTER_ACCEPT);
  const nodes: { node: Text; at: number }[] = [];
  let text = "";
  let block: Element | null | undefined;
  while (walk.nextNode()) {
    const node = walk.currentNode as Text;
    const b = node.parentElement?.closest(BLOCK);
    if (nodes.length && b !== block) text += " ";
    block = b;
    nodes.push({ node, at: text.length });
    text += node.data;
  }
  return { nodes, text };
}

/** What a selection inside `root` points to, or null when it holds no page text. */
export function passageOf(root: Element, range: Range): Passage | null {
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const { nodes, text } = read(root);
  const hit = nodes.filter(({ node }) => range.intersectsNode(node));
  if (!hit.length) return null;
  const first = hit[0], last = hit[hit.length - 1];
  let start = first.at + (first.node === range.startContainer ? range.startOffset : 0);
  const end = last.at + (last.node === range.endContainer ? range.endOffset : last.node.data.length);
  const raw = text.slice(start, end);
  start += raw.length - raw.trimStart().length;
  const quote = raw.trim().slice(0, MAX_QUOTE).trimEnd();
  if (quote.length < 2) return null;
  let nth = 0;
  for (let i = text.indexOf(quote); i !== -1 && i < start; i = text.indexOf(quote, i + 1)) nth++;
  return { quote, nth };
}

/** Where a passage is under `root` now. If fewer copies of it are left, the last one. */
export function findPassage(root: Element, { quote, nth }: Passage): Range | null {
  if (!quote) return null;
  const { nodes, text } = read(root);
  let at = text.indexOf(quote);
  for (let n = 0; at !== -1 && n < nth; n++) {
    const next = text.indexOf(quote, at + 1);
    if (next === -1) break;
    at = next;
  }
  if (at === -1) return null;
  const end = at + quote.length;
  const a = nodes.findLast((n) => n.at <= at)!;
  const b = nodes.findLast((n) => n.at < end)!;
  const range = document.createRange();
  range.setStart(a.node, at - a.at);
  range.setEnd(b.node, end - b.at);
  return range;
}
