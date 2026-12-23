import { DomainMeta, SubtopicMeta, TopicMeta } from '../models/content.models';
import { Diagram } from '../models/diagram.models';
import { inLessonOrder, libraryRefs, matchesQuery } from './diagram-library';

const ref = (id: string, domain: string, extra: Partial<SubtopicMeta> = {}) => ({
  domain: { id: domain } as DomainMeta,
  topic: { id: 't' } as TopicMeta,
  subtopic: { id, diagramFile: `diagrams/${id}.json`, ...extra } as SubtopicMeta,
});

describe('diagram library', () => {
  const refs = [
    ref('a', 'd1'),
    ref('b', 'd1', { ai: true }),
    ref('c', 'd3', { ai: true }),
    ref('none', 'd3', { diagramFile: undefined }),
  ];
  const ids = (filter: string) => libraryRefs(refs, filter).map((r) => r.subtopic.id);

  it('filters lessons by AI flag or domain and leaves out lessons without diagrams', () => {
    expect(ids('all')).toEqual(['a', 'b', 'c']);
    expect(ids('ai')).toEqual(['b', 'c']);
    expect(ids('d1')).toEqual(['a', 'b']);
    expect(ids('unknown')).toEqual([]);
  });

  it('orders diagrams by lesson section and keeps the file order within one', () => {
    const d = (id: string, section: number) => ({ id, section }) as Diagram;
    const sorted = inLessonOrder([d('x', 2), d('y', 0), d('z', 2), d('w', 0)]);
    expect(sorted.map((x) => x.id)).toEqual(['y', 'w', 'x', 'z']);
  });

  it('needs every word of the query, in any language', () => {
    expect(matchesQuery('rrf hand', 'RRF by hand', 'RRF hath se')).toBeTrue();
    expect(matchesQuery('hath', 'RRF by hand', 'RRF hath se')).toBeTrue();
    expect(matchesQuery('rrf index', 'RRF by hand', undefined)).toBeFalse();
    expect(matchesQuery('  ', 'anything')).toBeTrue();
  });
});
