# 11 What nopy reads, and Settings

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 3**, branch `feat/context-and-settings`. Built after spec 12 (merged): this one takes the update button out of Settings, and Insights has it now. Built as written, with buttons in place of dragging by keyboard. Left out: a local model on another computer, which the desktop app cannot reach.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. Settings: frame, order, providers | [x] | b08181f |
| 2. Settings: insights and profile | [x] | 923b9cc |
| 3. What nopy reads: words, meter, cards | [x] | a24ab8e, d794b36 |
| 4. What nopy reads: everything by button and keyboard | [x] | 89776fe |
| Docs updated | [x] | with each step |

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

**Choices**
- The meter says "Getting full" from 80% of the room. It asks `assembleContext()` what is left out (`components/context/promptFit.ts`) and names the items. When the companion's own instructions fill the model, it says so and links to the provider. That is the case with a small local window.
- "Reads" wraps in the same grid as "Not read", where it used to scroll sideways.
- Buttons replace dnd-kit's keyboard dragging, which took Enter from every button on a card. Mouse and touch dragging are unchanged in what they do.
- With wrapping cards, a drag that stopped between the two groups sent the card back and forth until React gave up and the page went blank. The pointer now decides the group, in `collisionDetection`.
- A local address other than this computer's own is named as another machine in "where text goes".
- The token usage text now names Venice as well as Anthropic. Labels "Approach" and "Folder" are new.
- The mark beside a section heading also shows when the heading is clicked.

**Edited outside the files listed above**
- `services/contextAssembler.ts`: `conversationReserve` is exported, nothing else.
- `services/contextResolver.ts` and `types/context.ts`: card titles, and a `description`.
- `services/routeLabels.ts`: the page's name.

**Existing tests changed**
- `settingsAnchors`: heading "AI Provider" is "Provider", and the scrolling pane is found by `.page-body`.
- `contextNoteDiscard`: the dialog is named "New note" or "Edit note".
- `contextResolver`: two tests on the title "Journal Index (n entries)" now check "Recent entries" and its description.
- `MaintenanceSection`: rewritten. The two tests of the removed button for entries without insights are gone.

**Not tried**
- The packaged app, a real provider, a real screen reader, and a local server that answers.
- No automated test covers dragging. It was compared with the old page in Chromium.

**Found, not fixed**
- `EntryInsightPanel` links "Re-index" to `/settings#insights`. That button now lives on `/insights`.
- The sidebar still says "Context" (spec 13).
- The indexing store and some Settings text still say "indexed" or "indexing".
- `docs/features/context-workspace.md` describes the page as first proposed.
- A comment in `ProfileBuildControl` still names "Settings, Maintenance".
- The packaged app only allows local AI addresses on this computer, so one elsewhere on the network would be refused.


## Settled

- Updating insights is always started by the writer. "Rebuild all insights" says how many entries it will read, that they are sent to the provider in use, and that a paid provider will charge for it. It asks before it starts, can be stopped, and is stopped by private mode.
- The store runs one update at a time. While one that was started elsewhere is going, Settings says so and offers the same Stop as Insights.
- Moving a card changes the same order that dragging does, and the prompt follows that order. The code that builds the prompt does not change here.
- The words on the meter come from the numbers the prompt is built with, never from a second sum.
- `/settings#insights` and the other anchors keep working. Insights, Profile, the companion and the list link to them.
- Private mode hides `/context`. In Settings, "Insights and profile" says that it is paused.
- Text becomes HTML only through `renderMarkdown`.
- `--bark-fill` is the fill for a chosen theme chip, with `--on-accent` text.
