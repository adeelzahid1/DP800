import { findTextRanges } from './text-ranges';

describe('findTextRanges', () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
  });
  afterEach(() => root.remove());

  it('finds every case-insensitive match in document order', () => {
    root.innerHTML = '<ul><li>JSON_VALUE returns json</li><li>Use Json here</li></ul>';
    const r = findTextRanges(root, 'json');
    expect(r.map((x) => x.toString())).toEqual(['JSON', 'json', 'Json']);
  });

  it('matches across inline markup inside one line', () => {
    root.innerHTML = '<p>call <code>sp_invoke</code>_external now</p>';
    const r = findTextRanges(root, 'invoke_ext');
    expect(r.length).toBe(1);
    expect(r[0].toString()).toBe('invoke_ext');
  });

  it('never joins the end of one line with the start of the next', () => {
    root.innerHTML = '<ul><li>ends with ab</li><li>cd starts</li></ul>';
    expect(findTextRanges(root, 'abcd').length).toBe(0);
  });

  it('returns nothing for an empty query', () => {
    root.innerHTML = '<p>text</p>';
    expect(findTextRanges(root, '')).toEqual([]);
  });
});
