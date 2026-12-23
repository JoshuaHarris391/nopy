# 12 Profile and Insights

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 3**, branch `feat/profile-and-insights`. Built as written. Added: the only profile can be deleted, and Revise reads rewritten entries. Left out: noting that an update was stopped, so a later visit can only say it ended early.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. Insights: the update button, the line about gaps, no streak | [x] | b44ff8c |
| 2. Profile: header, page row, empty page | [x] | bccdf2d, 8807168 |
| 3. Profile while it is being written | [x] | 9ae75dd |
| 4. Revise reads rewritten entries | [x] | 3ce102c (failing test), deb43d2 |
| Docs updated | [x] | with each step |
| "Done when" checked line by line | [x] | |
| Hand-over written | [x] | |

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

### Choices to check

- **Removing a profile.** The empty page promises "you can remove it at any time", but the one in use could never be deleted, so the last one stayed. The only profile can now be deleted, from the app and from the `profiles` folder, after the usual question. While there are others the one in use is still refused, so the existing test for that holds. It is a commit of its own. Without it, the sentence has to change.
- **Writing a profile no longer reads new entries.** The run used to update insights for every entry that had never been read. This follows "it never updates them unasked".
- **The two numbers on Insights.** The button counts the whole journal. The line says "3 entries in this period aren't included yet, and 2 in other periods", so its numbers add up to the button's. "12 entries in this period" moved from beside the button to the Wellbeing heading. A rewritten entry counts, although its old findings stay in the charts until it is read again.
- **After a run.** The page says what is left and why for as long as it is open. The indexing store forgets how a run ended after three seconds, so on a later visit the page can only say that it "ended early". Entries that could not be read are still named with the reason.
- **The link at the end of Insights** says "What a profile can say about these entries" while there is no profile to read.
- **The empty Profile page** shows the choice of entries only when it is not "All entries", because a hidden limit would be a surprise. A journal with no words in it offers "New Entry".
- **History is closed at first.** It used to open by itself with two or more profiles, which pushed the profile off a small window.
- **Focus** moves to the neighbouring row after a deletion, and also to the row put in use, to Stop after "Write my profile", and back after a stop.
- **"Read in full"** is not shown while the game is, since there is no profile on the page then.
- **A failed run** leaves its reason on the Profile page until the next one, also when only the full text failed and the overview was saved. The store has a new `ending` flag for the two seconds after a run.
- **Revise.** `analyzedHashes` holds the fingerprint of the text a profile read, by entry. Where one is missing the entry counts as read, and the next revision fills it in, so later rewrites are noticed for old profiles too. The one line in the message names the rewritten entries by date and title.

### Files changed outside the list

`stores/profileStore.ts` beyond the one call (the points above), `services/entryProcessor.ts` (the line for the model). New: `ui/RunButton.tsx`, `ui/SteadyLabel.tsx`.

### Tests whose expectation changed

- `InsightsView`: the test for two kinds of gap with two links became one line and one button, as the spec asks.
- `ProfileView`: the "Selected" line is now "Written 2 March 2025 from 3 entries"; the history is opened first; the two choices and the count have their new names.

### Checks

- Whole suite: 560 passed in 78 files. `tsc -b --noEmit` and `eslint src`: clean.
- Seen in a browser with invented entries at 1200 x 800 and 800 x 600, light and dark: both pages with no entries, no insights, no provider, up to date, running, stopped and failed; 25 profiles; the game, reading meanwhile, and reduced motion. Opening either page sent no request.
- Not tried: the packaged app, a real provider, a screen reader.

### Found and not fixed

- The notice "Generating profile..." repeats the progress on the page, and says so for two seconds after the end, also when it was stopped (spec 13). "Indexing..." does the same on Insights.
- The words for each step ("Step 2/4 — Generating summary profile") are the store's and rather technical.
- At 800px with the sidebar opened by hand, chart labels shrink with the chart to about 8px. The sidebar folds by itself at that width.
- "Inferred by the index" in the mood chart's key still uses the old name.
- `windowSummary` still counts `unindexedCount` and `staleCount`, with comments that name a button that is gone. Only a test uses them. The `unindexed` mode of `processEntries` and the `.btn-cancellable` styles have no user left either.
- An entry read by an older nopy has no fingerprint, so rewriting it is not noticed (known from spec 06).
