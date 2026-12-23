# 25 A page of conversations, and a calmer look inside one

**Status:** being built. **Wave 9**, branch `feat/conversations`.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. Inside a conversation: the box, sent words, larger replies | [ ] | |
| 2. The list: what the writer last said, order, groups | [ ] | |
| 3. The page: title, the box that starts a conversation | [ ] | |

Each step stands alone: everything works and is tested after it.

## Why

The owner, 23 December, about the companion's page: it "looks a little un intuitive, like I can't tell immediately what it is, it does not look like an obvious chat history, and the header card at the top does not even look like my most recent chat".

The order was right and the look was not. The card shows the companion's words on the paper that holds the writer's words everywhere else, quotes one line from the end of a reply, and takes the newest conversation out of the list. Nothing on the page says "conversations". And under the text in the message box there is more room than above it.

After this, the page says what it is, asks the writer in, and lists every conversation by something the writer said.

## Read first

- `src/components/chat/`: `CompanionPage.tsx`, `ChatView.tsx`, `ConversationPage.tsx`, `ChatInput.tsx`, `ReadingLine.tsx`, `CompanionSetup.tsx`, `whereLeftOff.ts`, `useShownRow.ts`, `useArrival.ts` (how a conversation about an entry is opened and gets its first message), `useChatSend.ts`
- `src/stores/chatStore.ts`: `toMeta`, `startConversation`, `readSessionList`, `replaceEmptyNames`, `drafts`
- `.conversation-*`, `.message*`, `.companion-words`, `.writer-words` and `.chat-message-content` in `src/index.css`
- `docs/design/DESIGN.MD` 4.4, 5.2, 5.3, 6.1, 6.6 and 11.1
- The hand-overs of [18](18-past-conversations.md), [19](19-quiet-room.md), [20](20-reading-line.md) and [24](24-one-scroll.md)

The pictures named in your task are what the owner approved. Match them; where they and this text differ, this text wins.

## Behaviour

### 1. Inside a conversation

**The message box** is a rounded rectangle: 18px corners, a one-pixel line in Stone drawn inside the edge, and a soft shadow (`0 2px 8px var(--shadow-warm)`). With one line in it, it is 62px high, and the text is exactly in the middle: 16px above the line and 16px below it. Today that is 18 and 23.4. Text while writing stays 18px at full ink.

**The send button** is a filled circle of 42px in Forest with the arrow in `--on-accent`, 10px from the right and from the bottom. It is there only when there is something to send, as today. Words never run under it. A long message still scrolls inside the box: its scrollbar stays clear of the button and of the round corners.

**What the writer has sent** stays on Warm Cream, now with the same 18px corners. The text is 16px with a line height of 1.7, padding 15px 24px, and quieter than the companion's: Manuscript mixed with Parchment, 78% in light mode and 72% in dark. That is about 5.2 to 1 on Warm Cream in light mode and 5.4 in dark, so it can be read. It is as wide as the column, as today.

**The companion's words** in a conversation are 19px, one more than today. A heading in a reply is never smaller than the text around it.

Give these numbers names in `src/index.css`: `--text-reply: 19px`, `--text-said: 16px`, `--said-ink`, `--radius-words: 18px`. `styleScan.test.ts` and `contrast.test.ts` guard sizes and colours: add the new pair to the second.

Everything in spec 24 stays true: one scroll, the reply's first line in the same place, no movement after it.

### 2. The list

**One list**, newest first, with nothing taken out of it. The card is gone.

**Groups** are "Today", "Yesterday", and then months as now ("December", "November 2025").

**A row** has the conversation's name and, at the right, when: the time under Today and Yesterday ("8:42 pm"), the weekday and day under a month ("Mon 21"). Below it, on one line that is cut off with an ellipsis, what the writer last said: "You: Six hours again. Better than four." That line is 16px, in the quieter ink of sent words.

- What the writer said is shown as plain words: no formatting marks, no tags, line breaks as spaces. It is text and never markup, whatever is in it.
- The opening message that nopy writes about an entry was not said by the writer. A conversation in which the writer has said nothing yet shows what it is about instead, in the words the conversation itself uses under its title: "About your entry of 22 December", "About an entry that was deleted". Share that code with `ConversationHead`, do not copy it.
- When neither is known, the line keeps its height, so rows never change size.

**The order and the time go by when the writer last wrote.** Today they go by `updatedAt`, which also changes when a reply ends. A conversation left while its reply was arriving can jump above a newer one. A conversation without words from the writer goes by `updatedAt`.

**Where it comes from.** The saved list (`ChatSessionMeta`) gets what the writer last said and when, cut to about 160 characters at a word. It takes the place of `lastMessagePreview`, which nothing reads. Lists saved by earlier versions do not have it: read those conversations once, after the list is on the page, and save the result, the way `linkConversations` and `replaceEmptyNames` do it. A conversation that changes meanwhile must not lose its newer words, and a change of journal stops it. `updatedAt` and the conversation files do not change.

**Pointing at a row** puts Warm Cream behind it, 24px wider than the column on both sides, with `--radius-words` corners. The names stay in line with the page's title. The "…" menu shows as today, inside that paper, to the right of the time, so the times stay in line with the column. Where there is no pointer it always shows. In a window below 640px the row makes room, as now.

