# finance/drill

Rapid-fire, keyboard-first drills for finance. One question on screen at a time, answered
with a number, a mini spreadsheet, a LaTeX formula, a term, or a few written sentences, and graded
instantly (written answers are graded by Gemini). Numbers are
randomised on every rep, so you practise the method, not the answer.

![Start screen](docs/screenshots/start.png)

| Numeric | Spreadsheet | Formula (LaTeX) |
| --- | --- | --- |
| ![Numeric drill](docs/screenshots/drill-numeric.png) | ![Spreadsheet drill](docs/screenshots/drill-sheet.png) | ![Formula drill](docs/screenshots/drill-formula.png) |

![Written answer graded by Gemini](docs/screenshots/drill-written.png)

## Features

- **Start screen**: topic checklist built from question tags, timed mode (60/120/300 s) or
  question-count mode (10/20/40), difficulty filter, and answer-type filter.
- **Five answer types**
  - **Numeric**: tolerance-based grading. Accepts `12.5`, `12.5%`, `$1,250`, `-3.2k`, or even `1250/1.1`.
  - **Spreadsheet**: a small grid powered by [HyperFormula](https://hyperformula.handsontable.com),
    an Excel-compatible formula engine (A1 and `$A$1` refs, ranges, ~400 Excel functions including
    `NPV IRR MIRR XNPV XIRR PMT PV FV RATE NPER`). The highlighted cell is graded by its computed
    value, so any correct method passes: built-in functions, manual discounting, helper columns.
  - **Formula**: type LaTeX with a live KaTeX preview. Graded by evaluating your formula and the
    reference formula at random test values, so equivalent forms pass
    (`\frac{C_1}{r-g}`, `C_1 (r-g)^{-1}` and `PV = C_{1}\cdot\frac{1}{r-g}` are all correct).
  - **Term**: a word or short phrase (`carried interest`, `IRR`), matched against the answer and a
    list of accepted alternatives, ignoring case, punctuation and a leading "the". No AI.
  - **Written (AI graded)**: a few sentences explaining a concept. Your answer is sent to a
    serverless function that asks Gemini to compare it with the question's model answer and
    2-4 key points. You see which key points you hit, a correct / partly / not quite verdict, a
    one-line note on what you missed, and the model answer. Only "correct" counts toward accuracy.
- **Scoring**: accuracy, correct answers per minute, average time, best streak, a breakdown by
  topic (weakest first), and the questions you missed with worked explanations.
- **History** saved in `localStorage` with charts of accuracy and pace across sessions.
- **Question bank** loaded from a Google Drive folder (read-only), with the seed bank bundled as
  an offline fallback, so the app works without signing in.

### On a phone

The layout is tuned for iPhone-size screens (designed at 402 × 874, the iPhone 17 Pro). On a touch
screen the keyboard hints are replaced by on-screen controls that sit just above the keyboard:

- **submit**, **skip**, and **next** after a miss, plus a **±** key for numeric answers (the iOS
  number pad has no minus sign).
- A scrollable row of insert chips: fraction, power, subscript and the question's symbols for
  LaTeX answers; `=`, operators and `NPV( IRR( …` for spreadsheet cells.
- **end** in the top bar replaces <kbd>esc</kbd>. Inputs use 16 px text so iOS doesn't zoom in.

| Start | Spreadsheet | Formula |
| --- | --- | --- |
| ![Mobile start](docs/screenshots/mobile-start.png) | ![Mobile spreadsheet](docs/screenshots/mobile-drill-sheet.png) | ![Mobile formula](docs/screenshots/mobile-drill-latex.png) |

Add it to your home screen from Safari's share menu for a one-tap icon.

### Keys

| Key | Action |
| --- | --- |
| `enter` | start / submit / next after a miss / again (written answers: submit for grading) |
| `shift` + `enter` | skip the question (counts as a miss) |
| `esc` | end the session (or go back to the menu) |
| arrows | move between spreadsheet cells; `enter` moves down, and submits in the green cell |

## Getting started

Requires Node 20+.

```bash
npm install
cp .env.example .env.local   # optional: Google Drive loading and AI grading
npm run dev                  # http://localhost:5173 (also serves /api/grade locally)
```

Other scripts:

```bash
npm test          # engine unit tests + validates every question in bank/
npm run lint
npm run build     # type-check and build to dist/
npm run preview   # serve the production build
```

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | No | OAuth 2.0 **Web** client ID for loading the bank from Google Drive. Without it the app uses the bundled seed bank and the footer shows "drive not configured". |
| `VITE_DRIVE_BANK_PATH` | No | Drive folder holding the JSON files, as a path from My Drive. Default `Drill Bank`. |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | For the public bank | **Secret.** JSON key of a service account with view-only access to the Drill Bank folder. Used only by `/api/bank`. |
| `DRIVE_BANK_FOLDER_ID` | For the public bank | Drive folder id of the Drill Bank (the part after `/folders/` in its URL). |
| `GEMINI_API_KEY` | For written answers | **Secret.** Gemini API key, used only by the `/api/grade` serverless function. |
| `ALLOWED_EMAILS` | For written answers | Comma-separated Google account(s) allowed to use the grader. Empty means nobody. |
| `GEMINI_MODEL` | No | Model id. Default `gemini-3.1-flash-lite`. |
| `GOOGLE_CLIENT_ID` | No | OAuth client the sign-in token must be issued to. Defaults to `VITE_GOOGLE_CLIENT_ID`. |

`.env` is gitignored; only `.env.example` is committed. Note that any `VITE_` variable is
compiled into the public JavaScript bundle. That is fine for an OAuth client ID, which Google
treats as public, but **never put a client secret or API key in a `VITE_` variable**. The
Gemini key has no `VITE_` prefix on purpose: only the serverless function can read it.

### Google Drive setup

1. In Google Cloud Console, enable the **Google Drive API** for your project.
2. Create an OAuth client of type **Web application**. Add your origins under
   *Authorized JavaScript origins* (for example `http://localhost:5173` and your Vercel URL).
   No redirect URI or client secret is needed: the app uses the Google Identity Services
   token flow entirely in the browser.
3. On the OAuth consent screen, use the scopes `https://www.googleapis.com/auth/drive.readonly`
   and `https://www.googleapis.com/auth/userinfo.email` (the grader uses the email to check
   the allowlist).
   While the app is in *Testing*, add yourself as a test user.
4. Put the client ID in `VITE_GOOGLE_CLIENT_ID`.
5. In Drive, create a folder named `Drill Bank` at the top level of My Drive (or set
   `VITE_DRIVE_BANK_PATH`) and drop the bank JSON files into it.
6. Click **load from google drive** in the app footer. The loaded bank is cached in
   `localStorage` so reloads don't need a sign-in; **use bundled** switches back. The access
   token is kept in memory only.

## Question schema

One JSON file per topic:

```json
{
  "topic": "Corporate Finance: Capital Budgeting",
  "version": 1,
  "questions": [ ... ]
}
```

Each question:

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Unique across the bank. |
| `tags` | string[] | Topics; the start-screen checklist is built from these. |
| `type` | `"numeric"` \| `"sheet"` \| `"latex"` \| `"short"` \| `"written"` | Picks the answer box and grader. |
| `difficulty` | 1 \| 2 \| 3 | easy / medium / hard. |
| `prompt` | string | Template text. `{{expr}}` or `{{expr\|format}}` placeholders are filled from the variables. Inline math goes in `\( ... \)` (a bare `$` stays a dollar sign). |
| `vars` | object | Random variables: `{ "min": 0.05, "max": 0.12, "step": 0.005 }` or `{ "choices": [3, 5, 7] }`. |
| `derived` | object | Variables computed from others, in order, e.g. `{ "C0": "ROUND(CF*k, -2)" }`. |
| `answer` | string | numeric/sheet: an expression in the formula language (see below). latex: the reference formula. short: the expected term. written: the model answer, 2-5 plain sentences. |
| `accept` | string[] | short only, optional: other accepted answers (abbreviations, synonyms). |
| `keyPoints` | string[] | written only: 2-4 self-contained points a full answer must make (1-6 allowed). The grader checks each one. |
| `format` | `"money"` \| `"pct"` \| `"years"` \| `"ratio"` \| `"number"` | Display and input unit. `pct` answers are decimals (0.125); users type `12.5`. |
| `tolerance` | `{ "abs"?: n, "rel"?: n }` | Optional. Correct if within `max(abs, rel × |answer|)`. Defaults per format: money ±$1 or 0.1%, pct ±0.06pp, years ±0.02, ratio ±0.006. |
| `ignoreSign` | boolean | Optional. Accept either sign (handy for Excel-style `PMT`). |
| `symbols` | object | latex only: allowed symbols and their test ranges, e.g. `{ "r": [0.05, 0.15], "\\beta": [0.5, 2] }`. |
| `sheet` | object | sheet only: `{ "cols", "rows", "answerCell", "cells": { "A1": "rate", "B1": "{{r}}" } }`. Cell values may use placeholders. |
| `explain` | string | Optional worked solution shown after a miss. Supports placeholders. |
| `source` | string | Where the question came from (textbook, chapter, page). |

**Formula language** (answer keys, `derived` and placeholders; spreadsheet cells use real Excel syntax via HyperFormula): `+ - * / ^`,
parentheses, postfix `%`, array constants `{a, b, c}`, and the functions listed above, plus
answer-key helpers `NPV0(rate, cf0, cf1, ...)` (first flow at t=0), `PAYBACK(cfs...)`,
`DPAYBACK(rate, cfs...)` and `EAA(rate, n, npv)`.

Example:

```json
{
  "id": "cb-irr-two",
  "tags": ["IRR"],
  "type": "numeric",
  "difficulty": 2,
  "prompt": "Cash flows: t0 = {{-C0|money}}, t1 = {{CF1|money}}, t2 = {{CF2|money}}. Find the IRR.",
  "vars": {
    "C0": { "min": 800, "max": 1200, "step": 50 },
    "CF1": { "min": 400, "max": 700, "step": 25 },
    "CF2": { "min": 500, "max": 800, "step": 25 }
  },
  "answer": "IRR({-C0, CF1, CF2})",
  "format": "pct",
  "source": "Original sample question (seed bank)"
}
```

Which type to use for a concept question: if the answer is one word, a name or a short fixed
phrase, use `short` (free, instant, deterministic). Use `written` only when the answer is an
explanation longer than a few words. Written questions don't use `vars`, `derived` or `format`.

```json
{
  "id": "pec-gp-lp",
  "tags": ["Fund structure"],
  "type": "written",
  "difficulty": 1,
  "prompt": "What is the relationship between the GP and the LPs in a private equity fund?",
  "answer": "A PE fund is a limited partnership. The GP manages the fund and makes the investment decisions; the LPs supply most of the capital and stay passive with limited liability. The GP earns a management fee and carried interest.",
  "keyPoints": [
    "The GP manages the fund and makes the investment decisions; the LPs are passive and supply most of the capital",
    "LPs have limited liability; the GP has unlimited liability and a fiduciary duty",
    "The GP is paid a management fee and carried interest, aligning incentives"
  ],
  "source": "PE/VC course, LEC1"
}
```

```json
{ "id": "pes-carry", "tags": ["Fees & carry"], "type": "short", "difficulty": 1,
  "prompt": "What is the GP's share of the fund's profits called?",
  "answer": "carried interest", "accept": ["carry", "promote"], "source": "PE/VC course, LEC2" }
```

Good key points are specific and checkable on their own ("LPs have limited liability"), not
vague ("explains the structure").

### Adding questions

1. Add questions to a file in `bank/` (or a new `bank/<topic>.json`).
2. Run `npm test`. It draws 200 random instances of every question and fails on anything that
   doesn't evaluate, leaves a placeholder unfilled, or has a LaTeX key that doesn't parse.
   `tests/no-leak.test.ts` also fails if anything shown before answering gives the answer away:
   a prompt that contains the formula or term, a pre-filled answer cell, or an answer-box
   placeholder that matches. To check files that only live in Drive, download them to a folder
   and run `LEAK_BANK_DIR=/path/to/folder npx vitest run tests/no-leak.test.ts`.
3. Copy the file into the Drive `Drill Bank` folder (or commit it so it ships as the bundled
   fallback).

If a question can produce invalid numbers for some draws (for example no IRR), the app silently
redraws; tighten the ranges if `npm test` reports it.

## Deploy to Vercel

1. Push this repo to GitHub.
2. In Vercel: **Add New → Project → Import** the repository. The Vite preset is detected
   automatically (build `npm run build`, output `dist`).
3. Under **Environment Variables**, add `VITE_GOOGLE_CLIENT_ID` (and `VITE_DRIVE_BANK_PATH` if
   you changed the folder). Deploy.
4. Add the deployment URL (e.g. `https://your-app.vercel.app`) to the OAuth client's
   *Authorized JavaScript origins* in Google Cloud Console. Sign-in fails with an
   `origin_mismatch` error until you do.

### Public bank setup (no sign-in for visitors)

`/api/bank` reads the Drill Bank folder on the server and serves the validated questions to every
visitor, cached on Vercel's CDN for 60 seconds. The app loads it on open, so new files in the
folder show up on every device within about a minute. Without these variables the app falls back
to the per-user Drive sign-in loader above.

1. Google Cloud → IAM & Admin → **Service accounts** → create one (no project roles needed), then
   **Keys → Add key → JSON**.
2. Share the Drill Bank folder with the service account's email as **Viewer**. It can read that
   folder and nothing else in your Drive.
3. In Vercel add `GOOGLE_SERVICE_ACCOUNT_JSON` (paste the whole key file, mark Sensitive) and
   `DRIVE_BANK_FOLDER_ID`. Delete the downloaded key file.

Anything in the Drill Bank folder becomes readable by anyone with the site link.

### AI grading setup (written answers)

1. Create a key at [Google AI Studio → API keys](https://aistudio.google.com/apikey). The free
   tier works; note that Google may use free-tier prompts to improve its models.
2. In Vercel → the project → **Settings → Environment Variables**, add `GEMINI_API_KEY` (mark it
   Sensitive) and `ALLOWED_EMAILS` (your Google account). Redeploy.
3. Locally, put the same two values in `.env.local`; `npm run dev` serves `/api/grade` itself.

How the endpoint is protected, since the repo and site are public:

- The key lives only in the serverless function's environment, never in the bundle or the repo.
- Each request carries the Google access token the app already uses for Drive. The function asks
  Google to verify it, and requires that it was issued to this app's OAuth client and belongs to
  a verified email in `ALLOWED_EMAILS`. Everyone else gets 401/403 before Gemini is called.
- Per-account rate limit (20 a minute, 400 a day per server instance), input size caps (2,000
  characters per answer) and Gemini's own project quotas bound the cost.
- The student answer is fenced in the prompt and the output is forced into a JSON schema, so an
  answer can't change the response format.

## Project structure

```
api/grade.ts          Vercel Function entry for POST /api/grade
api/bank.ts           Vercel Function entry for GET /api/bank
server/bank.ts        public bank: service-account token, Drive folder read, validation
server/grade.ts       grader: token check, allowlist, rate limit, Gemini call
bank/                 question bank JSON (bundled seed; mirror of the Drive folder)
docs/screenshots/     README images
src/
  engine/             pure logic, no React
    expr.ts           tokenizer, parser and evaluator for the formula language
    functions.ts      NPV, IRR, MIRR, PMT, PV, FV, RATE, NPER, payback, EAA, ...
    latex.ts          LaTeX → expression AST, equivalence check by sampling
    sheet.ts          spreadsheet evaluation via HyperFormula
    template.ts       draws variables and fills prompts
    grade.ts          numeric parsing and tolerance checks
    text.ts           short-answer normalising and matching
    written.ts        request/response types shared with the grader
    gradeClient.ts    browser call to /api/grade
  data/               schema, validation, bundled + Google Drive loaders
  state/history.ts    localStorage history and preferences
  components/         start, drill, results screens, answer inputs, touch bar, chart
tests/                vitest: finance functions, engine, bank validation, sheet methods,
                      and parity between answer-key functions and HyperFormula
```

## License

[GPL-3.0](LICENSE). The spreadsheet engine, HyperFormula, is used under its free GPLv3 license
(`licenseKey: 'gpl-v3'`), so this app is GPLv3 as well.

## Privacy and security

- Read-only Drive scope; the app never writes to Drive. The token is held in memory only.
- `/api/bank` serves the questions in the Drill Bank folder to anyone. The service-account key
  stays on the server and can only read that folder.
- `/api/grade`, used only for written answers. It forwards the question,
  model answer, key points and your answer to the Gemini API, and stores nothing.
- No analytics or other third-party calls besides Google sign-in, the Drive API and Gemini.
- History, preferences and the cached bank live in your browser's `localStorage`.
