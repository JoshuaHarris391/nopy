# UI uplift: plan

**Status:** in progress on the `ui-uplift` branch, started 23 December 2026 from v0.11.2. Nothing here reaches `main` without a separate decision.

## Why

A review of v0.11.1 found that nopy feels right and gets in the way in three places: it can lose words, its layout shifts from page to page, and it asks for several steps before the first word. This work fixes those without changing the look. The paper, the serif, the book shelf and the open page all stay.

The review ran in a browser with a simulated file system. It did not cover the packaged Mac app, real AI replies, or a screen reader.

## What was decided

| Question | Decision |
|---|---|
| Reopen the last journal at launch? | Yes, when there is exactly one recent journal. The launcher stays for everyone else. |
| Should insights update by themselves? | No. Updating stays a button the writer presses. |
| Regroup the sidebar? | Yes: Write, Talk, Look back. |
| Sharp or rounded cards? | Barely softened: 3px, always less than a button's 6px, through one token (`--radius-surface`). They were sharp until the owner had used them for real. |
| The leaf game? | Off the empty Profile page. It stays for the wait while a profile is written. |
| How quiet is a conversation? | Only the conversation, and one way back. The sidebar and every list leave the page. |
| What does Companion open? | A page that shows where the writer left off, and past conversations by month. |
| When do message times show? | Only when a message is pointed at. |

## How this is run

| Question | Answer |
|---|---|
| Who builds? | Opus 5.6 subagents at medium effort, each in its own worktree. High effort for spec 24. Owner, 23 December. |
| How many at once? | Two, so each one can be checked properly. |
| Where does it land? | `ui-uplift`, by merge commit, after the director has read the diff and re-run every check. Owner, 23 December. |
| What needs the owner's word? | `main`, releases, and any paid AI request. Given on 23 December for version 0.12.0. |
| Is anything pushed? | No. The repository is public, so pieces are checked and merged on this computer until the owner says otherwise. Owner, 23 December. |
| Who opens the real app? | The owner. Builders use a browser with a simulated disk and invented entries, never the real journal. |

## Four passes

1. **Protect the writing.** Done when no way out of an entry loses a word.
2. **Settle the layout.** Done when every page holds together at 800 × 600.
3. **Shorten the path.** Done when a new person can say what each page is for.
4. **Quiet the companion.** Added on 23 December, after the owner had talked with it for real. Done when a conversation has nothing around it but a place to write and a way back.

## Work packages

Each spec is one branch, merged into `ui-uplift` when its checks pass. Packages in the same wave own different files, so they can be built side by side.

