# 18 A page for past conversations

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 5**, branch `feat/past-conversations`. Built beside spec 17, which owns names and corners. Specs 19 and 20 build on this one.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. Each conversation has its own address | [x] | 2e46433 |
| 2. The companion's page | [x] | a635995, 2e46433 |
| 3. One menu for each conversation, and the old list goes | [x] | 2e46433 |
| Docs updated | [x] | 2e46433 |
| Hand-over written | [x] | |

## Why

The owner, after using the companion for real (23 December): "conversations heading looks strange size and position, the chat extra hide show bar looks strange as well ... this just looks a bit messy, I want the user to feel that focus and intimate feeling when talking with the companion, I don't want them to feel the saas ui fatigue in a safe vulnerable space for deep conversation."

The heading and the strip exist only because the list shares the page with the conversation. The owner agreed to give past conversations a page of their own, and that pressing Companion opens that page, showing where they left off, instead of going straight into the last conversation (23 December). The cost, which was put to them: changing conversation takes two presses instead of one.

This spec makes the two pages. Spec 19 then empties the page of a conversation, and spec 20 replaces the reading strip. Here the conversation itself keeps its header, strip and message box as they are, without the list beside it.

## Read first

- [07-conversation-links.md](07-conversation-links.md), [10-companion.md](10-companion.md) and the hand-over of [16-replies.md](16-replies.md).
- `docs/architecture/components.md`, "The companion", and `state-management.md`, `chatStore` and `pendingEntryStore`.
- `src/components/chat/ChatView.tsx`, `useArrival.ts`, `useChatSend.ts`, `ChatSessionPanel.tsx`, `ChatSessionList.tsx`, `CompanionSetup.tsx`.
- `src/stores/navigationStore.ts`, `src/services/routeLabels.ts`, `src/components/ui/MainHeader.tsx`: how the back arrow knows where it goes.
- `src/components/journal/books/BookView.tsx`, for a page with an optional part in its address.

## Behaviour

### 1. Each conversation has its own address

- `/chat` is the companion's page, `/chat/:id` is one conversation. Use one route with an optional part (`chat/:conversationId?`), so the page stays mounted between the two. That way the sending code, the local models and the arrival logic live on while the writer moves between them.
- `/chat/:id` shows that conversation and never another one, not even for a moment while it loads. An address with no conversation behind it (deleted, or from another journal) goes to `/chat` and leaves nothing to come Back to.
- Back works as everywhere in nopy: the arrow returns to where the writer came from and names it. From the companion's page that is "Companion", from an entry "Entry". When there is nothing to go back to, a conversation still has the arrow, to the companion's page.
- `labelForPath('/chat/<id>')` is "Conversation". The sidebar marks Companion on both.
- What nopy reads goes back to the conversation when that is where the writer came from. Today it looks for exactly `/chat` (`ContextView.tsx`).
- "Talk it through" on an entry goes to its conversation, new or old, with nothing in between to come Back to. Everything spec 07 and 10 promise about that stays true: it is started once, the opening message is sent once, and only because the writer asked.
- After "Set up the companion" an entry that waited still starts its conversation when the writer comes to the companion.
- Unsent words stay with their conversation. A reply keeps arriving after the writer leaves for the companion's page or anywhere else.

### 2. The companion's page

`MainHeader` and `PageBody`, `reading` width, titled "Companion". On the right a quiet "What nopy reads" link and the "New conversation" button.

**Where you left off.** A card on Warm Cream, corner `--radius-surface`, padding 28px 32px, no border:
- a line in `--text-label`, `--sage-text`: "Where you left off, this afternoon";
- the conversation's name, `--font-display`, `--text-h2`, 600;
- the last thing the companion asked, in `--font-agent` italic, `--text-body`, in curly quotes: `“Do you know what you were waiting for?”`;
- "Continue", a secondary button.

It is the conversation last written in, as `openMostRecent` chose it, passing over empty ones. The question is the last sentence that ends in a question mark in the companion's last reply. If that reply asks nothing, its last sentence. Cut at a word at about 160 characters. Without the marks of Markdown, and as plain text, never as HTML. If the writer had the last word, because no reply came, show the start of what they said instead, in the writer's face (`--font-body`, not italic). This makes no AI call and changes nothing that is saved.

