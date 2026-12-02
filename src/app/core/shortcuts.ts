/**
 * Every keyboard shortcut in the portal, grouped by where it works. This is
 * the single source for the shortcuts popup; the handlers live with their
 * pages (and the global ones in the app shell).
 */

export type ShortcutSectionId = 'global' | 'study' | 'practice' | 'flashcards' | 'cheatsheet' | 'mock';

export interface ShortcutRow {
  /** Alternatives (shown with " / "); each is a key combination (shown with "+"). */
  keys: string[][];
  /** i18n key of the description. */
  label: string;
  /** Replaces {page} in the label with this i18n key's text. */
  page?: string;
}

export interface ShortcutSection {
  id: ShortcutSectionId;
  /** i18n key of the section title. */
  title: string;
  rows: ShortcutRow[];
}

/** Header order: Alt+1 … Alt+8 go to these pages. */
export const NAV_SHORTCUTS: readonly { path: string; label: string }[] = [
  { path: '/', label: 'nav.dashboard' },
  { path: '/study', label: 'nav.study' },
  { path: '/review', label: 'nav.review' },
  { path: '/notebook', label: 'nav.notebook' },
  { path: '/flashcards', label: 'nav.flashcards' },
  { path: '/cheatsheet', label: 'nav.cheatsheet' },
  { path: '/mock', label: 'nav.mock' },
  { path: '/search', label: 'nav.search' },
];

export const SHORTCUT_SECTIONS: readonly ShortcutSection[] = [
  {
    id: 'global',
    title: 'sc.global',
    rows: [
      ...NAV_SHORTCUTS.map((n, i) => ({ keys: [['Alt', String(i + 1)]], label: 'sc.goTo', page: n.label })),
      { keys: [['Alt', '9']], label: 'theme.toggle' },
      { keys: [['Alt', '0']], label: 'sc.language' },
      { keys: [['/']], label: 'sc.search' },
      { keys: [['?']], label: 'help.openHelp' },
      { keys: [['Esc']], label: 'help.close' },
    ],
  },
  {
    id: 'study',
    title: 'nav.study',
    rows: [
      { keys: [['←'], ['→']], label: 'help.navQuestion' },
      { keys: [['1–9'], ['A–F']], label: 'help.selectOption' },
      { keys: [['Enter']], label: 'help.submit' },
      { keys: [['H']], label: 'help.toggleAnswer' },
      { keys: [['X']], label: 'help.toggleExample' },
      { keys: [['M']], label: 'help.bookmark' },
      { keys: [['S'], ['G']], label: 'help.confidence' },
      { keys: [['T']], label: 'help.note' },
      { keys: [['P'], ['N']], label: 'help.navSubtopic' },
      { keys: [['Esc']], label: 'sc.closeTopics' },
    ],
  },
  {
    id: 'practice',
    title: 'sc.practice',
    rows: [
      { keys: [['1–9'], ['A–F']], label: 'help.selectOption' },
      { keys: [['Enter']], label: 'sc.practiceEnter' },
      { keys: [['→']], label: 'sc.nextQuestion' },
      { keys: [['H']], label: 'help.toggleAnswer' },
      { keys: [['X']], label: 'help.toggleExample' },
      { keys: [['S'], ['G']], label: 'help.confidence' },
      { keys: [['T']], label: 'help.note' },
    ],
  },
  {
    id: 'flashcards',
    title: 'nav.flashcards',
    rows: [
      { keys: [['Space'], ['Enter']], label: 'cards.key.flip' },
      { keys: [['→'], ['1']], label: 'cards.knew' },
      { keys: [['←'], ['2']], label: 'cards.didntKnow' },
      { keys: [['D']], label: 'cards.key.detail' },
      { keys: [['S']], label: 'cards.key.skip' },
      { keys: [['A']], label: 'cards.key.mode' },
      { keys: [['Esc']], label: 'cards.key.end' },
      { keys: [['Enter']], label: 'cards.key.start' },
      { keys: [['Enter'], ['R']], label: 'cards.key.again' },
      { keys: [['M']], label: 'cards.key.missed' },
    ],
  },
  {
    id: 'cheatsheet',
    title: 'nav.cheatsheet',
    rows: [
      { keys: [['/']], label: 'cs.search' },
      { keys: [['Enter'], ['Shift', 'Enter']], label: 'sc.csStep' },
      { keys: [['Esc']], label: 'sc.csEsc' },
    ],
  },
  {
    id: 'mock',
    title: 'nav.mock',
    rows: [
      { keys: [['←'], ['→']], label: 'help.navQuestion' },
      { keys: [['F']], label: 'sc.mockFlag' },
      { keys: [['Esc']], label: 'sc.mockEsc' },
    ],
  },
];

/** Which page's shortcuts apply at this router URL (hash routing: path only). */
export function sectionForUrl(url: string): ShortcutSectionId | null {
  const path = url.split(/[?#]/)[0];
  if (path.startsWith('/study')) return 'study';
  if (path.startsWith('/review') || path.startsWith('/notebook')) return 'practice';
  if (path.startsWith('/flashcards')) return 'flashcards';
  if (path.startsWith('/cheatsheet')) return 'cheatsheet';
  if (path.startsWith('/mock/run')) return 'mock';
  return null;
}
