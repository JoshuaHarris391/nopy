# 22 No requests of its own

**Status:** building. **Wave 7**, branch `feat/no-requests-of-its-own`. Beside spec 21, which owns `EntryCard.tsx`.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. Typefaces come with the app | [ ] | |
| 2. The model list only for an online provider | [ ] | |
| Docs updated | [ ] | |
| Hand-over written | [ ] | |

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
