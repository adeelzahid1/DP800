# DP-800 Study & Practice Portal

A mobile-responsive, frontend-only study portal for Microsoft **Exam DP-800:
Developing AI-Enabled Database Solutions** (Microsoft Certified: SQL AI
Developer Associate).

- **Stack:** Angular 20 (standalone components, signals, zoneless), no backend.
- **Content:** JSON files under `public/content/`, lazily loaded per subtopic.
- **Progress:** stored in `localStorage` (export/import as JSON from the Dashboard).
- **Modes:** Study (lessons + filtered practice with instant feedback) and Mock
  exam (120-minute timed exam mirroring the official structure, scored on the
  1–1000 scale with 700 to pass — an estimate of the official scaled score).
  Multi-part questions earn a point per correct part, as on the real exam; an
  ordering question is one point for the whole sequence.
- **Shuffled options:** options, dropdown choices, match targets and ordering
  items are shown in a random order (`src/app/core/utils/present.ts`). In a mock
  exam the order comes from the attempt id, so it survives a refresh and is the
  same on the results page. Mock attempts from before this are labelled *Old
  scoring*: they showed the right answer first, so their scores are too high.
- **Answers hidden:** in Study, answers and examples stay hidden until you check
  your answer; *Show answers & explanations* on the page turns them on for good.
- **Spaced review:** every practice and mock exam answer is scheduled with a Leitner system
  (boxes 1–5, reviewed after 1, 3, 7, 14 and 30 days). Mark an answer *Sure* or
  *Guessing* before checking it: a wrong answer goes back to box 1, a confident
  correct answer moves up a box, and a correct guess stays where it is. The
  **Review** page works through what is due today (`src/app/core/utils/srs.ts`).
