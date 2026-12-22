# 10 Companion

**Status:** planned. **Wave 3**, branch `feat/companion`.

## Problem

- With no provider set up, Start Session drops the entry and shows a message with nothing to press (`ChatView.tsx:97`, `ChatMessageList.tsx:36`). "+" makes a conversation whose input is disabled.
- Nothing says what the companion has read.
- The header says "Chat" whatever the conversation. Titles begin with an ISO date.
- The companion writes in the same face as the writer, against DESIGN.MD.
- Opening Chat always starts on an empty page, even with conversations waiting.

## Behaviour

**When no provider is set up**
- Heading: "The companion isn't set up yet." Text: "Choose where it runs: on this computer with a local model, or with a provider you have a key for."
- "Set up the companion" goes to `/settings#provider`.
- Arriving from an entry adds "Your entry is saved, and it will be waiting here." and a "Back to the entry" button. Once a provider is ready, coming back to the companion by any route starts that conversation. Doing nothing about it sends nothing.
- Earlier conversations can still be read. In place of the input is one line with the same link.
- There is no way to make a conversation that cannot be used.

**What it is reading**
- A strip under the header lists what the next message will carry, in order: "Reading: [entry] [Profile, 15 Dec] [30 recent entries] [Dad]".
- Each opens its source: the entry, `/profile`, `/journal/list`, `/context`. A last link, "Change", goes to `/context`.
- The list comes from the same code that builds the prompt, so it cannot disagree with it. Something left out because it does not fit is shown as such.
- With nothing chosen it says "Reading only this conversation".
- An entry that has been deleted keeps its name and is not a link.

**Words and faces**
- "Conversation" everywhere, "New conversation" on the "+" button.
- The header shows the conversation's name. The generated title is the topic alone, and a leading date is hidden on titles that already have one.
- Companion messages use `--font-agent`. The writer's stay in the body face.
- Times are `--text-meta` in a readable colour.
- Empty state: no leaf, no icon. "Start a conversation", one sentence, one button.

**Opening**
- The most recent conversation opens, unless there is none or the writer asked for a new one.
- The cursor is in the input when a conversation opens and the companion is ready.

**Layout**
- `reading` frame, with the header, strip, messages and input on one left edge.
- Below 1024px the conversation list opens over the page, closes on choosing, on Escape and on a click outside, and never covers its own toggle. As with the sidebar, that does not change the remembered choice: use `useFold`.
- Folded, the list is out of reach of Tab and of screen readers. Today it is only 0px wide, so the keyboard still walks through it.

**Replies stay in their own conversation**
- A reply belongs to the conversation it was asked in, even when the writer opens another one while it arrives. Today the first can stay stuck as "writing" with its input disabled, and text can land in the wrong one. This is the first thing to fix, with a failing test first.
- A message that failed offers "Try again", also when it was the first message of a conversation started from an entry.

## Files

Owns `components/chat/*`. Reads from `services/contextResolver.ts` and `contextAssembler.ts`, and may move the "what fits" decision into a shared function there.

## Tests

- No provider, talk about an entry, set one up, return: the conversation starts with that entry, once.
- No provider: no input, and existing conversations still open.
- The strip names exactly what the prompt includes, for a chosen order, with one item too large to fit.
- Open the companion with three conversations: the newest is showing.
- A title saved as "2026-12-15 — The review" shows as "The review".

## Done when

No state of this page is a dead end, and a reader can tell what the companion knows.
