# 23 Words that appear like ink

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 8**, branch `feat/words-like-ink`. Built beside spec 22, which owns `modelCatalogStore.ts`, the typefaces, and the call to `ensure()` in `ChatView.tsx`.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. A reply appears word by word, at a calm pace | [x] | `feat(chat): let a reply appear word by word` |
| 2. Unfinished formatting never shows | [x] | `feat(chat): let a reply appear word by word` |
| 3. The page follows without a jump | [x] | `feat(chat): let a reply appear word by word` |
| Docs updated | [x] | the same |
| Hand-over written | [x] | |

## Why

The owner, 23 December: "can we have the text fade into the screen rather than a janky character by character stream? so it keeps that smooth almost harry potter type feel of words appearing on the page?"

Think of a diary that answers: words come up out of the paper, one after another, and stay. Nothing blinks, nothing types.

Today every piece that arrives redraws the reply at once. Pieces come in bursts, cut words in half, and show the marks of formatting before they are complete. A fade alone would not help: it has to be decided what is on the page, and when.

## Changed after the owner tried it

The owner, 23 December: "I can still see the fast text streaming under the transparency of the fade effect".

There was one copy of the text, and it was drawn as intended, also in the Mac's own browser engine. The plan was wrong. It let the page fall at most 3 seconds behind, so with a fast provider it showed 60 to 90 words a second, which is the stream. Each word could be read almost at once and then grew darker, and the words began strictly from left to right. All three made an edge that ran along the line.

What holds now, instead of the numbers under "Behaviour":

- 14 words a second, whatever the provider does. Up to 22 while hundreds of words wait. There is no limit on how far the page may be behind.
- A fade takes 1.6 seconds, and starts slowly.
- A word begins up to 0.35 seconds later than its turn, differently from the words beside it.

Then the owner said: "better, can you make it a bit more magical, like a bit of displacment and floating into place? and make it like 20% slower?" So:

- 11 words a second, up to 18, and 2 seconds for each. A word begins up to 0.45 seconds late.
- A word floats up from about 0.7em below its place, up to 0.12em to one side, tilted up to 2.5 degrees and blurred by 3px. Each word comes its own way.
- When it lands, no pixel of any other word may change. This was compared in the Mac's own engine with a finished reply: three letters of 600 were one device pixel to the side, by rounding.

Then the owner asked for no blur or fade but "increasing saturation from 0 to full", and a random direction for each word, and set every number in a simulator. These hold now, and replace the ones above. They are in `src/config/wordAnimation.ts`, under the names the simulator exports:

- 12.5 words a second. Each begins exactly at its turn.
- A word comes from the right, up to 52 degrees higher or lower, from 0.45 to 0.5em away, on a slightly bent way and tilted up to 3 degrees. It drifts past its place and back, and rests after 2 seconds.
- Bare paper to full ink in 1.15 seconds, through green in the first 0.85. Reply text is plain grey and has no saturation of its own, so the green of Forest is added on the way. At the end it is the grey it was.
- The blur, the uneven starts and the way from below are gone from the code.
- The few words that have no copy (with a dash inside, or in a link) come without the green and the bend.

What nopy draws was compared with the simulator's own formula at 41 moments of a word, in WebKit and Chromium: the same place, and the strength of the ink within 3%.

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

- The marks of formatting are never seen. "**braced**" appears as a bold word, not as asterisks that turn into one. While what has arrived ends inside bold, italics, code or a link that is not closed yet, that part waits. If it is not closed by the end of its paragraph, or for about 40 words, it was not formatting, and shows as typed.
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

## Hand-over

### How it is built

`ArrivingWords.tsx` replaces the plain drawing of a message only for a reply that was arriving when it came on the page. `arrivedWords.ts` decides what may show, `inkPace.ts` when, and `inkPage.ts` puts it there. "A reply that arrives" in `docs/architecture/components.md` explains the steps.

The suggested way was followed, with two differences. `renderMarkdown` draws into a `<template>` that React renders, because the safety test allows no other way to write HTML. The page is then changed only where it differs, instead of being drawn anew, so a fade goes on and selected text stays selected.

### For the owner to decide

- **Bold or italics longer than 12 words** showed as typed first and turned bold or italic later. The director measured it with a question of 23 words in italics, at the speed of an ordinary provider, and raised the number to 40 while merging. The price: with a very slow model the page waits a few seconds before such a sentence.
- **A table waits until all of it has arrived**, because each cell can make a column wider and move the words that are there. With a slow model that is a pause without anything to see.

### Choices made where the spec was silent

- The dots fade away over 0.2 seconds while the first word comes up. Without that the page was empty for a moment.
- Bullets, a quotation's bar, a rule and the lines of a table fade in with their first word.
- A word with an emoji fades by opacity. WebKit draws an emoji at full strength whatever its colour.
- While a link fades in, its words draw the line under them. The link's own line would be there before the word.
- Chinese and Japanese have no spaces, so each character counts as a word.
- The glide of the page now gathers speed before it slows down. It used to start at its fastest.
- With "Reduce motion" on, words inside formatting that is not closed, and tables, still wait. Otherwise the marks would show.
- One rule changes how finished text looks: in a reply's list, there is no longer extra room between an item and the list inside it when blank lines separate the items. A blank line that arrived later moved everything below it.

### Tests

- New: `arrivingWords.test.tsx`, eleven tests with a pretend clock, and one journey with four endings in `replies.test.tsx`.
- `useChatScroll.test.ts` promises the same, but starts from the page getting longer instead of new words in the store, because that is what the page now follows.
- `replies.test.tsx`, `companion.test.tsx` and `quietRoom.test.tsx` needed no change to their existing tests.

### Checks

- Whole suite in two halves: 725 passed in 97 files (388 and 337). Type check and lint: no problems.
- WebKit, 1,021 words arriving over 12 seconds into 200 messages: a frame took 17 ms in the middle, 19 ms at the 95th percentile, and one took 53 ms. The page's own work was at most 3 ms in a frame. The message box worked again 13 ms after the end, and the last word had settled after 3.7 seconds. After that: no frame asked for, no change in the page, no animation.
- In WebKit a finished reply was compared, pixel by pixel, with the same reply while its words still had elements of their own: the same, apart from 12 pixels in the line under a link, beside the tail of a "g". In Chromium the words shift by 1/64 of a pixel.
- Filmed in WebKit and Chromium, light and dark, with uneven bursts; looked at 1200 x 800 and 800 x 600 in WebKit, light and dark.
- The walk through the conversation's page from spec 19: the place is kept as before, and nothing scrolls once the last word is there.

Not tried: the packaged Mac app, a real provider, a screen reader, a window that is really hidden (only with a pretend clock).

### Added while merging

- The time of a message that is pointed at waits until its last word has settled. It stood under the words while they appeared, and every new line pushed it down.
- The glide of the page stops for "Reduce motion".
- The wait for a closing asterisk is 40 words instead of 12, see above.

### Found and not fixed

- When a line of dashes comes directly under a line of text, Markdown makes the text a heading. The text is on the page by then, so it changes. Models hardly ever write this.
- When a provider pauses and no words are waiting, the page pauses too, as the spec allows.
- The glide of the page does not look at "Reduce motion". It did not before either. Corrected while merging.
