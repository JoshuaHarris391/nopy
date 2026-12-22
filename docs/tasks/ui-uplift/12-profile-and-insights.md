# 12 Profile and Insights

**Status:** planned. **Wave 3**, branch `feat/profile-and-insights`.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. Insights: the update button, the line about gaps, no streak | [ ] | |
| 2. Profile: header, page row, empty page | [ ] | |
| 3. Profile while it is being written | [ ] | |
| 4. Revise reads rewritten entries | [ ] | |
| Docs updated | [ ] | |
| "Done when" checked line by line | [ ] | |
| Hand-over written | [ ] | |

## Problem

- The Profile header holds a title, a line of history, two selects and two buttons. It wraps at 1200px, and at 800px the title and date print over each other while "View Full Profile" runs off the window (`ProfileView.tsx:79`).
- An empty Profile page is a leaf-catching game with no words on what a profile is.
- Insights shows a "Current streak", which DESIGN.MD rules out.
- "Update Index" on Insights leads to a page that hides the button when no provider is set up (`InsightsSections.tsx:204`).

## Behaviour

**Profile**
- Title "Profile", with up to two buttons: "Read in full" (or "Overview") and "Generate" ("Stop" while running). Neither changes size between states.
- "Next profile" is a row in the page: Entries to include, Revise or Start fresh, and "48 entries ready". The two choices are labelled controls.
- "Written 15 December from 46 entries" sits above the summary.
- The history panel stays, in the same column. After a version is deleted, focus moves to its neighbour.
- Empty, with a provider: "A profile is the companion's reading of your journal: the themes, strengths and patterns it sees." "It is written only when you ask, and you can remove it at any time." One button, "Write my profile". If no entries are ready, the button is "Update insights" on `/insights`, with the reason.
- Empty, without a provider: the same two sentences and "Set up the companion" to `/settings#provider`.
- While generating: the leaf game, with the phase, progress and Stop always visible above it. Leaving and returning keeps the state, through the store's own run (spec 06). When it finishes, the profile replaces the game.
- With an existing profile, generating keeps it readable: "Read the current one" switches between it and the game.
- Reduced motion shows progress without the game.

**Insights**
- "Current streak" goes. Nothing replaces it if the remaining numbers fill the row.
- "Update insights" is in the header when a provider is ready, with how many entries it will read: "Update insights (3)". Up to date, it is disabled and says "Up to date". While running it is "Stop", with progress in words.
- One line in the page explains gaps: "3 entries in this period aren't included yet." Rewritten entries count.
- Stop is visible while a run is going, not only on hover.
- Without a provider that line says what is needed and links to `/settings#provider`. Charts that need no provider still show.
- The page ends with a link to Profile: "Read the profile these entries suggest".
- Charts fit a `reading` frame at 800 × 600.

## Files

Owns `components/profile/*`, `components/insights/**`, `ui/ProfileSection.tsx`, `ui/MetricCard.tsx`, and `ui/CancellableActionButton.tsx`. For step 4, `selectEntriesForFullProfile` in `services/entryRecords.ts`, its one caller in `stores/profileStore.ts`, and `schemas/profile.ts`.

## Tests

- No profile, provider ready, entries ready: two sentences and one button. Press it: progress and the game show, then the profile.
- No provider: a link to the provider section, and no Generate button.
- Rewrite an included entry: the button on Insights counts it. Press it: it says up to date.
- Nothing on Insights mentions a streak.

## Done when

Both pages hold together at 800 × 600, and each says what it is for without any data.

## Read first

- `ProfileView.tsx`: the empty page and the page while writing are the same branch today, which is why the game shows on both.
- `profileStore.ts`: `generateProfile`, `stopGenerating`, `phase` and `progress`. The store owns the run; the page only shows it.
- `services/entryRecords.ts`: `needsInsight` is the one rule for "needs updating". `CoverageHint` still counts in its own way (`unindexedCount`, `staleCount`) and links to two different pages. It should use the same rule and one button.
- `hooks/useJournalIndex.ts` and `stores/indexingStore.ts`: how an update runs, reports progress and stops.

## Settled since this was written

- **Before writing a profile.** It is written from the insight records there are. When some entries need updating, the page says how many and offers "Update insights first". It never updates them unasked.
- **Revise reads rewritten entries.** Today `selectEntriesForFullProfile` leaves out every entry it has seen before, so one that was rewritten and updated never reaches the full text. A profile should remember which text it read, by the entry's `indexedHash`, and read an entry again when that changed. Profiles saved before this have nothing to compare, so their entries count as read. Tell the model that these entries replace what it read before, in one line of the prompt.
- **The streak goes from the page only.** `computeJournalingStreak` also feeds `journalingStreak` in a saved profile, so it stays, with its tests.
- **Header.** At 800px the "Selected" line runs under the title, and at 1200px the title and button wrap. The full profile is long reading, so it uses `--text-body`.
- **With a profile already there,** writing a new one opens on the game, as the owner asked for it there, with "Read the current one" beside the progress.

## Out of scope

What insights and profiles contain, beyond the one line above. The Settings page (spec 11). Work shown in the sidebar (spec 13). The charts' own design.

## Hand-over

The builder writes this: choices made where the spec was silent, existing tests whose expectation changed and why, numbers from each check, and anything found and not fixed.
