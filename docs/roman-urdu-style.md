# Roman Urdu style guide

Roman Urdu translations sit next to the English as `"roman": "…"` fields
(content) and in `public/content/i18n/roman.json` (UI). English is the source of
truth; a translation may reword prose but must never change a fact.
`npm run validate:content` enforces the mechanical rules below.

## Must stay identical (validator-checked)

- Every `` `code` `` span, character for character (T-SQL, function names,
  options, file names, settings, error numbers).
- Every number (`100`, `1,998`, `2025`, `30`…), written with the same digits.
- The same number of `**` bold markers and backticks.
- The same line layout: `- ` bullets and `1. ` numbered lines stay on the same
  lines; blank lines stay blank.
- UI strings: the same keys and the same `{placeholders}` as `en.json`.

## Technical words stay English

Database and product vocabulary is not translated: table, column, row, index,
query, view, function, procedure, trigger, constraint, key, schema, login,
role, permission, transaction, lock, plan, statistics, backup, model,
embedding, vector, chunk, prompt, token, endpoint, server, client, API, tool,
agent, pipeline, deployment, branch, commit, secret, workflow… and all product,
feature and option names (SQL Server 2025, Azure SQL Database, Fabric, Query
Store, Always Encrypted, Data API builder, GitHub Copilot, MCP…).

## Spelling

Use one consistent spelling: hai / hain / tha / thi, aur, ya, ke liye, ka / ki
/ ke, mein, se, par, nahi, zaroori, yaani, jab, agar, to, lekin, sirf, sab,
pehle, baad, behtar, galat, sahi, kyunke, jaise, matlab, faida, nuqsaan.

## Rules for meaning

- Negations stay explicit: "not supported" → "support nahi karta";
  "can't" → "nahi kar sakta". Never soften a rule.
- Don't add explanations, examples or claims that aren't in the English.
- Quoted exam phrasing (e.g. 'billions of rows') stays in English inside the
  quotes, because questions are in English.

## Sentence shape

- Start sentences with a capital letter (or a `code` span / number) and end
  them with `. ` — the cheat sheet splits paragraphs into lines at ". " before
  a capital letter, so lowercase sentence starts would merge lines.
- Keep bullets short, like the English.
