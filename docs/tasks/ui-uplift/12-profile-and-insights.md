# 12 Profile and Insights

**Status:** planned. **Wave 3**, branch `feat/profile-and-insights`.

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

Owns `components/profile/*`, `components/insights/**`, `ui/ProfileSection.tsx`, `ui/MetricCard.tsx`, `ui/CancellableActionButton.tsx`, and `computeJournalingStreak` with its tests if nothing else uses it.

## Tests

- No profile, provider ready, entries ready: two sentences and one button. Press it: progress and the game show, then the profile.
- No provider: a link to the provider section, and no Generate button.
- Rewrite an included entry: the button on Insights counts it. Press it: it says up to date.
- Nothing on Insights mentions a streak.

## Done when

Both pages hold together at 800 × 600, and each says what it is for without any data.

## Added after wave 2

- A profile is written from the insight records there are. When some entries need updating (`needsInsight`), say how many beside the button and offer "Update insights first". Never update them without being asked.
- "Revise" also reads entries that were rewritten and updated since the last profile. Today `selectEntriesForFullProfile` leaves out every entry it has seen before, so a rewritten one never reaches the full text.
- At 800px the header overlaps itself: the "Selected" line runs under the title. At 1200px the title and button wrap.
- The full profile is long reading, so it uses `--text-body`, not `--text-ui`.
