# 24 One scroll for a reply

**Status:** built, not merged. **Wave 9**, branch `feat/one-scroll`.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. One scroll instead of following every line | [x] | 5538d83 |
| 2. Room under a reply, and what comes after it | [x] | d28c162 |
| Docs updated | [x] | d28c162 |
| Hand-over written | [x] | this one |

## Why

The owner, 23 December: "as soon as it start to run off the bottom of the page, usually it bumps the scroll the same amount as the new text comming in. I want a new mechanism, where once the text gets the bottom of the page and goes off, it does one large smooth scroll pushing the start of the output text in the latest message to the top of the view."

Today the page moves by a line for every new line, so nobody can read while the words come up. After this, the page moves once, and then the reply writes itself down a page that lies still.

## Read first

- `src/components/chat/useChatScroll.ts`: all scrolling of a conversation. `ConversationPage.tsx`, `ChatMessageList.tsx` and `ChatView.tsx` use it.
- "A reply that arrives" in `docs/architecture/components.md`, and `ArrivingWords.tsx`, `inkPage.ts`, `inkPace.ts`. Words come up later than they arrive, and go on for seconds after `message.streaming` has become false. What counts here is what is on the page.
- `.conversation-*` and `.message` in `src/index.css`: the words fade out under the bar (44px at the top) and above the message box (56px at the bottom), and there is 80px under the last message.
- The hand-over of [19-quiet-room.md](19-quiet-room.md), on how the page keeps its place.
- Section 7 of `docs/design/DESIGN.MD`, on motion.

## Behaviour

### 1. The one scroll

- While a reply fits, the page does not move.
- When a new line of the reply would come under the fade at the bottom, the page makes one scroll: the first line of the reply goes to the top of the view, just clear of the fade there. It gathers speed, travels, and slows down. About 1.1 seconds, however far it is.
- Then the page lies still and the words go on filling it. It does not move again for this reply, also when the reply is longer than the view. Words come up about three times as fast as people read, so a second scroll would take away what has not been read yet. The writer scrolls on when they are ready.
- Words that are on their way into place keep doing that while the page travels. No word starts again, blinks or changes.
- The scroll only goes down. When the beginning of the reply is at the top already or above it, nothing moves.
- The numbers that are tuned by eye (how long it takes, its easing, how far the first line stays from the top) go into `src/config/replyScroll.ts`, in the manner of `wordAnimation.ts` and `pageTurn.ts` beside it. The owner will try others.

### 2. The writer's hand always wins

- It only happens to somebody who is watching the end: the last line was in view, and growing took it out of view. Somebody who scrolled up to read stays where they are.
- Any scrolling by the writer (wheel, trackpad, touch, keys, the scrollbar) stops a scroll that is under way, at once and where it is. The page does not start another one for this reply.

### 3. Room under the reply

- The beginning of a reply can only reach the top if there is a view's height below it, so room is kept under the reply for as long as it is needed. It appears without anything moving, and is empty paper.
- When the reply is finished and short, that room stays. Nothing moves when a reply ends, when its last word has settled, or when the window is only looked at.
- "The end" of a conversation is now the end of its words, not of the room below them. Everything that looks at how far the end is has to use that.
- Sending the next message: the message and the dots are in view. If they already are, nothing moves. If not, the page goes to the end as it does today. No jump back when the room of the reply before goes away.
- Opening a conversation shows its end as today, without extra room. If a reply is still arriving there, the page opens as if the scroll had already happened: with the whole reply in view if it fits, otherwise with its first line at the top.
- "Try again" and the first reply about an entry ("Talk it through") behave like any other reply.
- When a reply fails or is stopped, everything that arrived appears at once, with the line that says so. The same rule holds: one scroll if it no longer fits and there was none yet.

### 4. What stays