| Wave | Spec | Branch | Pass | State |
|---|---|---|---|---|
| 1 | [01 Keep every word](01-keep-every-word.md) | `feat/keep-every-word` | 1 | Merged |
| 1 | [02 Ask before losing](02-ask-before-losing.md) | `feat/ask-before-losing` | 1 | Merged |
| 1 | [03 Honest status](03-honest-status.md) | `feat/honest-status` | 1 | Merged |
| 1 | [04 Page frame](04-page-frame.md) | `feat/page-frame` | 2 | Merged |
| 2 | [05 Type and contrast](05-type-and-contrast.md) | `feat/type-and-contrast` | 2 | Merged |
| 2 | [06 Insight freshness](06-insight-freshness.md) | `feat/insight-freshness` | 1 | Merged |
| 2 | [07 Conversation links](07-conversation-links.md) | `feat/conversation-links` | 3 | Merged |
| 2 | [15 Save on quit](15-save-on-quit.md) | `feat/save-on-quit` | 1 | Merged; owner to try Cmd+Q in the real app |
| 3 | [08 Journal list and cards](08-journal-list.md) | `feat/journal-list` | 2, 3 | Merged |
| 3 | [09 Quiet editor](09-quiet-editor.md) | `feat/quiet-editor` | 3 | Merged; owner to look at it in the real app |
| 3 | [16 Replies](16-replies.md) | `feat/replies` | 1, 3 | Merged |
| 3 | [10 Companion](10-companion.md) | `feat/companion` | 3 | Merged |
| 3 | [11 What nopy reads, and Settings](11-context-and-settings.md) | `feat/context-and-settings` | 2, 3 | Merged |
| 3 | [12 Profile and Insights](12-profile-and-insights.md) | `feat/profile-and-insights` | 2, 3 | Merged |
| 3 | [13 Sidebar and launch](13-sidebar-and-launch.md) | `feat/sidebar-and-launch`, then `fix/journal-change` | 1, 3 | Merged; owner to try the launch in the real app |
| 3 | How AI text is shown, and what the window may contact. No spec here; see "Showing AI text" in `docs/architecture/components.md` | `fix/render-ai-text`, cut from v0.11.2 so it can also be released alone | 1 | Merged; owner to try a packaged build |
| 4 | [14 Design rules and docs](14-design-rules-and-docs.md) | `feat/uplift-docs`, then `fix/small-window-month` | all | Merged |
| 5 | [17 Soft corners and plain names](17-soft-corners-and-plain-names.md) | `feat/soft-corners-and-plain-names` | 2, 4 | Merged |
| 5 | [18 A page for past conversations](18-past-conversations.md) | `feat/past-conversations` | 4 | Merged; owner to look at the row menus in the real app |
| 6 | [19 The quiet room](19-quiet-room.md) | `feat/quiet-room` | 4 | Merged; owner to talk in the real app |
| 6 | [20 What goes with your words](20-reading-line.md) | `feat/reading-line` | 4 | Merged |
| 7 | [21 Month cards in private mode](21-private-month-cards.md) | `feat/private-month-cards` | 3 | Merged |
| 7 | [22 No requests of its own](22-no-requests-of-its-own.md) | `feat/no-requests-of-its-own` | 1 | Merged; owner to try a packaged build |
| 8 | [23 Words that appear like ink](23-words-like-ink.md) | `feat/words-like-ink` | 4 | Merged; owner to try, the pace is a matter of taste |
| 9 | [24 One scroll for a reply](24-one-scroll.md) | `feat/one-scroll` | 4 | Merged; owner to try |
| 9 | [25 A page of conversations, and a calmer look inside one](25-conversations.md) | `feat/conversations` | 4 | Merged; owner to try |

## Plan log

Newest first. "Director" marks a choice made without asking, which the owner can overrule.

