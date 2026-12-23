# 13 Sidebar and launch

**Status:** built, merged into `ui-uplift` on 23 December 2026, with `fix/journal-change` right after it. **Wave 3**, branch `feat/sidebar-and-launch`. Built after specs 10 and 11, which settle the pages it names. Built as written. Added: nothing shows until a journal is open, and a finished profile raises a notice.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. Every journal that is opened is remembered | [x] | 917769d (failing test), 37f9b04 |
| 2. Launch: straight into the only journal | [x] | da3ffcc |
| 3. Sidebar groups, names and bottom bar | [x] | 023606f |
| 4. Running work and notices in the sidebar | [x] | 023606f |
| 5. Words | [x] | bcba1a4 |
| Docs updated | [x] | with each step |
| "Done when" checked line by line | [x] | |
| Hand-over written | [x] | |

## Read first

- [04-page-frame.md](04-page-frame.md): why a notice pushes the page down, and `useFold`.
- [06-insight-freshness.md](06-insight-freshness.md) and the hand-over in [12-profile-and-insights.md](12-profile-and-insights.md): what runs, how it is stopped, and `ending`.
- `app/NoticeStack.tsx` with `integration/notices.test.tsx`: how notices are announced.
- `components/launcher/JournalLauncher.tsx`: the order it opens a journal in. Permission for the folder comes first, then whether it exists, then the switch, then remembering it.
- `services/journalSwitch.ts`: it clears everything from the old journal before it loads the new one.
- `stores/indexingStore.ts`: `run` with `job`, and `entryRun` for one entry.
- `visibleSessionId` in `stores/chatStore.ts`: a failed reply raises a notice only when its conversation is not on the page. That does not change here.

## Problem

The sidebar lists six pages in an order that suits the code: Chat, Context, Profile, Insights and Index all under "Understand". People write, then talk, then look back. And nopy asks which journal to open every time, even when there is only one.

Notices push the page down while someone is writing. The ones for running work repeat what Insights and Profile already say, in technical words ("Step 2/4 — Computing metrics...").

There is also a trap for the launch. "Change folder…" and "Create…" in Settings switch the journal but do not add it to `recentJournals`. Someone who changed journal there has one recent journal, and it is the wrong one.

## Behaviour

**Remembering journals**
- Every way of opening a journal adds it to `recentJournals`: the launcher, and both buttons in Settings. It is added once the switch has worked.

**Launch**
- nopy opens a journal without asking when there is exactly one recent journal, it is the one in `journalPath`, and its folder is there. If those two disagree, the launcher asks.
- It shows the nopy mark on paper while it loads, for as long as it takes and no longer. After about three seconds it adds "Still opening [name]…". Screen readers hear that a journal is opening.
- With none, or two or more, the launcher shows as today.
- If the folder is missing or cannot be opened, the launcher shows with the reason, and nothing has been cleared or changed for a folder that is missing.
- Opening this way loads from disk exactly as choosing it does, and happens once. React runs effects twice in development.
- Changing journal stays in Settings, under Journal. The web version has no launcher and does not change.

**Sidebar**

| Group | Items |
|---|---|
| Write | Journal |
| Talk | Companion |
| Look back | Insights, Profile |

- Companion opens `/chat` and is also active on `/context`. Journal is active on every `/journal` page.
- The All entries page is reached from Journal, and What nopy reads from the companion's page. Neither is in the sidebar. The journal's Search button already leads to All entries. The companion's page links to What nopy reads only from the strip above an open conversation ("Change"), so add a quiet link, "What nopy reads", where no conversation is open and where no provider is set up. Without it, taking Context out of the sidebar would leave that page out of reach.
- Private mode leaves Write and the status line.
- With the sidebar folded, each icon has a tooltip and a name. Today the pages have neither.
- `labelForPath` gives the new names, so "Back to…" reads correctly.

**Running work**
- It is told once. Insights reports its own update, Profile its own writing, and an entry the update of that entry, each with Stop. On that page the sidebar says nothing about it. Everywhere else the sidebar does, Settings included, because the section there can be scrolled out of sight.
- In the sidebar, above the status line: what is running, how far, and Stop. "Updating insights, 12 of 50." "Writing your profile." Both can show at once.
- Folded, it is a small ring that fills, with the same words in its tooltip and name. Pressing it opens the page that shows the work.
- Under 768px it is a notice at the top right, by the same rule.
- Stop works from there as it does on the page. Private mode still stops everything.
- Starting is not announced, since the writer pressed the button. Results and errors are.

