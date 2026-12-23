import { DomainMeta, SubtopicMeta, TopicMeta } from '../models/content.models';
import { Diagram } from '../models/diagram.models';

/** What the diagram library shows: everything, the AI topics, or one domain (by id). */
export type LibraryFilter = 'all' | 'ai' | (string & {});

interface Ref {
  domain: DomainMeta;
  topic: TopicMeta;
  subtopic: SubtopicMeta;
}

/** The lessons with diagrams that pass the filter, in study order. */
export function libraryRefs<T extends Ref>(refs: readonly T[], filter: LibraryFilter): T[] {
  return refs.filter(
    (r) =>
      !!r.subtopic.diagramFile &&
      (filter === 'all' || (filter === 'ai' ? r.subtopic.ai === true : r.domain.id === filter)),
  );
}

/** Diagrams in lesson order: by section, and as listed in the file within one. */
export function inLessonOrder(diagrams: readonly Diagram[]): Diagram[] {
  return diagrams.slice().sort((a, b) => a.section - b.section);
}

/** True when every word of the query occurs in one of the texts (any language, any case). */
export function matchesQuery(query: string, ...texts: (string | undefined)[]): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const haystack = texts.join('\n').toLowerCase();
  return words.every((w) => haystack.includes(w));
}
