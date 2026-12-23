# 22 No requests of its own

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 7**, branch `feat/no-requests-of-its-own`. Beside spec 21, which owns `EntryCard.tsx`.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. Typefaces come with the app | [x] | `0d4249f` |
| 2. The model list only for an online provider | [x] | `1f1ebd9` |
| Docs updated | [x] | with each step |
| Hand-over written | [x] | below |

## Why

nopy says that what you write stays with you, and that is true. But it contacts two other computers for itself: Google for its typefaces, at every start, and GitHub for a public list of model sizes, when the companion or What nopy reads is opened. Neither carries anything written, but each tells someone that nopy was opened, and from where.

The owner decided on 23 December: the typefaces become part of the app, and the list is fetched only for people who use an online AI provider. **Someone without a provider, or with a model on their own computer, then contacts nobody.**

## Read first

- `index.html`: the links to Google Fonts, and exactly which families, weights and styles they ask for.
- The font tokens at the top of `src/index.css`.
- `src/stores/modelCatalogStore.ts` and its test. `ensure()` is called from `ChatView.tsx` and `ContextView.tsx`, once, whatever provider is chosen.
- `isLlmConfigured` in `src/services/llm.ts`, `getModelContextWindow` in `src/services/models.ts`.
- The policy in `src-tauri/tauri.conf.json` and `src/__tests__/services/contentSecurityPolicy.test.ts`.

## Behaviour

### 1. The typefaces come with the app

- **Nobody should be able to see that anything changed.** The same families, weights, styles and scripts as today: Lora, Source Sans 3, Source Serif 4 and JetBrains Mono, with Latin, Latin Extended, Cyrillic, Greek and Vietnamese and whatever else Google serves for the request in `index.html`.
- Take them from these npm packages, which hold Google's own files under the Open Font License: `@fontsource-variable/lora`, `@fontsource-variable/source-sans-3`, `@fontsource-variable/source-serif-4`, `@fontsource-variable/jetbrains-mono`. These four are the only new dependencies allowed.
- Write the `@font-face` rules yourself, in `src/fonts.css`, pointing at the packages' files. The packages' own stylesheets use other family names ("Lora Variable") and the full range of weights. Today a weight that was not asked for falls back to the nearest one that was: Source Sans at 700 is drawn with the 600, and Lora italic at 600 with the 500. Keep the ranges that `index.html` asks for, so that every such place looks as it does now.
- Take Source Serif 4 without its optical size axis, as Google serves it for this request.
- Keep `font-display: swap` and the `unicode-range` of each script, so that only the files a page needs are read.
- **A font file must never end up inside the stylesheet as `data:`.** Vite does that with files under 4 KB, and the policy refuses fonts from `data:`. Do not loosen the policy for it.
- The three `<link>` tags go from `index.html`, and the two Google addresses go from the policy.
- The licence and the four copyright lines travel with the app, as a plain text file in what is built, and `README.md` names the typefaces and their licence.

### 2. The model list only for an online provider

- The list is fetched only when the chosen provider is Anthropic, OpenAI or Venice **and it is set up** (`isLlmConfigured`), and never in private mode. Put the rule in the store, so that a new caller cannot forget it.
- For everyone else no request is made. A copy saved earlier may still be read from this computer.
- Someone who sets up an online provider while nopy is open gets the list the next time the companion or What nopy reads needs it, without a restart. Switching from a local model to an online one counts too.
- Still at most once a week, and still quiet when it fails.
- Without the list, sizes come from the table in `models.ts`, as they do today when offline. That code does not change.

## Settled

- What is sent to an AI provider, and what the app looks like, do not change.
- Settings still asks a provider which models it offers, once a key is entered. That stays.
- The policy only gets stricter. `https://raw.githubusercontent.com` stays, for step 2.

## Out of scope

Anything on screen, `EntryCard.tsx`, the table of model sizes, and other addresses in the policy.

## Tests

