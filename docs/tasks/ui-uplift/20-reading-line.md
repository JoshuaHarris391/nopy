# 20 What goes with your words

**Status:** built, merged into `ui-uplift` on 23 December 2026. It stands in `ConversationPage.tsx`, not in `ChatView.tsx` as the hand-over below says. **Wave 6**, branch `feat/reading-line`. Needs 17 and 18 merged. Built beside spec 19, which owns the rest of the conversation's page.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. One line under the message box | [x] | ece91f3 |
| 2. The panel with every name | [x] | ece91f3 |
| Docs updated | [x] | ece91f3 |
| Hand-over written | [x] | this one |

## Why

The owner, of the bar above a conversation (23 December): "the context bar look stupid". It is a row of boxes between the conversation's name and its first words, and it reads like a list of parts.

What it promises matters: **the writer can always see what is sent**. So the names stay, one press away, and what shows all the time becomes one sentence. The owner saw this and agreed (23 December).

## Read first

- `src/components/chat/ReadingStrip.tsx` and `companionPrompt.ts`. What the page says and what is sent come from the same functions. That must stay so.
- `buildSystemPrompt`, `fitMessages` and `recentEntries` in `src/services/contextAssembler.ts`: what a part is, and exactly what is sent of the recent entries.
- `src/components/settings/sections/api/textDestination.ts`: who receives the text.
- `src/components/ui/Popover.tsx` and `src/utils/placePanel.ts`.
- `entryInWords` in `src/utils/entryTitle.ts`.
- The tests under "What the companion is reading" in `companion.test.tsx`, and `whatNopyReads.test.tsx`.

## Behaviour

### 1. One line under the message box

`--font-ui`, `--text-meta`, `--sage-text`, set in by the same 24px as the words in the box, 10px under it. It takes the place of the strip above the conversation, which goes.

On the left, a button that is a sentence:

> Also reads this entry, your profile, 3 notes and your last 30 entries

- Always in this order, and only what will be sent: "this entry", "your profile", notes ("1 note", "3 notes"), recent entries ("your last entry", "your last 30 entries"). Commas, and "and" before the last.
- Nothing chosen: "Reads only this conversation".
- What does not fit is said in the line, in `--monitor-text`: "Also reads this entry and 2 notes · no room for 1 note". Older messages that do not fit: "no room for the first 4 messages". Both: "no room for 1 note and the first 4 messages".
- A deleted entry: "This entry was deleted, so it isn't read" stands where "this entry" would, in a way that reads as a sentence.
- An entry that is named, here or in the panel, is named as `entryInWords` does, never by its file's name. That goes for a deleted one too: when only a date is known, "an entry that was deleted".
- It follows every change at once, including the length of what is being typed, as the strip does.
- When it cannot be known yet, the line is empty and its place is kept.

On the right, where the words go: "Sent to Anthropic", or "Stays on this computer" for a local model on this computer. Take it from `textDestination()`, so that a server on another machine is named and not called local. In a narrow window it goes under the sentence and is never cut off.

No line without a provider: nothing is sent.

### 2. The panel

Pressing the sentence opens a `Popover`, about 440px wide, which opens upwards and stays in the window. Title: "What goes with your words". Then two columns, what it is and which:

| | |
|---|---|
| This entry | The entry's name, which opens it |
| Your profile | The day it was written, which opens it |
| Notes | Every note by name, in the order they are sent; each opens What nopy reads |
| Recent entries | "Summaries of the last 30", or whatever is exactly true of what is sent, which opens All entries |
| This conversation | "Everything said here", or "All but the first 4 messages" |
| No room for | Every name that does not fit, in `--monitor-text`. Only when there is one |
| Sent to | The same words as on the line, with the server's address if it is another machine |

At the end, the link "Change what nopy reads" to `/context`, whose way back returns to this conversation (spec 18).

- Leave out rows with nothing in them. A deleted entry is named: "Deleted, so not read".
- Many notes: the panel scrolls inside itself.
- Escape and a press outside close it, and the cursor goes back to the message box if it was there.
- It is not modal in spirit but uses `Popover` as it is. Do not make a second kind of panel.

## Settled

- One sentence under the box, all names one press away. Owner, 23 December.
- **The sentence and the panel come from the same code that builds the prompt.** They may never name something that is not sent, or leave out something that is. If the wording cannot be exact, change the wording.
- What is sent, and in what order, does not change.

## Out of scope

What nopy reads (`/context`) itself, what is put in the prompt, the message box, and everything else on the conversation's page (19).

