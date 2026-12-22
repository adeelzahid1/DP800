import { renderRichText } from './highlight';

describe('renderRichText', () => {
  it('keeps SQL and arithmetic asterisks', () => {
    for (const text of [
      'SELECT *, ROW_NUMBER() OVER (ORDER BY Id) rn FROM T; SELECT * FROM T',
      'Total / COUNT(*) * 100',
      "'.*admin.*'",
      'LCK_M_* lock waits, PAGELATCH_* contention',
      'CAST(0.1 AS FLOAT) * 3 and 2 * 3',
      'JSON_OBJECT(c.*, o.*)',
    ]) {
      expect(renderRichText(text)).toBe(`<p>${text}</p>`);
    }
  });

  it('never treats asterisks in code as markers', () => {
    expect(renderRichText('use `COUNT(*)` not `SELECT *`')).toBe(
      '<p>use <code>COUNT(*)</code> not <code>SELECT *</code></p>',
    );
    expect(renderRichText('files in `**/*.sql`')).toBe('<p>files in <code>**/*.sql</code></p>');
  });

  it('still renders bold and italic, also around code', () => {
    expect(renderRichText('**bold `x`** and *key updates*, not deletes')).toBe(
      '<p><strong>bold <code>x</code></strong> and <em>key updates</em>, not deletes</p>',
    );
  });
});