Opening, renaming, deleting with its question, the focus after each of them, and the remembered scroll position stay as they are.

### 3. The page

- **The title is "Conversations".** So is every way back to it ("Back to Conversations"). The sidebar still says "Companion".
- **First a box to write in,** then the list. It is the same box as in a conversation, with round ends: 31px corners, so that one line makes a bubble, and more lines make a rounded rectangle. Its text starts in line with the page's title and the names in the list. The box itself is 24px wider on both sides.
- **Enter or the button starts a new conversation** with those words, and the writer is in it, with the message on the page and a reply on its way. It goes through `startConversation`, so an empty conversation is used again. Pressing Enter twice starts one conversation and sends one message. If it cannot be started, the words stay in the box.
- **Words that were not sent** stay in this box when the writer goes elsewhere, until nopy closes, like those in a conversation. They are never moved into a conversation, and the other way round.
- **Under the box** is the same line as in a conversation: what goes with the words, and who receives them. It is true for a conversation that does not exist yet: no entry, nothing left out. Its panel says nothing about "This conversation".
- **The "New conversation" button is gone,** in the header and on the empty page. So is "What nopy reads" in the header, because the line under the box leads there. Without a provider that line is not there, so then the link stays in the header.
- **Arriving on the page puts the cursor in the box,** without scrolling. Coming back from a conversation still puts the focus on that conversation's row.
- **Nothing yet:** the box, and under it in plain words that the companion replies to what you write, and that conversations will be listed here.
- **Without a provider:** `CompanionSetup` is where the box would be, as today, with the list under it.
- Opening the page still sends nothing and changes nothing.

**New names are plainer.** The request for a name also asks not to use words such as journal, entry, reflection, check-in or conversation, because every conversation is one of those. Names that exist stay as they are.

## Settled

Owner, 23 December: the title; the box first; a bubble there and a rounded rectangle in a conversation; the text in the middle; rows with the writer's last words; sent words dimmer than the companion's and in a rounded box; replies one size larger.

Director, 23 December, and the owner may overrule: the order goes by when the writer last wrote; the same send button in both places; "What nopy reads" leaves the header when the line under the box is there.

Not to be changed: what is sent to a provider and when, private mode, `renderMarkdown` and its tests, `src/config/`, the words of the setup page.

## Out of scope

Searching conversations, pinning them, showing the companion's words in the list, the text size of an entry, of the profile or of Insights.

## Files

`src/components/chat/*`, `src/stores/chatStore.ts`, `src/types/chat.ts`, `src/services/routeLabels.ts`, `src/services/conversationLinks.ts` or a new small service, `src/utils/dayInWords.ts`, the chat rules and the new tokens in `src/index.css`, and the tests of all these.

Remove what nothing uses afterwards: `LeftOff`, `useLastWords`, `lastQuestion` and its sentence splitting, `lastMessagePreview`. Rename a file when its name is no longer true.

Docs in the same commits: `docs/design/DESIGN.MD` (4.4 contrast table, 5.2, 5.3, 6.1 with the reason for a third radius and where it may be used, 6.6, 11.1), `docs/architecture/components.md`, `docs/architecture/state-management.md` if it describes the list, and the line about `/chat` in the root `README.md`. Not `README.md` in this folder and not the dev log.

## Tests

Many existing tests press "New conversation", look for the heading "Companion", or go by the card. Their promises stay; how they get to a conversation changes, preferably in their shared helpers. For the hand-over, list each test whose expectation changed.

Two need care:

- "shows what a reply says as plain words, never as part of the page" guards against text that becomes markup. The page no longer shows replies, so it now has to guard what the writer said, with the same hostile text.
- `aiTextRender.test.tsx`, `privateMode.test.tsx`, `stopSending.test.tsx` and `noRequestsOfItsOwn.test.tsx` are safeguards. Only names of buttons and headings may change in them.

New ones, as someone would live them:

- Two conversations, one left while its reply was arriving, and then written in the other: the list has them in the order of writing, each with the writer's own last words.
- A list saved by an earlier version gets its lines after opening, and they are there at once the next time.
- Write in the box and press Enter twice: one conversation, one message, and the reply arrives in it. Going back shows it first in the list, under Today.
- Words left in the box are still there after visiting another page, and are not in the conversation that was opened meanwhile.
- A conversation about an entry in which only nopy has written shows what it is about.

## Check by looking

In WebKit and Chromium, 1200 x 800 and 800 x 600, dark and light:

- the page with many conversations, with none, without a provider; a row pointed at, its menu open, a row being renamed; a very long name and a very long message; the box empty, with one line, several lines and more than fit
- a conversation next to the approved picture, and a long message in its box
- the text in the middle of both boxes, measured: equal room above and below the line
- names, the text in the box and the page's title start at the same pixel; times end where the column ends
- the scroll of spec 24, with its script: still one run, and the first line where it was

## Done when

Someone who opens the page for the first time knows at once that these are their conversations and that they can start writing. Someone in a conversation reads the companion's words first, and their own when they look for them.

## Hand-over