**Past conversations**, under it, newest first, grouped by month:
- the month in `--text-label`, `--sage-text`: "December", with the year when it is not this one: "December 2025". A heading for screen readers, `h3` or the level that fits;
- a row for each: the name on the left in `--font-display`, 500, `--text-body`; the day on the right in `--text-label`, `--sage-text`: "Today", "Yesterday", or "17 December". No counts, no lines between rows, no boxes;
- the whole row opens the conversation. A long name is cut with an ellipsis and never pushes the day away;
- the conversation on the card is not repeated in the list. One nobody has written in is not listed.

**The other states**
- Still loading: nothing, not a flash of the empty state.
- No conversations: the empty state of today ("Start a conversation").
- No provider: the setup words of today take the place of the card, with "Back to the entry" when an entry waits. "New conversation" is not there. Conversations are all listed below and can be read.

**New conversation** opens an empty one, using `startConversation`, so there is still only ever one empty conversation.

The page scrolls, and coming Back finds it where it was (`useRememberedScroll`).

"This afternoon": today by part of day (this morning until noon, this afternoon until five, this evening after), then "yesterday", "on Tuesday" up to six days back, "on 12 December", with the year when it is not this one. Put the words about days in `src/utils/dayInWords.ts`. Spec 19 uses them too, so export what makes sense on its own: the moment ("this afternoon") and the day ("Yesterday", "17 December").

### 3. One menu for each conversation

- Each row, and the card, has one "…" button, named "Options for <name>". It opens a small panel (`Popover`) with "Rename" and "Delete". These replace the pencil and the bin.
- In the owner's real app the old icons stayed on four rows at once. The cause was not found, and it does not happen in Chromium or in Playwright's WebKit. So make it impossible: one piece of state holds the row being pointed at or reached with the keyboard, and only that row shows its button, at once and without a fade. Do not use `:hover` or `:has(:focus-visible)` to show it. For screen readers the button is always there. On touch, where nothing is pointed at, every row shows it.
- While a row's panel is open its button stays visible.
- Rename turns the name into a field in its place, with Enter to save, Escape to cancel, and a press elsewhere to save, as today. Everything in `ChatSessionList.tsx` that guards this stays true: a generated name arriving meanwhile does not win, Enter does not open the row, focus returns to the row.
- Delete asks first, as today, and moves focus to a neighbour. If the conversation on the card is deleted, the next one takes its place.
- Build the menu as a component of its own (`ConversationMenu.tsx`): spec 19 puts the same one on the conversation's page.

Then `ChatSessionPanel.tsx`, `ChatSessionList.tsx`, `.chat-list*`, the setting `sessionPanelCollapsed` and its setter go. A settings file that still has the field loads as before.

## Settled

- Pressing Companion opens this page. Owner, 23 December.
- Two presses to change conversation is accepted. Owner, 23 December.
- Nothing is sent by opening either page. The one exception is the entry the writer asked to talk about.
- Private mode hides both pages (`PrivateModeGuard`).
- Text becomes HTML only through `renderMarkdown`. The question on the card is plain text. The tests of `renderMarkdown` are security tests.

## Out of scope

The look of a conversation's own page beyond taking the list away (19), the reading strip (20), corners and how names are cleaned (17), searching conversations, archiving, and any change to a prompt.

## Files

Owns `ChatView.tsx`, `useArrival.ts`, `ChatSessionPanel.tsx`, `ChatSessionList.tsx`, `CompanionSetup.tsx`, the new page and its parts in `src/components/chat/`, the `/chat` lines in `App.tsx`, `routeLabels.ts` and `ContextView.tsx`, `.chat-list*` in `index.css`, `src/utils/dayInWords.ts`, and `sessionPanelCollapsed`. Spec 17 is building at the same time and owns `conversationTitle.ts`, `entryTitle.ts`, `ReadingStrip.tsx`, the naming part of `useChatSend.ts`, `readSessionList` in `chatStore.ts` and `--radius-surface`: do not touch those.

`openMostRecent` can go if nothing uses it. Keep its rule for which conversation counts as the last one.

## Tests

- Press Companion with three conversations: the page names the newest, shows its last question, and lists the other two by month. Nothing is saved or sent. Continue opens it with the cursor in the message box.
- Open a conversation, press Back, open another: each shows its own words. Unsent words are still in each.
- From an entry, "Talk it through": the conversation shows, one opening message is sent, and Back returns to the entry.
- An address with no conversation behind it shows the companion's page.
- No provider: setup words, and an old conversation still opens.
- Rename and delete from the menu, with the keyboard, covering what `conversationList.test.tsx` covers now.
- What a reply's last question is: one question, several, none, one inside a list, a reply cut short.

