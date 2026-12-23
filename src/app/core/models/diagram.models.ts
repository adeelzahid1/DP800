import type { LocalizedText } from './content.models';

/**
 * Step-by-step lesson diagrams. They are plain data in content/diagrams, one file
 * per lesson; the components in shared/diagram draw them and light up one step at a time.
 */

/** A plain string is for technical terms that are the same in every language. */
export type DiagramText = string | LocalizedText;

export type DiagramTone = 'plain' | 'primary' | 'accent' | 'ok' | 'warn' | 'err';

export interface DiagramStep {
  text: LocalizedText;
  /** Ids to light up. `"id:tone"` also recolours the part for this step. */
  on: string[];
  /** Ids that stay invisible until this step while the diagram is playing. */
  show?: string[];
}

interface DiagramBase {
  /** Unique within the lesson. Questions refer to it as "subtopic/id". */
  id: string;
  /** Index of the lesson section it belongs to. */
  section: number;
  title: LocalizedText;
  /** The takeaway, shown while no step is active. */
  summary: LocalizedText;
  steps: DiagramStep[];
}

/** A chain of steps joined by arrows. Ids: node ids, "loop". */
export interface FlowDiagram extends DiagramBase {
  kind: 'flow';
  nodes: FlowNode[];
  /** Text of the arrow that leads from the last node back to the first. */
  loop?: DiagramText;
}

export interface FlowNode {
  id: string;
  label: DiagramText;
  note?: DiagramText;
  tone?: DiagramTone;
  /** Text on the arrow that leads to this node. */
  via?: DiagramText;
}

/** Messages between actors, or two sessions over time (top to bottom). Ids: actor and event ids. */
export interface LanesDiagram extends DiagramBase {
  kind: 'lanes';
  actors: { id: string; label: DiagramText; tone?: DiagramTone }[];
  events: LaneEvent[];
}

/** Either something that happens `at` one actor, or a message `from` one `to` another. */
export interface LaneEvent {
  id: string;
  label: DiagramText;
  at?: string;
  from?: string;
  to?: string;
  /** Dashed line: an answer coming back. */
  reply?: boolean;
  tone?: DiagramTone;
}

/**
 * One or more small tables. Ids: "t" (table), "t.r2" (row), "t.c1" (column) and
 * "t.r2.c1" (cell), where t is the table id and rows and columns count from 1.
 */
export interface TableDiagram extends DiagramBase {
  kind: 'table';
  tables: DiagramTable[];
  /** Text of the arrow between the tables. Without it they are just next to each other. */
  arrow?: DiagramText;
  /** Tables under each other even when there is room for them side by side. */
  stacked?: boolean;
  tones?: Record<string, DiagramTone>;
}

export interface DiagramTable {
  id: string;
  title?: DiagramText;
  columns: DiagramText[];
  rows: DiagramText[][];
}

/** Questions asked in order; the first "yes" gives the answer. Ids: row ids, "else". */
export interface DecideDiagram extends DiagramBase {
  kind: 'decide';
  rows: { id: string; ask: DiagramText; yes: DiagramText; tone?: DiagramTone }[];
  otherwise: DiagramText;
}

/** Boxes inside boxes. Ids: box ids. */
export interface NestDiagram extends DiagramBase {
  kind: 'nest';
  boxes: NestBox[];
  dir?: 'row' | 'col';
}

export interface NestBox {
  id: string;
  label: DiagramText;
  note?: DiagramText;
  tone?: DiagramTone;
  /** How the children are placed. Default: next to each other. */
  dir?: 'row' | 'col';
  children?: NestBox[];
}

/** Free placement on a canvas DIAGRAM_WIDTH units wide. Ids: node, edge and shape ids. */
export interface GraphDiagram extends DiagramBase {
  kind: 'graph';
  height: number;
  nodes: GraphNode[];
  edges?: GraphEdge[];
  shapes?: GraphShape[];
}

export interface GraphNode {
  id: string;
  /** Centre of the node. */
  x: number;
  y: number;
  w?: number;
  h?: number;
  label?: DiagramText;
  note?: DiagramText;
  /** zone: a background area with its label on top. dot: a point with its label beside it. */
  shape?: 'box' | 'circle' | 'db' | 'dot' | 'text' | 'zone';
  /** Where the label of a dot goes. Default: below. */
  side?: 't' | 'b' | 'l' | 'r';
  tone?: DiagramTone;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  label?: DiagramText;
  tone?: DiagramTone;
  dashed?: boolean;
  /** none: a plain line. both: an arrow at each end. */
  arrow?: 'none' | 'both';
  /** Curves the line sideways by this many units. */
  bend?: number;
  /** Moves the label from the middle of the line. */
  dx?: number;
  dy?: number;
}

export interface GraphShape {
  id: string;
  d: string;
  tone?: DiagramTone;
  fill?: boolean;
  dashed?: boolean;
}

/** Contents of content/diagrams/<subtopic>.json. */
export interface DiagramFile {
  subtopic: string;
  diagrams: Diagram[];
}

export type Diagram =
  | FlowDiagram
  | LanesDiagram
  | TableDiagram
  | DecideDiagram
  | NestDiagram
  | GraphDiagram;