**Notices**
- Results and errors show in the sidebar while it is open, above running work, in the sidebar's width. Nothing on the page is covered, and nothing on it moves.
- At most about a third of the window's height; more than that scrolls inside. The pages in the sidebar and the status line stay reachable at 800 × 600 with three notices up.
- With the sidebar folded, or under 768px, they stay where spec 04 put them, at the top right.
- Folding or unfolding while a notice is up moves it. It is not announced again, and its time does not start again.
- Errors come first, and stay in `role="alert"`. Everything is announced once, wherever it shows.

**Bottom bar** (web, under 768px)
- Journal, Companion, Insights, Profile, Settings. In private mode, Journal and Settings.
- Pages end above the bar, so it never covers the editor's foot or the message box. Today it covers both.

**Words**
- "Indexing complete", "Indexing failed", "Indexing stopped" and "3 entries not indexed" speak of insights instead: "Insights updated", "Insights could not be updated", "Insights stopped", "3 entries could not be read". The same goes for the messages under them and for `describeIndexRun`.
- The profile's steps are plain and unnumbered: "Reading your entries", "Finding what recurs", "Writing the full profile", "Saving". No model names.
- On screen, "Used for entry indexing" becomes "Used for insights", "pauses indexing" becomes "pauses insights", and the "not indexed" mark becomes "not included".

## Settled

- Group names, and opening the only journal: the owner, 23 December.
- Updating insights is always started by the writer. Nothing here may start one.
- Names in code, store fields and the journal's files keep the words they have.
- `profileStore` keeps the run on screen for two seconds after it ends (`ending`). Do not show Stop in that time.
- A save that failed stays up until it is dismissed or the save works (`services/pendingSaves.ts`). It must stay visible wherever notices show.
- The journal must never be cleared because the wrong folder was opened or a folder could not be reached.

## Out of scope

What the launcher looks like, a switcher for journals in the sidebar, a badge for replies that arrived, system notifications, and tags on the month cards.

## Files

Owns `app/*`, `components/sidebar/*`, `components/launcher/*`, `components/ui/NotificationCard.tsx`, `services/routeLabels.ts`, `services/journalSwitch.ts`, `sections/DataPrivacySection.tsx`, and the notice rules in `index.css`. In `components/chat/`, only the empty state and `CompanionSetup.tsx`, for the link. For words only: `stores/indexingStore.ts`, `stores/profileStore.ts`, `index/InsightMarkers.tsx`, and the model descriptions in Settings.

`App.tsx` is not in the list. If the launch needs it, say why in the hand-over.

Docs: `docs/architecture/components.md`, and wherever `docs/` describes the launcher, the sidebar or the notices.

## Tests

- **Failing first, on its own commit:** open journal A, change to B in Settings, start again. B is in the list of recent journals, and A does not open by itself.
- Start with one recent journal: its entries are showing and no launcher appeared.
- Start with two: the launcher asks. Start with one whose folder is gone: the launcher explains, and what nopy had stored is untouched.
- On `/context`, Companion is the active item.
- In private mode, Journal is the only page listed.
- Start an update on Insights and move to the journal: the sidebar shows it running, and Stop stops it. Back on Insights, only the page shows it.
- An error raised while the sidebar is open shows there once, in an alert, and is still there once after folding.

Existing tests of names may change the name they look for and nothing else. List each in the hand-over. `privateMode.test.tsx` is a safety test: it checks that names are gone in private mode, so an old name there would always pass. Its list becomes Companion, Insights and Profile, and it must go on checking first that each one shows with private mode off.

After going somewhere, wait for the page and not for its address. The address changes a moment earlier, and a test that looks in between fails now and then.

## Done when

- One action, New Entry, separates launch from the first word for someone with one journal.
- With the sidebar open, nothing nopy has to say moves the text under someone who is writing. Measure it: the caret's position before and after an error, a result, and running work.
- No text on screen says "index", "indexed" or "indexing", apart from the sentence about privacy under About, which is not to change here.