- When the message box or the line under it grows, when the name of the conversation arrives, or when the window changes size, somebody reading the end still sees the end, and somebody reading further up the same words. After the one scroll, "the same words" means that the first line of the reply stays at the top.
- With "Reduce motion" on there is the same single move, at once and without travelling.
- No frame is asked for once the page has arrived.

## Settled

- One scroll for each reply, and the beginning of the reply at the top. Owner, 23 December.
- After it the page lies still, also for a long reply. Director, 23 December. The owner may overrule this.
- How words appear, what is stored and when, `renderMarkdown`, and every number in `wordAnimation.ts` do not change.

## Out of scope

A button that goes to the end, scrolling anywhere outside a conversation, the companion's own page (`CompanionPage.tsx`).

## Files

`useChatScroll.ts` (split it if that reads better), `ConversationPage.tsx`, `ChatMessageList.tsx`, the `.conversation-*` and `.message` rules in `index.css`, the new `src/config/replyScroll.ts`, `DESIGN.MD` 7.4, `docs/architecture/components.md`. Not `CompanionPage.tsx` nor the `.conversation-row*` rules: they are being redesigned. Not the stores. Not `README.md` in this folder.

## Tests

`useChatScroll.test.ts` describes the old way of following. The owner changed that, so its first test is replaced by what holds now. Keep what still holds: the page comes to rest and asks for no further frame, and reduced motion makes no journey. Test the promises above as someone would live them:

- a reply that fits: the page never moves;
- a reply that grows past the bottom: one move, its first line at the top, and after that no move, however long it gets;
- the writer scrolled up before, or takes over halfway: the page leaves them alone;
- the next message after a short reply: it is in view, and nothing jumped back.

The tests in `replies.test.tsx`, `companion.test.tsx`, `quietRoom.test.tsx` and `chatStreamRender.test.tsx` describe other promises. If one of them fails, say which promise it was before you touch it.

## Check by looking

jsdom has no layout, so the real proof is a browser. In WebKit and Chromium, at 1200 x 800 and 800 x 600, with a reply that arrives in uneven bursts:

- Record the scroll position in every frame. There must be exactly one run of movement, only downwards, without a step that stands out, and it ends with the first line of the reply at the same distance from the top every time.
- The same for: a short reply, a reply of 600 words, a second message after a short reply, taking over with the wheel halfway, a window made smaller after the scroll, leaving and coming back while the reply is arriving, a reply that fails halfway.
- Look at pictures from before, during and after. The first line may not be dimmed by the fade at the top.

## Done when

A long reply can be read from its first line while it is still being written, and nothing moves under the reader's eyes.

## Hand-over

### For the owner to decide

- **In a longer conversation the scroll comes at the second line of the reply.** After sending, the page goes to the end, as before, so the dots stand just above the message box and there is room for one line. The scroll then starts about a second after the first word. It is early, but nobody has read much by then. To get it later, or not at all for a short reply, the sent message would have to go higher on the page.
- Other numbers to try are in `src/config/replyScroll.ts`: 1100 ms, the easing, and 48px from the top.

### How it is built

- `conversationScroll.ts` is new. `ConversationScroll` decides where the page is and knows nothing of React. `useChatScroll` only ties it to the open conversation. "Where a conversation is scrolled to" in `docs/architecture/components.md` explains it.
- The room is an empty element beside the words (`.conversation-scroll::after`), a view high, from the position the page has to reach. Nothing in the page moves when it comes or goes.
- The travelling is counted back from where it ends, and that is measured again in each frame. So a name that arrives above during the scroll moves the page along with the words.
- `snapToBottom` is gone from `useChatSend`. The page notices a new reply itself, before the first drawing with it. One frame later would be too late to prevent a jump.

### Choices made where the spec was silent