- **23 December, owner:** release everything on this branch as version 0.12.0. The rows below that wait for the owner to try something stay open.
- **23 December, director:** spec 25 is merged. Two things were added while checking it. A notice says so when a conversation cannot be started, and the words stay in the box. An empty conversation that is used again begins with its first words: it showed the day it was made, which can be weeks ago.
- **23 December, owner:** what the writer has sent is dimmer and stays in a rounded box: it "looks best and easiest to read, and more relaxing on the eyes". Turned down: italics with quotation marks, "exhausting to read", and words set in without a box. The companion's text in a conversation goes from 18 to 19px (spec 25).
- **23 December, director:** past conversations are in the order in which the writer last wrote in them. The date used until now also changes when a reply ends, so a conversation left while its reply was arriving could jump above a newer one (spec 25).
- **23 December, owner:** what the writer has sent is dimmer than the companion's words, "like how you might see a quote formatted in a book, so the whole thing feels like you are reading a conversation from a book". (Spec 25.)
- **23 December, owner:** rows on the page of conversations show the writer's last words (spec 25).
- **23 December, director:** spec 24 is merged. In a longer conversation the one scroll comes at the reply's second line, because sending a message still goes to the end of the page. The first line lands 48px from the top, clear of the fade.
- **23 December, owner:** the companion's page is called "Conversations" and starts with a text box, with past conversations under it. The box is a bubble there and a more rounded rectangle in a conversation, with its words in the middle: today there are 18px above them and 23px below. (Spec 25.)
- **23 December, owner:** agrees that the page lies still after the one scroll (spec 24).
- **23 December, owner:** the companion's page "does not look like an obvious chat history", and the card at the top "does not even look like my most recent chat". Its order is right; its look is not: the card puts the companion's words on the paper that holds the writer's words in a conversation. Three versions and three questions are with the owner (spec 25, not written yet).
- **23 December, owner:** the page no longer moves with every new line of a reply. When the words reach the bottom it makes one large, smooth scroll that puts the beginning of the reply at the top (spec 24). Built by a subagent at high effort, at the owner's word.
- **23 December, director:** after that one scroll the page lies still, also when the reply is longer than the view. Words come up about three times as fast as people read, so a second scroll would take away what has not been read yet (spec 24).
- **23 December, owner:** a reply should fade in, "smooth almost harry potter type feel of words appearing on the page", instead of arriving in jerks (spec 23).
- **23 December, director:** the pace is the page's own: about 25 words a second, each fading in over 0.7 seconds, and never more than about 3 seconds behind. The numbers stand in one place, for the owner to try others (spec 23).
- **23 December, owner, after trying it:** "I can still see the fast text streaming under the transparency of the fade effect". The page kept up with the provider, so its stream still showed. Now the page keeps its own pace of 14 words a second, a fade takes 1.6 seconds and starts slowly, and words begin a little unevenly (spec 23). This replaces the numbers above.
- **23 December, owner:** "a bit more magical, like a bit of displacment and floating into place", and 20% slower. Words now float up into their place, 11 in a second, 2 seconds for each (spec 23). This replaces the numbers above.
- **23 December, owner:** no blur or fade, but growing saturation, and a random direction for each word. The owner set all the numbers in a simulator, and what they left at zero is out of the code (spec 23). This replaces the numbers above.
- **23 December, owner:** those numbers belong in a config in the code, with others such as the leaf game's. **Director:** `src/config/` holds what is tuned by eye: the words of a reply, the leaf game, and turning a journal page. The last two kept their numbers. Technical limits stay beside the code they protect.
- **23 December, director:** the page waits up to 40 words for a closing asterisk, not 12. A question of 23 words in italics showed its asterisk first. With a very slow model that is a pause of a few seconds (spec 23).
- **23 December, director:** a table in a reply waits until it is complete, because every cell decides how wide the columns are. The time of a message waits until its last word is there (spec 23).
- **23 December, owner:** private mode also hides the tags on the cards of a month (spec 21). nopy stops fetching for itself: the typefaces become part of the app, and the list of model sizes is fetched only for an online provider (spec 22).
- **23 December, director:** the typefaces come from four npm packages that hold Google's own files, not from copies in the repository, so their versions and licences stay on record. This allows four new dependencies (spec 22).
- **23 December, director:** the line under the message box says "summaries of 30 entries", not "your last 30 entries" as in the approved picture. Only a date, title, mood, tags and summary of each are sent, and entries without insights are passed over (spec 20).
- **23 December, director:** the opening message nopy writes is left out of "no room for the first 2 messages". It is not on the page, so counting it said that the writer's own words were not read when they were (after merging specs 19 and 20).
- **23 December, director:** following a reply now ends. The page used to stop up to 8px short of the end and try again in every frame for as long as the conversation was open. Older than the uplift, found in the walk through the merged page.
- **23 December, director:** when Anthropic refuses a request, only its sentence is shown, not the code around it.
- **23 December, director:** three small differences from the approved picture: the hint in the empty message box is darker, because the pictured one is too faint to read; there is 80px under the last message instead of 64, so its time stands clear of the fade; messages no longer rise into place when a conversation opens (spec 19).
- **23 December, director:** without a provider the companion's page has no card. Every conversation is in the list, and can be read (spec 18).
- **23 December, director:** when the last word was the writer's, because no reply came, the card shows the start of what they said (spec 18).
- **23 December, director:** a name the writer types is marked as theirs in the journal's own file (`namedByWriter`), so nopy never replaces it. A name from before today that is nothing but a tag, such as "<title>", is replaced once by the writer's first words, without an AI request (spec 17).
- **23 December, director:** a block with a bar down its left side keeps that side straight, because rounding bent the bar (spec 17).
- **23 December, director:** the way back from a conversation goes where the writer came from, as everywhere in nopy: "Companion", or "Entry" after "Talk it through" (specs 18 and 19).
- **23 December, director:** updating insights or writing a profile is not shown beside a conversation. Its end still raises a notice (spec 19).
- **23 December, director:** the icons that stayed on four rows at once could not be made to happen in Chromium or in Playwright's WebKit. Instead of guessing at a cause, one piece of state now decides which row shows its menu, so two can never show (spec 18).
- **23 December, owner:** the plan for a quieter companion is approved with four answers: the sidebar and the list leave while talking; Companion opens a page that shows where you left off; surfaces get 3px corners in the whole app; message times show only when pointed at. This replaces two earlier choices: sharp cards, and opening the last conversation at once.
- **23 December, director:** the documents say exactly what leaves the computer, including the three requests nopy makes for itself: typefaces from Google, a public list of model sizes from GitHub, and a provider's own list of models. What the app does was not changed; whether to stop the first two is a question for the owner (spec 14).
- **23 December, director:** in a window under 1024px the Search button on the shelf and a month is an icon, so that the way back stays readable, and the row of months scrolls to the open one (`fix/small-window-month`).
- **23 December, director:** changing journal stops an update of insights. It used to go on sending entries of the journal that was left (`fix/journal-change`).
- **23 December, director:** no page is shown until a journal is open, and a folder that cannot be read is refused before anything is cleared (spec 13).
- **23 December, director:** a finished profile raises a notice. It takes minutes, and there was none before (spec 13).
- **23 December, director:** the welcome text says everything a hosted provider is sent: what is told to the companion, what the companion reads, and the entries insights are updated from (spec 13).
- **23 December, director:** words typed to the companion and not sent stay with their conversation until nopy closes. They are not saved to disk (spec 10).
- **23 December, director:** a failed reply raises a notice only when its conversation is not on the page (spec 10).
- **23 December, director:** opening the companion shows the conversation last written in, and passes over empty ones (spec 10).
- **23 December, director:** nopy opens a journal by itself only when the one it remembers is also the one last used. Changing journal in Settings was never remembered, so opening "the only recent journal" could have opened the wrong one (spec 13).
- **23 December, director:** running work is told once: on the page that owns it, and in the sidebar everywhere else (spec 13).
- **23 December, director:** "Getting full" shows from 80% of the room the companion has for reading (spec 11).
- **23 December, director:** on What nopy reads, buttons replace dragging with the keyboard. Dragging with a mouse stays (spec 11).
- **23 December, director:** "Rebuild all insights" asks first. It says how many entries, where they go, and that the provider charges for it (spec 11).
- **23 December, director:** Cmd+[ and Cmd+] do not turn the page while the cursor is in the title or the text. The arrows in the header and the trackpad still do (spec 09).
- **23 December, director:** "Talk it through" needs some text. A title alone is not enough (spec 09).
- **23 December, director:** the only profile can now be deleted, after a question. The page promises that a profile can be removed at any time, and until now the one in use never could be. While there are others, the one in use still cannot (spec 12).
- **23 December, director:** writing a profile no longer reads new entries on the side. The page says how many need it and links to Insights (spec 12).
- **23 December, owner:** the change to how AI text is shown is built on its own branch from the released version, and merged here too.
- **23 December, director:** a reply that fails keeps the words that had arrived, with the error below them. "Try again" replaces them with the new reply (spec 16).
- **23 December, director:** in private mode the list of all entries hides tags, summaries and details, and a search does not look in them. A mood still shows, as it does on the month cards (spec 08).
- **23 December, director:** the order of the rest is 08 and 16, then 12 and 09, then 10 and 11, then 13, then 14. Settings may only lose its update button once Insights has one.
- **23 December, director:** the streak goes from the Insights page only. Saved profiles still hold the number, and changing what a profile contains is out of scope.
- **23 December, owner:** when an entry is deleted, its text is taken out of its conversations. The conversations stay. Done in `feat/forget-deleted-entries`.
- **23 December, owner:** nothing is pushed for now. Finished pieces are merged locally.
- **23 December, director:** spec 10 split in two. How replies behave comes first (spec 16), how the page looks after (spec 10).
- **23 December, director:** "Revise" on the profile will also read entries that were rewritten since the last one (spec 12).
- **23 December, director:** writing a profile never updates out-of-date insights by itself. The page says how many need it and offers to (spec 12).
- **23 December, director:** from here on, two builders at a time instead of four.
- **23 December, director:** spec 15 added. Cmd+Q ends the app on macOS without a chance to save, which spec 01 could not fix from the page.
- **23 December, director:** notices and running work move into the sidebar when it is open (spec 13), because spec 04's notices push the page down while someone is writing.
- **23 December, director:** a mood the writer cleared stays cleared, and private mode stops a profile being written (both spec 06).
- **23 December, owner:** the plan is approved with three answers: reopen the last journal at launch, keep insight updates manual, regroup the sidebar. Everything else in the review goes ahead.

