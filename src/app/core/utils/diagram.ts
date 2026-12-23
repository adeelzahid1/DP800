import { Diagram, DiagramStep, DiagramTone, GraphEdge, GraphNode } from '../models/diagram.models';

/** Width of the graph canvas in drawing units (about the width of a phone). */
export const DIAGRAM_WIDTH = 320;

/** The diagrams of a lesson by the index of the section they belong to. */
export function groupBySection(diagrams: readonly Diagram[]): Map<number, Diagram[]> {
  const map = new Map<number, Diagram[]>();
  for (const d of diagrams) map.set(d.section, [...(map.get(d.section) ?? []), d]);
  return map;
}

/** Ids lit in a step, with the tone each one takes for that step (null: its own). */
export function litIds(steps: readonly DiagramStep[], step: number): Map<string, DiagramTone | null> {
  const lit = new Map<string, DiagramTone | null>();
  for (const ref of steps[step]?.on ?? []) {
    const [id, tone] = ref.split(':');
    lit.set(id, (tone as DiagramTone | undefined) ?? null);
  }
  return lit;
}

/** Ids lit in any earlier step: already explained, so shown less faded. */
export function pastIds(steps: readonly DiagramStep[], step: number): Set<string> {
  return new Set(steps.slice(0, Math.max(0, step)).flatMap((s) => s.on.map((ref) => ref.split(':')[0])));
}

/** Ids that only appear in a later step. Nothing is hidden while no step is active. */
export function laterIds(steps: readonly DiagramStep[], step: number): Set<string> {
  if (step < 0) return new Set();
  return new Set(steps.slice(step + 1).flatMap((s) => s.show ?? []));
}

/** How long a step stays on screen while playing: time to read it, within limits. */
export function stepDuration(text: string): number {
  return Math.min(9000, Math.max(2800, 1500 + text.length * 48));
}

interface Point {
  x: number;
  y: number;
}

export interface EdgeGeometry {
  path: string;
  /** Triangles for the arrow heads, as SVG point lists. */
  heads: string[];
  label: Point;
}

const DEFAULT_SIZE: Record<NonNullable<GraphNode['shape']>, [number, number]> = {
  box: [84, 32],
  db: [84, 40],
  circle: [36, 36],
  dot: [9, 9],
  text: [80, 18],
  zone: [120, 80],
};

export function nodeSize(n: GraphNode): [number, number] {
  const [w, h] = DEFAULT_SIZE[n.shape ?? 'box'];
  return [n.w ?? w, n.h ?? h];
}

/** The point where a line from the node's centre towards `to` leaves the node. */
function borderPoint(n: GraphNode, to: Point, gap: number): Point {
  const dx = to.x - n.x;
  const dy = to.y - n.y;
  const len = Math.hypot(dx, dy) || 1;
  const [w, h] = nodeSize(n);
  const round = n.shape === 'circle' || n.shape === 'dot';
  const inside = round
    ? w / 2
    : Math.min(dx ? (w / 2) * (len / Math.abs(dx)) : Infinity, dy ? (h / 2) * (len / Math.abs(dy)) : Infinity);
  const t = (inside + gap) / len;
  return { x: n.x + dx * t, y: n.y + dy * t };
}

function arrowHead(tip: Point, from: Point): string {
  const angle = Math.atan2(tip.y - from.y, tip.x - from.x);
  const at = (turn: number) => ({
    x: tip.x - 7 * Math.cos(angle + turn),
    y: tip.y - 7 * Math.sin(angle + turn),
  });
  return [tip, at(0.45), at(-0.45)].map((p) => `${round1(p.x)},${round1(p.y)}`).join(' ');
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Line, arrow heads and label position for an edge between two nodes. */
export function edgeGeometry(edge: GraphEdge, from: GraphNode, to: GraphNode): EdgeGeometry {
  const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const bend = edge.bend ?? 0;
  // The curve passes at `bend` units from the straight line, so its control point is twice as far.
  const ctrl: Point = {
    x: (from.x + to.x) / 2 - ((to.y - from.y) / len) * bend * 2,
    y: (from.y + to.y) / 2 + ((to.x - from.x) / len) * bend * 2,
  };
  const a = borderPoint(from, bend ? ctrl : to, edge.arrow === 'both' ? 2 : 0);
  const b = borderPoint(to, bend ? ctrl : from, edge.arrow === 'none' ? 0 : 2);
  const heads: string[] = [];
  if (edge.arrow !== 'none') heads.push(arrowHead(b, bend ? ctrl : a));
  if (edge.arrow === 'both') heads.push(arrowHead(a, bend ? ctrl : b));
  const middle = bend
    ? { x: (a.x + 2 * ctrl.x + b.x) / 4, y: (a.y + 2 * ctrl.y + b.y) / 4 }
    : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const via = bend ? `Q${round1(ctrl.x)} ${round1(ctrl.y)} ` : 'L';
  return {
    path: `M${round1(a.x)} ${round1(a.y)} ${via}${round1(b.x)} ${round1(b.y)}`,
    heads,
    label: { x: middle.x + (edge.dx ?? 0), y: middle.y + (edge.dy ?? 0) },
  };
}