## Files

Owns `ReadingStrip.tsx`, which becomes `ReadingLine.tsx`, its panel, and `.reading-strip*` in `index.css`. In the conversation's page, only the lines that place it: out from under the header, and directly under the message box, inside the same column. Spec 19 is changing that page at the same time, and will probably move that code to a component of its own, so keep your change there to a line or two and say exactly where it is in the hand-over.

`textDestination.ts` may move somewhere both can use it, with its test.

## Tests

- The test "is exactly what the next message carries, and what there was no room for" keeps its promise, now for the sentence and the panel: open the panel, compare its names with the request that is sent.
- The sentence for: everything, nothing, one of each, one note too large, a long conversation, a deleted entry.
- Where the words go, for a hosted provider, a local one, and a local one on another machine.
- The keyboard: open, Escape, and the cursor is back in the message box with the words still there.

## Done when

A person can say what the companion reads after one glance, and prove it with one press.

## Hand-over

### Where it is placed

Three places in `ChatView.tsx`: the strip is gone from under `MainHeader`; `{ready && <ReadingLine ... />}` stands directly after the message box, inside the same `pageColumn('reading')`; and the `.chat-frame` around them has `paddingBottom: 22`, the space under the line. `ReadingLine` has 10px above it, 24px at its sides and nothing below. If spec 19's page gives the 22px itself, keep only one of the two.

### Wording that differs from the mock-up

- **"summaries of 30 entries", not "your last 30 entries".** For each recent entry only its date, title, mood, tags and summary are sent, never its text. Entries without insights are passed over, so they may not be the last 30 either. The panel says "Summaries of the last 30 with insights", and under it "With their dates, titles, moods and tags".
- A deleted entry comes first, as a sentence of its own: "This entry was deleted, so it isn't read. Also reads your profile and 1 note".
- "Sent to" in the panel is followed by the name alone. For this computer it says "Nowhere. It stays on this computer."
- An address nopy cannot read is "the address in Settings" here. Settings still says "the address below".

### Choices made where the spec was silent

- A deleted entry known only by a date: "An entry that was deleted", and under it "Not read".
- Older messages without room are in the panel's row "This conversation", and not a second time under "No room for".
- A server's address is shown without its path, and without a name or password typed in front of it.
- The panel is at most 520px high and 150px less than the window, so that it opens above the line. As in the mock-up, it lies over part of the message box.
- `Popover` gives focus back after a press on nothing. The conversation's page takes focus itself, so `ReadingLine` returns it to the message box in that case. `Popover` is unchanged.
- Opened with the keyboard, the panel gives focus back to the sentence, because that is where it was.
- While the file of an older conversation's entry is being read, the line is empty. The strip said nothing about the entry in that moment.
- `textDestination.ts` moved to `src/services/`.

### Tests whose expectation changed

All in `companion.test.tsx`, because the names are now in the panel.

- "is exactly what the next message carries": reads every row of the panel. It checks each item both ways against the request, and now also a note that was not chosen. With one note taken out of the panel on purpose, it fails. The order of the kinds is fixed on the page, so the order in which they are sent is checked in the request alone.
- "follows every change at once" and "says when the start of a long conversation no longer fits": the same steps, with the new words.

New: the count of summaries, who receives the words, and the cursor coming back, there; the sentences in `readingWords.test.ts`; `--monitor-text` on the page in `contrast.test.ts`.

### Checks

- Whole suite in two halves: 695 passed in 94 files (374 and 321). Type check and lint: no problems.
- Contrast on Parchment, light and dark: `--sage-text` 5.3 and 6.2, `--monitor-text` 5.5 and 9.8.
- Looked at in Chromium at 1200 x 800 and 800 x 600, light and dark, and at 480 wide; in WebKit at 1200 light and 800 light and dark. With 20 notes the panel scrolls and stays in the window.
- In both: Escape and a press on the page put the cursor back at the same place in the words; opening with the keyboard; to What nopy reads and back, with the unsent words still there.
- A key press takes 1.4 to 2.0 ms with 2,000 entries, for the whole page, in development mode. Counting the recent entries used to be done again on every key press, and no longer is.

Not tried: the packaged Mac app, a real provider, a real local server, a screen reader.

### Found and not fixed

- A comment in `useChatScroll.ts` still speaks of "the strip above" the messages. That file belongs to spec 19.
- "The first 4 messages" counts what is saved. Once spec 19 hides nopy's opening message, that one is still counted.
