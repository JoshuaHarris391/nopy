# 11 What nopy reads, and Settings

**Status:** planned. **Wave 3**, branch `feat/context-and-settings`. Built after spec 12 (merged): this one takes the update button out of Settings, and Insights has it now.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. Settings: frame, order, providers | [ ] | |
| 2. Settings: insights and profile | [ ] | |
| 3. What nopy reads: words, meter, cards | [ ] | |
| 4. What nopy reads: everything by button and keyboard | [ ] | |
| Docs updated | [ ] | |

## Read first

- The hand-over in [12-profile-and-insights.md](12-profile-and-insights.md), and `components/profile/ProfileBuildControl.tsx` for the words "Revise" and "Start fresh".
- [03-honest-status.md](03-honest-status.md): what the privacy lines may claim, and the section anchors.
- [04-page-frame.md](04-page-frame.md): `PageBody`, `MainHeader`, and `useFold`.
- `services/contextResolver.ts` and `docs/architecture/llm-pipeline.md`: what is read, in what order, and what happens when it does not fit.

## Problem

Context and the journal both have a "Shelf" and they mean different things. The page speaks in tokens. Settings is 560px wide in a column of its own, so it starts 80px or more to the right of every other page, and it uses four names for updating insights.

## Behaviour

**What nopy reads** (`/context`)
- That is the page title. A back arrow leads to the companion.
- One opening sentence: "The companion reads these before it replies, in this order."
- The two groups are "Reads" and "Not read".
- The meter leads with words: "Plenty of room", "Getting full", "Too full: some items will be left out". The numbers show on hover, on keyboard focus, and to screen readers.
- Cards show their size only on hover or focus, as "About 150 tokens".
- "Journal index" becomes "Recent entries", with "Summaries of your last 30 entries".
- Everything that works by dragging also works by buttons with names: "Read this", "Stop reading", "Move earlier", "Move later".
- `wide` frame. Cards line up at 800 × 600.
- If entries have no insights yet, that card says so and links to `/insights`.
- "Open Index page" becomes "All entries", and leads to `/journal/list`.
- The bin on a card can be reached by keyboard and touch. After a note is deleted, focus moves to its neighbour.
- The item viewer and the new journal dialog keep Tab inside, with `keepTabInside`.

**Settings**
- `reading` frame. Labels and controls stay on one row down to 800 × 600, and stack below that.
- Order: Appearance, Private mode, Companion style, Provider, Journal, Insights and profile, About.
- "Maintenance" becomes "Insights and profile" and holds two things: how a profile is rewritten, with the same words as the Profile page ("Revise", "Start fresh"), and "Rebuild all insights", which says it reads every entry again and asks first.
- The separate button for entries without insights goes. Insights has it (spec 12).
- "Journal Index Entries" becomes "Recent entries to read".
- With no provider, "Insights and profile" stays and says what it needs instead of vanishing.
- Arriving at a section by link marks it quietly. The focus ring around its heading, from spec 03, makes the heading look like a button.
- Each provider says in one line where text goes: "Runs on this computer" or "Sends text to OpenAI".

## Files

Owns `components/context/*`, `components/settings/**`, `ui/SettingsRow.tsx`, `ui/SettingsSection.tsx`, `ui/IndexLimitInput.tsx`, `ui/NewJournalDialog.tsx`. Never print or log a key.

## Tests

- Move a note into Reads, earlier, and out again using only the keyboard. The order in the prompt follows.
- Fill the meter past its limit: the words say what will be left out.
- Rebuild asks first. Cancel runs nothing.
- With no provider, Insights and profile explains itself and links to the provider section.

## Done when

No page says "tok", "inject" or "Shelf" outside the journal, and Settings lines up with the rest.

## Out of scope

`stores/settingsStore.ts` and `types/settings.ts`, which spec 09 is changing at the same time. New settings, new providers, and what the prompt contains.

## Hand-over

Filled in by the builder: choices made, checks run, what was not tried, and anything found outside this spec.


## Settled

- Updating insights is always started by the writer. "Rebuild all insights" says how many entries it will read, that they are sent to the provider in use, and that a paid provider will charge for it. It asks before it starts, can be stopped, and is stopped by private mode.
- The store runs one update at a time. While one that was started elsewhere is going, Settings says so and offers the same Stop as Insights.
- Moving a card changes the same order that dragging does, and the prompt follows that order. The code that builds the prompt does not change here.
- The words on the meter come from the numbers the prompt is built with, never from a second sum.
- `/settings#insights` and the other anchors keep working. Insights, Profile, the companion and the list link to them.
- Private mode hides `/context`. In Settings, "Insights and profile" says that it is paused.
- Text becomes HTML only through `renderMarkdown`.
- `--bark-fill` is the fill for a chosen theme chip, with `--on-accent` text.