## Open items

Found and not fixed yet, each with where it will be dealt with.

| Item | Where |
|---|---|
| That a notice is read out once rests on how the page is built. Nobody has listened to it | Owner, with a screen reader |
| "Open Link" in the Mac's own right-click menu has not been tried. It might open a page inside nopy's window | Owner to try |
| A local AI on another computer cannot be reached by the packaged app. Settings says so | Not planned |
| Dark shadows are pure black and most icon lines are 1.8 or 2 wide, against DESIGN.MD. The card for setting up a local AI says "Model name field" for the field called "Main model" | Small, for a later tidy |
| Unused since before the uplift: `Tag.tsx`, `getResolvedModelLabel`, `--sunlight`, `archiveSession`, `updateSessionSummary`, `setModelContextWindowOverride`, `MODEL_NAME_MISMATCH` | Small, for a later tidy |
| Words typed within a few hundredths of a second after pressing New Entry are missed, because the page is not there yet. From 0.06 seconds on every word is kept | Not planned |
| Dragging a card has no automatic test. One drag by touch missed once and then worked 12 times out of 12, and the reason was not found | Owner to try dragging |
| Switching journal while the companion's page is open leaves copies of the old journal's conversations in the app's own storage. They are not shown or saved in the new journal | Not planned |
| If nopy crashes during a reply, up to about 7 seconds of the reply can be lost | Not planned |
| Nothing records that an update was stopped, so a later visit to Insights can only say it "ended early". The count on the button is right | Not planned |
| A very long title shows only its first line in the editor | Not planned |
| The icons that stayed on four rows at once were seen only in the real Mac app, and their cause was not found. The new menu cannot show on two rows | Owner to look |
| Entry cards and the launcher's rows show the browser's blue focus ring, not nopy's amber one | Small, for a later tidy |
| If a local model writes its reasoning into its answer, the first line of that becomes the conversation's name | Small, for a later tidy |
| A file called `2026-12-23-0930.md` without a title inside is called "0930" | Small, for a later tidy |
| A conversation without a name yet is called "New conversation" on the companion's page, also when it is not new | Small, for a later tidy |
| The message box measures its height when its words change, not when the window gets narrower | Small, for a later tidy |
| If deleting an entry's file fails, the entry is gone from the list while its page stays open | Not planned |
| In the real Mac app: the cursor returns to the text after a small panel closes, and the time field fits the calendar | Owner to try |
| Quit from the Dock's menu, logging out and shutting down skip the last save. At most about 3 seconds of typing | Not planned |
| A save that fails while nopy is quitting is not announced, and a later sync may bring back the older text | Not planned |
| A `chat.ndjson` that cannot be read at all loads as empty, and the next save replaces it | Not planned |
| A v0.11 conversation that matched no entry keeps the copy it had in the app's own storage, though not in the journal folder | Not planned |
| Saving an entry in an older nopy drops its fingerprint and the mark that a mood was cleared | Not planned |
| In a reply, a line of dashes directly under a line of text turns that text into a heading after it is on the page. Models hardly ever write this | Not planned |
| The packaged Mac app, real AI replies and a screen reader have not been tried | Owner |