- **Mistake notebook:** the **Notebook** page collects wrong answers (mock exams
  included; partly correct counts as wrong, skipped questions don't), lucky
  guesses (correct but marked *Guessing*) and questions you wrote a note on,
  grouped by subtopic, with filters and a "Practice these" session. Notes are
  added from the ✎ button on any question (or `T`) and survive a progress reset.
- **Diagrams:** every lesson has animated diagrams (295 in total) in
  `public/content/diagrams/<subtopic>.json`, in English and Roman Urdu. A diagram
  plays once when it scrolls into view and can be stepped through by hand; with
  *reduced motion* it shows the whole picture at once. Six kinds are drawn by
  `src/app/shared/diagram/`: `flow`, `lanes`, `table`, `decide`, `nest` and
  `graph`. Questions point to one with `"diagram": "subtopic/diagram-id"`, which
  adds a *See the diagram* button to the explanation; the validator requires at
  least one question per diagram. Only a diagram's summary and steps render
  Markdown; the text inside its boxes is shown as it is. *Read the explanation*
  under a diagram shows all its steps as text.
- **Diagrams page:** `#/diagrams` lists every diagram by lesson, with a search and
  filters by domain or *AI topics* (subtopics with `"ai": true` in
  `manifest.json`). A lesson opens as one page of diagrams with their
  explanations already open (`src/app/features/diagrams/`).
- **Flashcards:** every lesson exam tip is a card (249 in total). The front is
  a recall question from `public/content/flashcards.json` (one prompt per tip,
  in the same order — the validator enforces this), the back is the tip.
  Space/Enter flips, `1` = knew it, `2` = didn't know; on touch screens tap to
  flip and swipe right/left. Cards use the same Leitner boxes as questions but
  are stored separately (`dp800.cards.v1`) and included in the progress export.
- **Cheat sheet:** one page (`#/cheatsheet`) built entirely from the lessons,
  word for word — every exam tip, every sentence and bullet of every lesson
  section, and every syntax sample, for all subtopics. Three levels:
  *Everything*, *Key facts* (lines with a **bold** term, `code` or a number)
  and *Tips only*; plus search, domain filter, optional syntax and print styles
  that also work in dark theme (`src/app/core/utils/cheatsheet.ts`).
- **Today's plan (Dashboard):** set your exam date and the portal spreads the
  unattempted questions evenly over the days left (keeping the last 2 days for
  mock exams and review), next to today's spaced-review and flashcard counts.
  It shows a daily streak, a nudge after 2+ days without practice, and suggests
  weak or least-covered subtopics. Daily activity is logged in
  `dp800.activity.v1` (`src/app/core/utils/study-plan.ts`).

## Run it

```bash
npm install
npm start          # dev server on http://localhost:4200
npm run build      # production build into dist/dp800/browser
npm run validate:content   # validate the question banks
npm run serve:dist  # serve the production build on http://localhost:4300 (PORT changes the port)
```

The production output in `dist/dp800/browser` is a static site — host it on any
static host (GitHub Pages, Azure Static Web Apps…). The router uses hash URLs,
so no rewrite rules are needed.

## Deployment

Every push to `main` runs `.github/workflows/deploy.yml`: content validation,
unit tests and a production build, then deploys `dist/dp800/browser` to
[Surge](https://surge.sh). Pull requests only build and test. The workflow needs
these repository settings (Settings → Secrets and variables → Actions):

- `SURGE_LOGIN` and `SURGE_TOKEN` (secrets; get the token with `npx surge token`)
- `SURGE_DOMAIN`, e.g. `hello-dp800.surge.sh` (variable or secret)

The app uses hash routing, so no SPA fallback page is needed on Surge.

## Content structure

```
public/content/
  manifest.json        # topic tree: Domain → Topic → Subtopic (+ counts, weights)
  i18n/en.json         # all UI strings (one file per locale)
  lessons/<id>.json    # one lesson per subtopic
  questions/<id>.json  # one question bank per subtopic (≥ 50 questions)
  diagrams/<id>.json   # the animated diagrams of a lesson, by section
```

The tree mirrors the official DP-800 study guide (skills measured as of
March 12, 2026): three domains weighted 35–40% / 35–40% / 25–30%, plus a
lessons-only "Foundations" section that the mock exam never samples.

### Adding a new subtopic

1. Add it to `manifest.json` under the right topic, with `lessonFile` and
   `questionFile` paths and `questionCount: 0`.
2. Create `lessons/<id>.json` (shape: see `src/app/core/models/content.models.ts`,
   `Lesson` interface).
3. Create `questions/<id>.json` with at least 50 questions (shape: `QuestionBank`).
4. Run `npm run validate:content -- --fix-counts` — it checks every rule and
   writes the real question counts back into the manifest.

### Question format

```jsonc
{
  "id": "d3-vector-data-0012",      // stable unique id (progress tracking)
  "domain": "ai-capabilities",
  "topic": "t-intelligent-search",
  "subtopic": "d3-vector-data",
  "type": "single",                  // single | multiple | dragdrop-order |
                                     // dragdrop-match | yesno | dropdown
  "difficulty": "medium",            // easy | medium | hard
  "text": { "en": "…" },
  "code": "SELECT …",                // optional, highlighted as T-SQL
  "options": [{ "id": "a", "text": { "en": "…" } }],
  "answer": ["a"],
  "explanation": { "en": "Why right is right and each wrong is wrong." },
  "example": { "en": "Short related example." },
  "exampleCode": "SELECT …",
  "sources": ["https://learn.microsoft.com/…"]
}
```

List options in any order: the app shuffles them. In `explanation`, name an
option by its id as `[[b]]` (or `[[b,d]]`), never by a typed letter like "(b)" —
the app shows the letter that option has on screen, and the validator rejects
fixed letters. Put code that contains `*` in backticks.

Answer shapes per type:

| Type | Key fields |
| --- | --- |
| `single` | `options`, `answer: ["a"]` |
| `multiple` | `options`, `answer: ["a","c"]`, optional `selectCount` |
| `dragdrop-order` | `items`, `answer`: all item ids in correct order |
| `dragdrop-match` | `items`, `targets`, `answerMap: { itemId: targetId }` |
| `yesno` | `statements`, `answerMap: { stmtId: "yes" \| "no" }` |
| `dropdown` | `blanks[{id,label,choices}]`, `answerMap: { blankId: choiceId }` |

Case studies: add a `cases` array to the bank and set `caseId` on member
questions; the scenario renders above each one and the mock exam keeps the
group together.

## Languages (English and Roman Urdu)

English is the source and the fallback everywhere. Roman Urdu covers the UI
(`public/content/i18n/roman.json`), topic names (`manifest.json`), every lesson,
exam tip and flashcard prompt — so the cheat sheet is in Roman Urdu too.
Questions stay in English, matching the real exam. Translations sit next to the
English as `"roman": "…"` fields; anything untranslated falls back to English.

`npm run validate:content` checks every Roman text against its English: the
same `code` spans, numbers, `**`/backtick markers and bullet-line structure,
and the same keys and `{placeholders}` in `roman.json`. It also reports Roman
coverage per file. Writing conventions are in `docs/roman-urdu-style.md`.

To add another language, add a locale to `manifest.json`, an
`i18n/<code>.json` strings file and `"<code>"` fields in the content.

## Keyboard shortcuts (study mode)

`←/→` prev/next question · `1–9`/`A–F` select option · `Enter` check ·
`S`/`G` mark sure/guessing · `T` note · `H` show/hide answer · `X` show/hide example · `M` bookmark ·
`P/N` prev/next subtopic · `?` help · `Esc` close.

## Verification & sources

Questions are original, written against official Microsoft documentation
(Microsoft Learn study guide, SQL Server 2025 / Azure SQL / Fabric docs);
every question and lesson carries source links. No real-exam or "braindump"
content is used. Scores are estimates: Microsoft does not publish the exact
scaling or question count.

### Content health

- Every lesson has `lastVerified` (the date it was last checked against
  Microsoft Learn) and `status`: `"ga"`, or `"preview"` with a `previewNote`
  saying which features are in preview and where. The study page shows an
  "Includes preview features" badge, the note, and "Verified: <month year>".
  `npm run validate:content` enforces these fields and warns when a lesson
  hasn't been re-verified for 180 days.
- `npm run check:links` requests every source URL (and markdown link) once and
  reports broken links (exit code 1) and redirects to update. Options:
  `--json report.json`, `--strict` (fail on redirects too), `--only <text>`,
  `--concurrency <n>`, `--timeout <ms>`. Example URLs inside code samples are
  not checked.

## Content coverage

| Domain | Subtopics | Questions |
| --- | --- | --- |
| Foundations (lessons only, not in mock exams) | 3 | 0 |
| Design and develop database solutions | 13 | 656 |
| Secure, optimize, and deploy database solutions | 13 | 650 |
| Implement AI capabilities in database solutions | 9 | 450 |
| **Total** | **38** | **1,756** |

Question types: 1,329 single choice, 73 multiple choice, 129 yes/no sets,
88 dropdown (complete the code), 78 drag-and-drop match, 59 drag-and-drop
order; 11 case studies grouping 45 questions. Difficulty: 285 easy, 1,174
medium, 291 hard.

Facts were checked against Microsoft Learn in November 2026. Several features
covered by the exam are new or in preview (vector indexes and `VECTOR_SEARCH`
in SQL Server 2025, change event streaming, Data API builder 2.0), so where
behavior differs between versions the lessons say which version they describe
(for example, latest vs earlier vector index versions).
