import { Diagram, DiagramStep, GraphNode } from '../models/diagram.models';
import { edgeGeometry, groupBySection, laterIds, litIds, pastIds, stepDuration } from './diagram';

const step = (on: string[], show?: string[]): DiagramStep => ({ text: { en: 'x' }, on, show });
const steps = [step(['a']), step(['b:err', 't.r1'], ['b']), step(['c'], ['c'])];

describe('groupBySection', () => {
  const flow = (id: string, section: number): Diagram => ({
    id,
    section,
    kind: 'flow',
    title: { en: id },
    summary: { en: id },
    nodes: [],
    steps: [],
  });

  it('keeps the order within a section and leaves out sections without diagrams', () => {
    const map = groupBySection([flow('a', 0), flow('b', 2), flow('c', 0)]);
    expect(map.get(0)?.map((d) => d.id)).toEqual(['a', 'c']);
    expect(map.get(2)?.map((d) => d.id)).toEqual(['b']);
    expect(map.has(1)).toBeFalse();
  });
});

describe('diagram steps', () => {
  it('lights the ids of the active step, with a tone when one is given', () => {
    expect([...litIds(steps, 1)]).toEqual([
      ['b', 'err'],
      ['t.r1', null],
    ]);
    expect(litIds(steps, -1).size).toBe(0);
  });

  it('remembers what earlier steps explained', () => {
    expect([...pastIds(steps, 2)]).toEqual(['a', 'b', 't.r1']);
    expect(pastIds(steps, 0).size).toBe(0);
    expect(pastIds(steps, -1).size).toBe(0);
  });

  it('hides parts until their step, and hides nothing when no step is active', () => {
    expect([...laterIds(steps, 0)]).toEqual(['b', 'c']);
    expect([...laterIds(steps, 1)]).toEqual(['c']);
    expect(laterIds(steps, 2).size).toBe(0);
    expect(laterIds(steps, -1).size).toBe(0);
  });

  it('gives longer texts more time, within limits', () => {
    expect(stepDuration('short')).toBe(2800);
    expect(stepDuration('x'.repeat(100))).toBe(6300);
    expect(stepDuration('x'.repeat(1000))).toBe(9000);
  });
});

describe('edgeGeometry', () => {
  const a: GraphNode = { id: 'a', x: 50, y: 50, w: 40, h: 20 };
  const b: GraphNode = { id: 'b', x: 150, y: 50, w: 40, h: 20 };

  it('starts and ends at the borders of the nodes', () => {
    const g = edgeGeometry({ id: 'e', from: 'a', to: 'b' }, a, b);
    expect(g.path).toBe('M70 50 L128 50');
    expect(g.heads.length).toBe(1);
    expect(g.label).toEqual({ x: 99, y: 50 });
  });

  it('draws no head, or one at each end, when asked', () => {
    expect(edgeGeometry({ id: 'e', from: 'a', to: 'b', arrow: 'none' }, a, b).heads.length).toBe(0);
    expect(edgeGeometry({ id: 'e', from: 'a', to: 'b', arrow: 'both' }, a, b).heads.length).toBe(2);
  });

  it('curves away from the straight line by the bend', () => {
    const g = edgeGeometry({ id: 'e', from: 'a', to: 'b', bend: 20 }, a, b);
    expect(g.path).toContain('Q100 90');
    expect(g.label.y).toBeGreaterThan(60);
  });
});
