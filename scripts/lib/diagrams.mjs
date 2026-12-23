/**
 * Checks one lesson diagram (see src/app/core/models/diagram.models.ts): the
 * parts it is drawn from exist, stay on the canvas, and every step names real ids.
 */
const KINDS = new Set(['flow', 'lanes', 'table', 'decide', 'nest', 'graph']);
const TONES = new Set(['plain', 'primary', 'accent', 'ok', 'warn', 'err']);
/** Allowed values of the style properties, wherever they appear in a diagram. */
const STYLES = {
  tone: TONES,
  dir: new Set(['row', 'col']),
  side: new Set(['t', 'b', 'l', 'r']),
  shape: new Set(['box', 'circle', 'db', 'dot', 'text', 'zone']),
};
/** Same as DIAGRAM_WIDTH in the app. */
const WIDTH = 320;

const isText = (t) =>
  (typeof t === 'string' && t.trim() !== '') ||
  (t && typeof t === 'object' && typeof t.en === 'string' && t.en.trim() !== '');

/** Every id a step may light up. */
function partIds(d) {
  switch (d.kind) {
    case 'flow':
      return [...d.nodes.map((n) => n.id), ...(d.loop ? ['loop'] : [])];
    case 'lanes':
      return [...d.actors, ...d.events].map((x) => x.id);
    case 'table':
      return d.tables.flatMap((t) => [
        t.id,
        ...t.columns.map((_, c) => `${t.id}.c${c + 1}`),
        ...t.rows.flatMap((row, r) => [`${t.id}.r${r + 1}`, ...row.map((_, c) => `${t.id}.r${r + 1}.c${c + 1}`)]),
      ]);
    case 'decide':
      return [...d.rows.map((r) => r.id), 'else'];
    case 'nest': {
      const walk = (boxes) => boxes.flatMap((x) => [x.id, ...walk(x.children ?? [])]);
      return walk(d.boxes);
    }
    case 'graph':
      return [...d.nodes, ...(d.edges ?? []), ...(d.shapes ?? [])].map((x) => x.id);
    default:
      return [];
  }
}

/** A misspelled style value doesn't fail in the app, it only looks wrong. */
function checkStyles(part, bad) {
  if (!part || typeof part !== 'object') return;
  for (const [key, allowed] of Object.entries(STYLES))
    if (!Array.isArray(part) && part[key] !== undefined && !allowed.has(part[key])) bad(`unknown ${key} "${part[key]}"`);
  for (const child of Object.values(part)) checkStyles(child, bad);
}

/** Only the summary and the steps render Markdown: a code span in a box shows its backticks. */
function checkPlainText(part, bad) {
  if (typeof part === 'string') {
    if (part.includes('`')) bad(`backticks in text that is shown as it is: "${part}"`);
  } else if (part && typeof part === 'object') for (const child of Object.values(part)) checkPlainText(child, bad);
}

function checkParts(d, bad) {
  switch (d.kind) {
    case 'lanes': {
      const actors = new Set(d.actors.map((a) => a.id));
      if (d.actors.length < 2 || d.actors.length > 5) bad('needs 2 to 5 actors');
      for (const e of d.events)
        for (const a of e.at ? [e.at] : [e.from, e.to]) if (!actors.has(a)) bad(`event "${e.id}": unknown actor "${a}"`);
      break;
    }
    case 'table':
      for (const t of d.tables)
        t.rows.forEach((row, i) => {
          if (row.length !== t.columns.length) bad(`table "${t.id}" row ${i + 1}: ${row.length} cells for ${t.columns.length} columns`);
        });
      break;
    case 'graph': {
      const nodes = new Set(d.nodes.map((n) => n.id));
      if (!(d.height > 0)) bad('needs a height');
      for (const n of d.nodes) {
        const [w, h] = [n.w ?? 0, n.h ?? 0];
        if (n.x - w / 2 < 0 || n.x + w / 2 > WIDTH || n.y - h / 2 < 0 || n.y + h / 2 > d.height) bad(`node "${n.id}" is off the canvas`);
      }
      for (const e of d.edges ?? [])
        for (const n of [e.from, e.to]) if (!nodes.has(n)) bad(`edge "${e.id}": unknown node "${n}"`);
      break;
    }
  }
}

export function checkDiagram(d, where, err) {
  const bad = (m) => err(`${where} diagram "${d.id}": ${m}`);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(d.id ?? '')) bad('missing or invalid id');
  if (!KINDS.has(d.kind)) return bad(`unknown kind "${d.kind}"`);
  if (!isText(d.title) || !isText(d.summary)) bad('needs a title and a summary');
  checkStyles(d, bad);
  checkPlainText({ ...d, summary: null, steps: null }, bad);

  const ids = partIds(d);
  const known = new Set(ids);
  if (known.size !== ids.length) bad(`repeats an id (${ids.filter((x, i) => ids.indexOf(x) !== i).join(', ')})`);
  checkParts(d, bad);

  if (!Array.isArray(d.steps) || d.steps.length < 2) return bad('needs at least 2 steps');
  d.steps.forEach((s, i) => {
    if (!isText(s.text)) bad(`step ${i + 1} has no text`);
    if (!s.on?.length) bad(`step ${i + 1} lights nothing`);
    for (const ref of s.on ?? []) {
      const [id, tone] = ref.split(':');
      if (!known.has(id)) bad(`step ${i + 1}: unknown id "${id}"`);
      if (tone !== undefined && !TONES.has(tone)) bad(`step ${i + 1}: unknown tone "${tone}"`);
    }
    for (const id of s.show ?? []) if (!known.has(id)) bad(`step ${i + 1}: unknown id "${id}" in show`);
  });
}