## Shared contracts

Packages rely on these across branches. Changing one means updating this table and every spec that names it.

| Contract | Defined by | Used by |
|---|---|---|
| `entryTitle(entry)` in `src/utils/entryTitle.ts`: the title, or the entry's date when it has none | 01 | all lists, chat, prompts |
| Settings anchors: `/settings#appearance`, `#private-mode`, `#companion-style`, `#provider`, `#journal`, `#insights` | 03 | 10, 11, 12, 13 |
| `<MainHeader width>` and `<PageBody width>` with `"reading"` (720px) or `"wide"` (1000px) | 04 | 08 to 12 |
| `useFold(remembered, remember)` in `src/hooks/useFold.ts`: a side panel that folds in narrow windows without changing the writer's choice | 04 | 10, 13 |
| `useKeyboardShortcut(key, handler, enabled)`: only the top layer hears a key. `keepTabInside` holds Tab in a dialog | 02 | 09, 10, 11 |
| `stopGenerating()` on the profile store | 06 | 12, 13 |
| Text tokens `--forest-text` (05), `--sage-text`, `--bark-text`, `--coral-text`, `--green-text`, `--on-accent`, `--on-danger` | 04 | everything after |
| Size tokens `--text-meta` 12, `--text-label` 13, `--text-ui` 14, `--text-body` 18, `--text-title` 20, `--text-h2` 24, `--text-h1` 32, `--text-display` 44 | 04 | everything after |
| `--radius-surface: 3px` for cards, panels and dialogs | 04, changed by 17 | everything after |
| `isInsightOutdated(entry)` and `needsInsight(entry)` in `services/entryRecords.ts` | 06 | 08, 09, 11, 12 |
| `conversationForEntry(sessions, entryId)` and `openConversationForEntry(entry)` | 07 | 09, 10 |
| Opening the companion from an entry: `navigate('/chat', { state: { talkAbout: entryId } })` | 07 | 09, 10 |
| The list view lives at `/journal/list`; `/index` redirects to it | 08 | 09, 11, 12, 13 |
| `plainText(markdown, length)` in `src/utils/plainText.ts`: the start of an entry as plain words | 08 | 10 |
| `renderMarkdown(text)` in `src/utils/renderMarkdown.ts`: the only way text becomes HTML. A new outside address must be added to `connect-src` in `tauri.conf.json` | `fix/render-ai-text` | everything after |
| `Popover` in `components/ui/`: a small panel from a button that stays in the window, takes Escape, and gives focus back | 09 | 10, 11, 13 |
| `entryRun`, `runEntry` and `stopEntry` on the indexing store: updating one entry | 09 | 13 |
| `buildSystemPrompt()` in `services/contextAssembler.ts`: the prompt, and which chosen items had room. The line under the message box and What nopy reads both ask it, so neither can disagree with what is sent | 10, 11 | everything after |
| `conversationTitle(title)` in `src/utils/conversationTitle.ts`: a conversation's name as shown, without a leading date | 10 | 13 |
| `textDestination(provider, address)` in `src/services/textDestination.ts`: who receives the text, or null for this computer | 11, moved by 20 | 13, 20 |
| `RunButton` (start, then Stop while it runs) and `SteadyLabel` (a button that keeps its width) in `components/ui/` | 12 | 09, 11, 13 |
| `ending` on the profile store: the run is over and only its last words are on screen | 12 | 13 |
| `startReply(sessionId, question?)` returns a `Reply`; `needsReply(session)` says when to offer "Try again"; a message's `unfinished` and `error` | 16 | 10 |
| `startRequest(sessionId)` for any other request about a conversation, so private mode can stop it | 16 | 10 |
| `entryInWords(entry, now)` in `src/utils/entryTitle.ts`: how a sentence speaks of an entry, "Tuesday's entry" when it has no title of its own | 17 | 19, 20 |
| `/chat` is the companion's page and `/chat/:id` one conversation, on one route so the page stays mounted between them | 18 | 19, 20 |
| `ConversationMenu` in `components/chat/`: rename and delete, for a row and for a conversation's own page | 18 | 19 |
| `src/utils/dayInWords.ts`: "this afternoon", "Yesterday", "17 December" | 18 | 19 |
| `src/fonts.css`: the typefaces, in Google's order and weights. `ensure()` in `modelCatalogStore` alone decides whether the list of model sizes may be fetched | 22 | everything after |
| `isOpeningByNopy(session)` in `services/conversationLinks.ts`: the first message is the one nopy wrote. It is saved and sent, never shown or quoted | 19 | 20 |
| `Sidebar` with `away`: the notices stay on the page, everything else of the sidebar leaves it | 19 | everything after |

