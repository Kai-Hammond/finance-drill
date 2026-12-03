# finance/drill

Rapid-fire, keyboard-first drills for finance. One question on screen at a time, answered
with a number, a mini spreadsheet, or a LaTeX formula, and graded instantly. Numbers are
randomised on every rep, so you practise the method, not the answer.

![Start screen](docs/screenshots/start.png)

| Numeric | Spreadsheet | Formula (LaTeX) |
| --- | --- | --- |
| ![Numeric drill](docs/screenshots/drill-numeric.png) | ![Spreadsheet drill](docs/screenshots/drill-sheet.png) | ![Formula drill](docs/screenshots/drill-formula.png) |

## Features

- **Start screen**: topic checklist built from question tags, timed mode (60/120/300 s) or
  question-count mode (10/20/40), difficulty filter, and answer-type filter.
- **Three answer types**
  - **Numeric**: tolerance-based grading. Accepts `12.5`, `12.5%`, `$1,250`, `-3.2k`, or even `1250/1.1`.
  - **Spreadsheet**: a small grid powered by [HyperFormula](https://hyperformula.handsontable.com),
    an Excel-compatible formula engine (A1 and `$A$1` refs, ranges, ~400 Excel functions including
    `NPV IRR MIRR XNPV XIRR PMT PV FV RATE NPER`). The highlighted cell is graded by its computed
    value, so any correct method passes: built-in functions, manual discounting, helper columns.
  - **Formula**: type LaTeX with a live KaTeX preview. Graded by evaluating your formula and the
    reference formula at random test values, so equivalent forms pass
    (`\frac{C_1}{r-g}`, `C_1 (r-g)^{-1}` and `PV = C_{1}\cdot\frac{1}{r-g}` are all correct).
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
| `enter` | start / submit / next after a miss / again |
| `shift` + `enter` | skip the question (counts as a miss) |
| `esc` | end the session (or go back to the menu) |
| arrows | move between spreadsheet cells; `enter` moves down, and submits in the green cell |

## Getting started

Requires Node 20+.

```bash
npm install
cp .env.example .env    # optional: only needed for Google Drive loading
npm run dev             # http://localhost:5173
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

`.env` is gitignored; only `.env.example` is committed. Note that any `VITE_` variable is
compiled into the public JavaScript bundle. That is fine for an OAuth client ID, which Google
treats as public, but **never put a client secret or API key in a `VITE_` variable**. This app
needs neither.

### Google Drive setup

1. In Google Cloud Console, enable the **Google Drive API** for your project.
2. Create an OAuth client of type **Web application**. Add your origins under
   *Authorized JavaScript origins* (for example `http://localhost:5173` and your Vercel URL).
   No redirect URI or client secret is needed: the app uses the Google Identity Services
   token flow entirely in the browser.
3. On the OAuth consent screen, use the scope `https://www.googleapis.com/auth/drive.readonly`.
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
| `type` | `"numeric"` \| `"sheet"` \| `"latex"` | Picks the answer box. |
| `difficulty` | 1 \| 2 \| 3 | easy / medium / hard. |
| `prompt` | string | Template text. `{{expr}}` or `{{expr\|format}}` placeholders are filled from the variables. Inline math goes in `\( ... \)` (a bare `$` stays a dollar sign). |
| `vars` | object | Random variables: `{ "min": 0.05, "max": 0.12, "step": 0.005 }` or `{ "choices": [3, 5, 7] }`. |
| `derived` | object | Variables computed from others, in order, e.g. `{ "C0": "ROUND(CF*k, -2)" }`. |
| `answer` | string | numeric/sheet: an expression in the formula language (see below). latex: the reference formula. |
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

### Adding questions

1. Add questions to a file in `bank/` (or a new `bank/<topic>.json`).
2. Run `npm test`. It draws 200 random instances of every question and fails on anything that
   doesn't evaluate, leaves a placeholder unfilled, or has a LaTeX key that doesn't parse.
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

## Project structure

```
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
- No backend, analytics or third-party calls besides Google sign-in and the Drive API.
- History, preferences and the cached bank live in your browser's `localStorage`.
