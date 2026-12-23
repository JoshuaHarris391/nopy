# 23 Words that appear like ink

**Status:** building. **Wave 8**, branch `feat/words-like-ink`. Built beside spec 22, which owns `modelCatalogStore.ts`, the typefaces, and the call to `ensure()` in `ChatView.tsx`.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. A reply appears word by word, at a calm pace | [ ] | |
| 2. Unfinished formatting never shows | [ ] | |
| 3. The page follows without a jump | [ ] | |
| Docs updated | [ ] | |
| Hand-over written | [ ] | |

## Why

The owner, 23 December: "can we have the text fade into the screen rather than a janky character by character stream? so it keeps that smooth almost harry potter type feel of words appearing on the page?"

Think of a diary that answers: words come up out of the paper, one after another, and stay. Nothing blinks, nothing types.

Today every piece that arrives redraws the reply at once. Pieces come in bursts, cut words in half, and show the marks of formatting before they are complete. A fade alone would not help: it has to be decided what is on the page, and when.

## Read first

- `ChatMessage.tsx` and `ChatMessageList.tsx`: how a message is drawn. `message.streaming` says that a reply is arriving, and `unfinished` and `error` how it ended.
- `updateStreamingMessage`, `finalizeStreamingMessage` and `failReply` in `src/stores/chatStore.ts`. The store always holds everything that arrived. That does not change.
- `src/utils/renderMarkdown.ts`: the only way text becomes HTML, and `renderMarkdown.test.ts`, which fails on any other way.
- `useChatScroll.ts`, and spec 19 on how the page keeps its place.
- Section 7 of `docs/design/DESIGN.MD`, on motion.

## Behaviour

### 1. Words, at a calm pace

- Only whole words appear. A word is held back until what follows it has arrived, or the reply has ended.
- Each word fades in once, where it will stay, over about 700 ms. The fades overlap, so that a line seems to surface from left to right. A word that is on the page never fades, moves or blinks again, whatever arrives after it.
- The pace is the page's own, not the provider's: about 25 words a second, so bursts and pauses in what arrives are not seen as long as there are words waiting. That is several times faster than anyone reads.
- If more is waiting it goes a little faster, gradually, so that the last word starts to appear no later than about 3 seconds after the reply has ended, however long it is.
- The dots stay until the first word, which takes their place without moving anything.
- These three numbers (how long a fade takes, words a second, and how far it may lag) stand together in one place with a line each, because the owner will want to try others.

### 2. Formatting

- The marks of formatting are never seen. "**braced**" appears as a bold word, not as asterisks that turn into one. While what has arrived ends inside bold, italics, code or a link that is not closed yet, that part waits. If it is not closed by the end of its paragraph, or for about 12 words, it was not formatting, and shows as typed.
- The bullet or number of a list, the bar of a quotation, and the frame of code or a table come with their first word, not before.
- When the last word has faded in, the message is exactly what `renderMarkdown` gives today, with nothing left in the page from the fading. Nothing may move or change weight at that moment.

### 3. The page follows

- Someone reading the end keeps seeing the end. When a new line begins the page glides, it does not jump. Someone who has scrolled up stays where they are.
- It follows what is on the page, not what has arrived: no empty space opens up below the words.

### 4. When it is cut short

Everything that has arrived is on the page **at once, without a fade**, when

- the reply fails, or private mode ends it. The line that says so comes with it;
- the writer sends their next message or presses "Try again";
- the writer leaves the conversation and comes back. Only words that arrive after that fade in.

Opening a conversation never plays anything. When the window was hidden for a while, the words that were due are simply there.

The message box works again as soon as the reply has ended, also while the last words are still appearing.

### 5. For people who turned motion off

With "Reduce motion" on in the system's settings, whole words appear without a fade, as they arrive. Nothing waits.

## Settled

- What is asked, received, saved and counted does not change, nor when. Closing nopy in the middle of a reply saves what has arrived, not what is on the page.
- `renderMarkdown` stays the only way from text to HTML, and is not changed. Work on the elements it made, or on text nodes. Never put a string of HTML together.
- A screen reader gets normal text. If a word needs an element of its own while it fades, nothing about it is announced.

## Suggested way

You may do it another way if this turns out badly. Say so in the hand-over.

Keep how many words are on the page, not how many characters. Draw what has arrived with `renderMarkdown` into an element, walk its text nodes to the last word that is due, and take away what comes after it, empty elements included. Formatting is then right for every word, whatever is still missing. Only the words still fading get an element of their own. Give each the moment it was born, and a negative `animation-delay` made from it, so that drawing the message again carries its fade on instead of starting it over.

Fading `opacity` puts text on a layer of its own, and WebKit may draw it a little lighter or heavier there, which shows as a flick when it ends. Fading the colour from transparent does not. Look closely in WebKit before you choose, also at an emoji, a link and bold.

Draw at most once per frame, and only when a word is due.

## Out of scope

The writer's own messages, the name of a conversation, profiles, any other AI text, a setting for the speed, sound.

## Files

`ChatMessage.tsx`, new files beside it, `useChatScroll.ts` where it follows, `index.css`, `DESIGN.MD` section 7, `docs/architecture/components.md`. Not `ChatView.tsx`, not the stores.

## Tests

With a fake clock and pieces like a provider sends:

- **The words on the page are always a beginning of the reply, in whole words, and never go back.** Feed one reply cut at every possible place, with bold, a list, a link and a quotation in it. At every step: no half word, no mark of formatting. At the end: the same HTML as `renderMarkdown` of the whole.
- A burst comes out at a steady pace, and a very long reply ends within the limit.
- Failing, private mode, the next message, and leaving and coming back: everything that arrived is there at once.
- Reduced motion: whole words, no fade, no waiting.
- A word that has faded in is still the same after the next words arrive: it does not start again.

Existing tests in `replies.test.tsx`, `companion.test.tsx` and `quietRoom.test.tsx` that look for part of a reply may need to look at it another way, because words can have elements of their own while they fade. What they promise must stay.

## Check by looking

- Take a film, or a picture every 50 ms, of a reply arriving in uneven bursts, in WebKit and Chromium, light and dark. Look for anything that blinks, moves or changes weight, above all when the fading ends.
- Measure in WebKit, with a reply of 1,000 words in a conversation of 200 messages: the time a frame takes while words appear, and that nothing runs any more once the last word is there.

## Done when

A reply feels as if it is being written by the page itself, and nobody can tell in what pieces it arrived.