The tests in `companion.test.tsx`, `conversationList.test.tsx`, `conversationLinks.test.tsx`, `journalToChat.test.tsx` and `replies.test.tsx` describe promises. How a test gets to a conversation may change. What it promises may not, except: "opens the conversation last written in" becomes the page above, and the list in a narrow window is gone with the list. Name every changed expectation in the hand-over.

## Done when

Pressing Companion greets the writer with their own unfinished thought, and no list sits beside a conversation at any width.

## Hand-over

### For spec 19

- `ConversationMenu` takes `title`, `onRename` and `onDelete`, and asks before deleting. `RenameField` takes the font of the name it stands in for through `style`.
- `useOpenConversation(id)` is the conversation at the address, or null. When it is deleted on its own page, the page becomes `/chat` without an arrow. This already works and has a test.
- `momentInWords()` gives "this afternoon" and `dayInWords()` gives "Yesterday" or "17 December".
- The conversation's way back is `back` in `ChatView`, given only when there is nothing to go back to.

### Choices made where the spec was silent

- The "…" of a row hangs in the right gutter, like the back arrow in the left one, so the days line up with the card. Under 640px there is no room there, and rows are 36px narrower.
- The writer's own last words are in curly quotes too.
- A reply that is still arriving does not count on the card: the writer's words show until it is finished.
- A reply that was cut short and asked nothing shows its unfinished last sentence as it is.
- "Dr." and similar titles do not end a sentence.
- With only an empty conversation, the page shows the empty state. "New conversation" opens that one, with any unsent words.
- Without a provider there is no card, and the last conversation is the first in the list.
- "What nopy reads" is in the header, so it is no longer repeated in the empty state and the setup words. It has no underline there.
- After the way back, focus is on the button of the conversation the writer was in. A conversation opened without a provider has no message box, so the conversation itself gets focus.
- An entry that waits for a provider starts its conversation only from the companion's page. It does not take the place of another conversation that is open.
- Leaving while an entry's conversation is being made does not bring the writer back to it. The message they asked for is still sent, as before. Private mode stops it.
- "What nopy reads" names its arrow "Back to the conversation" when it leads to one.
- An old settings file keeps its unused `sessionPanelCollapsed`. Nothing reads it, and there is no migration step.

### Tests whose expectation changed

- `companion.test.tsx`: "opens the conversation last written in" is now "shows where the writer left off and the rest by month". It still checks that nothing is sent or changed. "The list of conversations in a narrow window" is gone with the list.
- `conversationList.test.tsx`: Rename and Delete are chosen from the menu, and Cancel returns focus to the menu's button instead of the bin. The conversations in it now hold a message, because empty ones are not listed.
- `conversationLinks.test.tsx`: after the second visit to `/chat` the reply is found on the card, in quotes. It was found in the conversation, which no longer opens by itself. The number of requests is checked as before.
- `quietEditor.test.tsx`: the address after "Talk it through" is `/chat/<id>`, not `/chat`.
- `settingsStore.test.ts`: the removed setting is gone from the lists. The old files used in the migration tests still have it.
- `replies.test.tsx`, `journalToChat.test.tsx`, `chatStreamRender.test.tsx`, `whatNopyReads.test.tsx`: only how they reach a conversation.

### Checks

- Whole suite in two halves: 681 passed in 92 files (311 and 370). Type check and lint: no problems.
- Looked at in Chromium at 1200 x 800 and 800 x 600 in light and dark, without a provider, and at 600 wide. In WebKit at 1200 light and 800 dark. The page matches the mock-up, apart from the "What nopy reads" link that this spec adds.
- With the keyboard only, in Chromium: Continue, back, menu, rename, cancel and confirm deleting. Focus was somewhere sensible after each.
- In Chromium and WebKit: one menu shown at a time, the scroll position after coming back, from an entry to its conversation and back without the companion's page showing on the way, and to What nopy reads and back.

Not tried: the packaged Mac app, a real provider, a touch screen, a screen reader, the keyboard in WebKit. The way back from What nopy reads to a conversation, and the name "Conversation" for its address, have no automatic test.

### Found and not fixed

- `useChatSend` still returns `generatingTitleId`, which only the old list used. That part belongs to spec 17.
- The pages for an entry (`EntryMenu`) and a conversation (`ConversationMenu`) each have their own small menu row.
