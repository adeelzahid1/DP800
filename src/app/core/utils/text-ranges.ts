/** Elements that end a run of text: a match never spans two of them. */
const BLOCKS = 'li,p,h1,h2,h3,h4,pre,a,button,.cs-block';

interface Pos {
  node: Text;
  offset: number;
}

/** Map a character offset in the joined text of `nodes` back to a node + offset. */
function locate(nodes: Text[], pos: number, isEnd: boolean): Pos {
  for (const node of nodes) {
    const len = node.data.length;
    if (pos < len || (isEnd && pos === len)) return { node, offset: pos };
    pos -= len;
  }
  const last = nodes[nodes.length - 1];
  return { node: last, offset: last.data.length };
}

/**
 * Every case-insensitive occurrence of `query` in the text under `root`, as
 * DOM Ranges in document order. A match may cross inline markup (`<code>`,
 * `<strong>`, …) inside one line but never runs from one block into the next.
 * The DOM is not modified, so the ranges can be painted with the CSS Custom
 * Highlight API without touching framework-managed nodes.
 */
export function findTextRanges(root: Element, query: string): Range[] {
  const q = query.toLowerCase();
  if (!q) return [];
  const ranges: Range[] = [];
  let group: Text[] = [];
  let block: Element | null = null;

  const flush = () => {
    if (group.length === 0) return;
    const text = group.map((n) => n.data).join('').toLowerCase();
    let from = 0;
    for (let at = text.indexOf(q, from); at !== -1; at = text.indexOf(q, from)) {
      const start = locate(group, at, false);
      const end = locate(group, at + q.length, true);
      const range = document.createRange();
      range.setStart(start.node, start.offset);
      range.setEnd(end.node, end.offset);
      ranges.push(range);
      from = at + q.length;
    }
    group = [];
  };

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n as Text;
    const parent = text.parentElement;
    const b = parent?.closest(BLOCKS) ?? parent;
    if (b !== block) {
      flush();
      block = b;
    }
    group.push(text);
  }
  flush();
  return ranges;
}