- **The promise, once, through the app:** with no provider, and again with a local model on this computer, start nopy and visit every page. No request leaves for another computer. With an online provider set up, opening the companion asks GitHub once, and not again on the next visit.
- Setting up a provider after visiting the companion: the list is fetched then.
- In private mode it is not fetched.
- The built files: neither `index.html` nor the source styles name another computer. The policy no longer allows Google. `contentSecurityPolicy.test.ts` may change only to be stricter.

## Check by looking

Take pictures of the journal, a month, an entry, a conversation, What nopy reads, Insights, Profile and Settings, in light and dark, in Chromium and WebKit, before and after, and **compare them pixel by pixel**. Explain every difference or remove it. Include words in Greek, Cyrillic and Vietnamese, and places that use a weight that is not loaded.

Then serve the production build with the policy from `tauri.conf.json` and every other address blocked: the four typefaces load, and nothing is refused.

## Docs

`README.md` ("What nopy fetches for itself", and the licence of the typefaces), `docs/architecture/local-llm-integration.md` (the paragraph that starts "nopy does not phone home"), `docs/architecture/state-management.md` (`ensure()`), `docs/architecture/llm-pipeline.md` where it names the list, and `docs/architecture/components.md` if it names the policy. Say exactly what is true afterwards.

## Done when

With no provider or a local one, nopy starts, looks the same as before, and contacts nobody, also with the network cable pulled out.

## Hand-over

### Choices made

- **The order of the font rules is Google's, with Latin last.** The first version had Latin first. The pixel comparison caught it: WebKit then drew the underline of "Update insights first" on Profile through the tails of the letters. A comment in `src/fonts.css` says so.
- Small font files are kept out of the stylesheet by one line in `vite.config.ts`, which holds for every `.woff2`. One file needs it today: JetBrains Mono, Cyrillic Extended, 2 KB.
- The licence is `public/typeface-licenses.txt`, so it is in every build. The copyright lines of the two Adobe typefaces come from inside the font files, because the packages only say "Google Inc.".
- When the list is due but may not be fetched, the store stays "not loaded" and looks again at the next visit. That is how a provider set up later is noticed. If GitHub cannot be reached, nopy tries again at the next visit, as before.
- `docs/design/DESIGN.MD` said that the typefaces are loaded in `index.html`. That sentence was corrected too.

### Something the spec has slightly wrong

The packages do not hold the exact files Google serves. For Lora, Source Sans 3 and Source Serif 4 the outlines, widths and characters are the same, and a 7-byte hinting switch is added. JetBrains Mono also covers the weights 100 to 399, which nopy does not use.

### Tests

- New: `integration/noRequestsOfItsOwn.test.tsx` (the promise, through the app) and `design/typefaces.test.ts` (reads a real build, made in memory). Each was seen to fail against the old store, or with its mistake put back.
- `contentSecurityPolicy.test.ts` has one more test, and nothing was loosened. `modelCatalogStore.test.ts` has one more test, and its setup now has a provider with a key, because without one nothing is fetched. No expectation changed.

### Numbers

| Check | Result |
|---|---|
| Whole suite | 716 tests in 98 files pass |
| `tsc -b --noEmit`, `eslint src vite.config.ts` | nothing reported |
| Pictures before and after: 10 pages, 2 sizes, 2 themes, Chromium and WebKit | In the first run of the final styles all 80 were identical |
| A sheet of the 4 typefaces in 6 weights, upright and italic, 6 scripts | 6 to 8 pixels of JetBrains Mono differ by 1 step in 255: rounding, from its wider range of weights |
| Later runs with the same styles | Two things come and go. In WebKit, the pictures of the logo and covers are scaled slightly differently, also between two runs of the old version. In Chromium, a row's menu shows when the test's pointer rests on it |
| Production build with the real policy, everything outside blocked | 39 of 39 font files load, nothing refused, in both engines |
| 13 page visits with no provider, a local model, or private mode | Nobody contacted |
| Size | The fonts add 1.0 MB to the app |

### Not checked

The packaged Mac app, and nopy with the network cable pulled out. The nearest checks were the production build in WebKit, and a browser with every outside address blocked.

### Found and not fixed

Nothing outside the spec's files.