## One name for each thing

| Use | Instead of |
|---|---|
| Shelf (the journal's years only) | Shelf in Context |
| All entries | Index, when it means the list |
| Update insights (Insights page); Rebuild all insights (Settings) | Index, Re-index, Update Index, Re-index Un-indexed, Force Update Index |
| Conversation | Chat, Session |
| Companion (the area) | Chat, in the sidebar |
| What nopy reads | Context, Shelf |
| Talk it through | Start Session |
| Entries to include | Scope |
| Revise, Start fresh | Build: Incremental, Full |
| Plenty of room, with the number on hover | ~150 tok |

These are names on screen. File names, store names and fields in the journal's own files keep the words they have, so existing journals keep working.

## Working agreement

- Branch from the current `ui-uplift`. Commit in Conventional Commits style.
- For a bug, commit the failing test first and the fix after it.
- Tests follow what a person does: clear input, clear result, and a docstring a new developer can read alone. Prefer a few journeys over a matrix of edge cases.
- Keep to the files a spec owns. If something outside them is wrong, write it down in the hand-over rather than fixing it.
- Before merging: `npx vitest run` with `NODE_OPTIONS=--no-experimental-webstorage`, `npx tsc -b --noEmit`, `npx eslint src`, and a look at the page at 1200 × 800 and 800 × 600 in both themes.
- Architecture docs change in the same commit as the behaviour they describe.

## Out of scope

Automatic insight updates, new AI features, a mobile app, and changes to what the indexer extracts.