## Hand-over

### Choices to check

- **No page exists until a journal is open.** The launcher used to lie on top of the pages, which were already loading. Now nothing is rendered under it, or under the mark.
- **A folder is checked before anything is cleared.** `switchJournal` first asks to list the folder. This protects the launcher and both buttons in Settings too. The journal joins the recent ones in the same function, once it is open.
- **The launcher shows its errors.** They were only shown while creating a journal. Settings also says when a folder could not be opened, where it used to say nothing.
- **People who changed journal in Settings before this** have a list without the journal they use now. nopy asks, as the spec says, but the launcher offers only the old one. They have to choose theirs with "Open other folder…" once. Listing it would change the launcher, which is out of scope.
- **The notices stay in the sidebar's part of the document at every width.** Only styles change when it folds. Under 768px the sidebar keeps an empty box for this.
- **Low windows** (700px and less) have less space between the pages in the sidebar, so that all four show with three notices up. With two kinds of work running as well, the pages scroll.
- **A finished profile raises a notice,** and so does one whose full text failed. There was none before. This is more than words in `profileStore`. The look-up of model names went with the names.
- **An entry that fails after its page was left** raises a notice. One that succeeds, or a stopped profile, does not.
- **Focus** goes to the sidebar itself after Stop or a ring, because the control pressed disappears.
- **Words beyond the list,** needed for "no text on screen says index": the reasons an entry could not be read, "View raw details", "Read by an older version of nopy", the mood chart's "Inferred by the AI", the empty month, and the launcher's sentence about what is sent.

### Files changed outside the list

Links and words only: `ChatView.tsx` (its empty state), `EntryInsightPanel.tsx`, `InsightsSections.tsx`, `MonthScroll.tsx`, `journalStore.ts`, `entryProcessor.ts`, `PrivateModeSection.tsx`. New: `ui/NopyMark.tsx`, which replaces two copies of the same lines. `App.tsx` did not need to change.

### Tests whose expectation changed

- `privateMode`: the names, as the spec says. The bar at the bottom is now also checked with private mode off first. The "Understand" label became "Talk" and "Look back".
- `chatStreamRender`: it replaced the sidebar with a stub. The notices are in the sidebar now, so it uses the real one. With the stub, its check that no notice appears could never have failed.
- `notices`: the example notice has its new words. `profilePage`, `IndexInsight`, `indexingStore`, `MaintenanceSection`: new words only.
- `sidebarStatus`, `sidebarFold`, `stopSending` and `JournalLauncher`: not changed, and they pass.

### Checks

- 658 tests in 90 files pass. `tsc` and `eslint` report nothing.
- The caret in the editor at 1200 × 800, sidebar open: top 339.578px and left 350.470px before, with an error, with a result as well, and with two kinds of work running as well. The text stayed focused. `--notice-space` is not set. With the sidebar folded the two notices push the caret to 511.578px, as spec 04 has it.
- Folding and unfolding with two notices up: no node was added to or removed from either live region.
- At 800 × 600 with three notices: the pages need 277px and have 277px. The notices take 198px and scroll.
- Launch with none, one, two, and one whose folder is gone. With the disk held back: the mark, no link, button or text box, and "Still opening everyday…" after three seconds. The folder was listed twice in the whole launch: once to check it, once to read it. With the folder gone, the 50 entries in nopy's own storage were still there.
- "Pages end above the bar" at 700 × 600: the page ends at 544px, where the bar starts.

### Not tried

The desktop app, a screen reader, a real slow or disconnected disk, and Windows. That a notice is not read out twice rests on the page's structure, not on listening to it.

### Found and not fixed

- "Journal Entry Index" can still be read on What nopy reads, in the full view of Recent entries. It is the text sent to the model, word for word. The raw details of an entry show field names such as `indexVersion`.
- An update of insights that is running when the journal is changed is not stopped, although a profile is. Fixed since, in `fix/journal-change`, which also puts the journal in use back on the list for people who had changed it in Settings.
- Pressing the button that folds the sidebar loses keyboard focus, as it did before.