- "Under the fade" is the bottom of the line, including the space around its letters.
- The first line lands 48px from the top, 4px below the fade. The last 18px of the message before it can be seen, faded.
- The room comes only when the scroll starts. Until then the page cannot be scrolled further than its words.
- After the scroll the page can be scrolled no further than where it lies, unless the reply is longer.
- "Try again": the dots come where the failed reply began, and nothing moves if they are in view there. The question above them may be out of view then. Going to the end would have moved the page for no reason.
- At 800 x 600 the next message often does not fit under a reply of a few lines. Then the page goes to the end at once, as the spec says.
- When the window gets another width, somebody who is halfway a message stays as far into that message, by proportion. That is the same words within about a line, and exactly the same place when the window is as wide as before. Before this, nothing was kept when the width changed.
- Pressing the scrollbar already stops the scroll, and so do the keys that scroll, except in the message box.

### Tests

- `useChatScroll.test.ts` is rewritten. "Reaches the end of it, and then rests" described following every line, which the owner changed. "Then rests" is now part of the test of the one move. "Without gliding when motion is turned off" now expects the first line at the top instead of the end. Seven tests in all.
- `conversationNames.test.tsx` no longer passes `snapToBottom`. No expectation changed.
- `replies.test.tsx`, `companion.test.tsx`, `quietRoom.test.tsx`, `chatStreamRender.test.tsx` and the safety tests pass as they were.

### Checks

- Whole suite in two halves: 741 passed in 99 files (392 and 349). Type check, lint and build: no problems.
- Every frame recorded in WebKit and Chromium at 1200 x 800 and 800 x 600, with a pretend provider that sends uneven bursts. "Run" is one stretch of movement. All went down only and took 1.0 to 1.1 seconds from the first to the last whole pixel. The biggest step is without the frames in which a picture was taken.

| Case | 1200 x 800 | 800 x 600 |
|---|---|---|
| A reply that fits (1200) or does not (800) | no movement | 1 run, 256px, step 11px |
| A few paragraphs in a long conversation | 1 run, 456px, first line at 47.8 | 1 run, 256px, first line at 47.8 |
| 673 words | 1 run, 456px, step 18px, then still for 45 s | 1 run, 256px, step 11px, then still |
| The next message is sent | no movement | 112px down at once, to the end |
| The reply to it | 1 run, 367px, first line at 48.1 | 1 run, 255px, first line at 48.1 |
| The wheel halfway | stops, stays where the wheel left it | the same |
| Scrolled up before | no movement | no movement |
| Window smaller and back | no movement | first line at 48.1, then 47.8 |
| Leaving and coming back, reply no longer fits | (it still fitted) | opens with it at 47.8, no movement |
| Leaving and coming back, reply still fits | 1 run of 104px or 425px, first line at 47.8 | 1 run, 225px, first line at 47.8 |
| Fails halfway, or all at once | 1 run, 456px, first line at 47.8 | 1 run, 256px, first line at 47.8 |
| "Try again", and its reply | no movement | no movement |
| "Reduce motion" | one step, first line at 47.8 | the same |

- "Talk it through" (Chromium 1200 x 800, WebKit 800 x 600): 1 run of 92px, first line at 48.5.
- A name of two lines that arrives during or after the scroll (the same two): the first line never goes back down, and ends at 48.
- Frames asked for in the second after everything settled: 0.
- Every word on every frame during a reply: none fades twice, none shows a mark, none moves up or down against its message. In WebKit some words shift 0.6 to 0.9px sideways when they settle. The commit before this one does exactly the same.
- Pictures before, during and after: the first line is at full strength.

Not tried: the packaged Mac app, a real provider, a real trackpad with its momentum, a touch screen, a screen reader. The scrollbar was only tried in WebKit, because Chromium shows none without a window.

### Found and not fixed

- In WebKit a single step of the wheel during the scroll stops it, but that step itself can get lost. The next ones count.
- The keys that scroll stop the travelling, but Page Up did not move the page when focus was on the conversation and not in the part that scrolls. Nothing here changes where focus is.
- When a name of two lines arrives while the page is at its very top and the reply still fits, the words below go down by that line, as before.
