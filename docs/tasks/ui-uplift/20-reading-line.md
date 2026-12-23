# 20 What goes with your words

**Status:** not started. **Wave 6**, branch `feat/reading-line`. Needs 17 and 18 merged. Built beside spec 19, which owns the rest of the conversation's page.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. One line under the message box | [ ] | |
| 2. The panel with every name | [ ] | |
| Docs updated | [ ] | with each step |
| Hand-over written | [ ] | |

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
