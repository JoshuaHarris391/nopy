# 19 The quiet room

**Status:** not started. **Wave 6**, branch `feat/quiet-room`. Needs 17 and 18 merged. Built beside spec 20, which owns the line that says what the companion reads.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. The app steps away | [ ] | |
| 2. The top of a conversation | [ ] | |
| 3. The words and the message box | [ ] | |
| Docs updated | [ ] | with each step |
| Hand-over written | [ ] | |

## Why

The owner (23 December): "I want the user to feel that focus and intimate feeling when talking with the companion, I don't want them to feel the saas ui fatigue in a safe vulnerable space for deep conversation."

Counted at 1200 by 800 before this work, the conversation had 55% of the window's width, beside 27 things to press and 11 dividing lines. Three versions were shown, and the owner chose the quietest: **only the conversation, and one way back**. They also chose that **message times show only when you point at a message**.

Judge every choice here by one question: does it take something away from around the words?

## Read first

- `docs/design/DESIGN.MD`: principles, 5.2, 6 and 7. "Presence over productivity", hairlines only, one ambient motion, nothing twee.
- `src/app/AppShell.tsx`, `src/components/sidebar/Sidebar.tsx`, `src/app/NoticeStack.tsx`, and `.sidebar`, `.notice-*`, `.app-main` in `src/index.css`. The notices live inside the sidebar's box, which must stay in the document at every width.
- `src/components/chat/`: the conversation's page as spec 18 left it, `ChatMessageList.tsx`, `ChatMessage.tsx`, `ChatInput.tsx`, `useChatScroll.ts`.
- `src/services/conversationLinks.ts`: `talkAboutMessage`, `titleFromFirstMessage`.
- `src/utils/dayInWords.ts` (18) and `entryInWords` in `src/utils/entryTitle.ts` (17).

## Behaviour

### 1. The app steps away

- On `/chat/:id` the sidebar and the bottom bar are gone, at every width, and out of reach of Tab and of screen readers. The page has the whole window. On every other page they are as before, with the writer's choice of folded or open untouched.
- Leaving and coming back does not slide or squeeze anything: the words do not wrap again while something else animates.
- Notices still show, as in a window without a sidebar: at the top right, and announced once. The regions they are announced in stay in the document.
- Work under way (updating insights, writing a profile) is not shown here. Its own page and the sidebar have it, one press away. When it ends, its notice shows as anywhere else.
- Focus: arriving puts the cursor in the message box, as today. Leaving puts focus somewhere that exists.

### 2. The top of a conversation

- A bar 64px high, without a line under it and without a title in it. On the left the way back in words, an arrow and the page it goes to: "Companion", or "Entry" when the writer came from one. `--font-ui`, `--text-ui`, `--sage-text`. On the right the "…" menu from spec 18. 28px from the window's edges, 20px in a narrow one.
- The menu has, above "Rename" and "Delete", what used to be in the header, as plain words: "10 messages", and when token usage is turned on in Settings, what it says today with its explanation. After "Delete" the writer is on the companion's page, and Back does not lead to the deleted conversation.
- "Rename" edits the name in its place at the top of the conversation, and scrolls there if needed.
- The conversation's name is the first thing in the page that scrolls, like a title in a notebook, and scrolls away with it: `h1` or the level that fits, `--font-display`, `--text-h2`, 600. Under it one line in `--text-label`, `--sage-text`: "This afternoon, about Tuesday's entry". It is when the conversation began, and the entry in words, underlined, which opens the entry.
  - No entry: only the time.
  - A deleted entry: "about an entry that was deleted", not a link.
  - An older conversation about an entry nopy could not match: "about" and the name it has, not a link.
- The companion's page (`whereLeftOff.ts`) follows the same rule. When the opening message is all there is, because no reply came, its card does not show "Let's talk about ..." as something the writer said. It shows no quote.
- A conversation without a name yet shows no title, only the time. The place for the name is kept, so nothing moves when it arrives. A screen reader is told "New conversation".
- The opening message nopy writes for the writer ("Let's talk about ...") is not shown when the line above says the same. **It is still saved and still sent, exactly as before.** The count in the menu counts what is saved. A writer who typed those words themselves in a conversation without an entry sees them.
  - While the first reply is on its way, the typing dots stand alone under the title.
  - If that reply fails or never came, what is said must make sense without the hidden message: "The companion didn't answer." and "Try again".

### 3. The words and the message box

- One column, `min(720px, 100% - 40px)`, for the title, the messages and the message box. The companion's words and the title are set in by 24px, so that they line up with the writer's words inside their paper.
- The writer's messages: Warm Cream, `--radius-surface`, padding 16px 24px. The companion's: no box, as now. 30px between them.
- The message box is the same paper: Warm Cream, `--radius-surface`, padding 18px 24px, at least 72px high, no line above it. The words in it are set exactly as they will be once sent. The placeholder is readable on that paper in both themes (4.5 to 1). It still grows to 30% of the window's height and then scrolls. The send arrow stays inside it at the right, shown when there is something to send.
- The box stands 22px from the bottom of the window. Spec 20 puts one line of words between the two.
- Replies fade out over the last 56px above the box, instead of being cut by it. The end of the last message rests clear of the fade. Under the top bar there is a fade of 44px, only once the page is scrolled: at the top, the title is not faded. The fades catch no presses, do not cover the scrollbar, and follow the theme.
- Times are not shown until a message is pointed at, or tapped on touch. The place is kept, so nothing moves. Today's messages say "3:42 pm", older ones the day too: "Yesterday, 3:42 pm", "12 December, 3:42 pm". Screen readers can always read them. As with the menu in spec 18, one piece of state holds the message pointed at, so at most one time can show.
- "Try again", errors and "This reply was cut short." line up with the companion's words.
- No provider: the setup line stands where the message box was, without the line above it.
- All of this holds at 800 by 600 and below 768px without a layout of its own.

## Settled

- The quiet room, version 3 of the three shown, and times on pointing. Owner, 23 December.
- The way back goes where the writer came from, as everywhere in nopy. Director, 23 December.
- What is sent does not change. `useChatSend.ts`, `companionPrompt.ts`, `contextAssembler.ts` and `conversationLinks.ts` keep what they do. The tests on what a request contains must pass untouched.
- Only the cursor moves by itself.

## Out of scope

What the companion reads and how it is said (20), the companion's page (18), colours, sizes outside these, a stop button for a reply, other pages without a sidebar.

## Files

Spec 18 left both addresses in `ChatView.tsx`. The conversation's page is worth a component of its own. Its parts to reuse: `ConversationMenu`, `RenameField`, `useOpenConversation`, `useShownRow` and `dayInWords.ts`.

Owns the conversation's page in `src/components/chat/` except `ReadingStrip.tsx`, `AppShell.tsx`, `Sidebar.tsx` and `BottomNav.tsx`, and the styles for these in `index.css` except `.reading-strip*`. Spec 20 moves the strip out from under the header. Until it lands, leave the strip where it is and working.

## Tests

- Open a conversation: no sidebar or bottom bar can be found, and there is one way back. Go back: the sidebar is as it was, folded or open.
- An error raised while a conversation shows is announced once, before, during and after the change of page.
- "Talk it through": the page has the entry's words in its line and a link to it, and no "Let's talk about". The request that is sent still has it.
- That first reply fails: the page says so in words that stand alone, and "Try again" sends the opening message once.
- Point at a message: its time shows and no other. A screen reader finds all of them.
- Rename and delete from inside a conversation.

## Done when

A person looking at the page sees their words, the companion's words, and a place to write. Compare it with the mock-up in your task, at 1200 by 800 and 800 by 600, in both themes.
