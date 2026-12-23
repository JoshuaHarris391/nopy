# 10 Companion

**Status:** planned. **Wave 3**, branch `feat/companion`. Built after spec 16 (merged), which settled how replies behave, and spec 09 (merged), which sends `{ talkAbout: entryId }`.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. No provider: a way forward instead of a dead end | [ ] | |
| 2. What it is reading | [ ] | |
| 3. Words, faces, opening | [ ] | |
| 4. Layout, and the list in narrow windows | [ ] | |
| Docs updated | [ ] | |

## Read first

- The hand-over in [16-replies.md](16-replies.md): how replies are owned, stopped and tried again.
- [07-conversation-links.md](07-conversation-links.md): how an entry finds its conversation, and `pendingEntryStore`.
- `docs/architecture/llm-pipeline.md`, on how the prompt is put together.
- DESIGN.MD, on type and voice.

## Problem

- With no provider set up, the companion's page shows a message with nothing to press (`ChatMessageList.tsx`). "+" makes a conversation whose input is disabled.
- Nothing says what the companion has read.
- The header says "Chat" whatever the conversation. Titles begin with an ISO date.
- The companion writes in the same face as the writer, against DESIGN.MD.
- Opening Chat always starts on an empty page, even with conversations waiting.
- A failed reply is told twice at once: a "Chat error" notice over the page, and the error on the reply itself.
- A generated title that arrives after the writer has named the conversation replaces their name. The header says "1 messages".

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
- In replies, profiles and context cards alike: a link looks like a link (colour and underline), a list has its bullets or numbers, and a table has thin lines and scrolls sideways inside itself when it is too wide. One set of rules in `index.css` for all three.
- Empty state: no leaf, no icon. "Start a conversation", one sentence, one button.

**Opening**
- The most recent conversation opens, unless there is none or the writer asked for a new one.
- The cursor is in the input when a conversation opens and the companion is ready.

**Layout**
- `reading` frame, with the header, strip, messages and input on one left edge.
- Below 1024px the conversation list opens over the page, closes on choosing, on Escape and on a click outside, and never covers its own toggle. As with the sidebar, that does not change the remembered choice: use `useFold`.
- Folded, the list is out of reach of Tab and of screen readers. Today it is only 0px wide, so the keyboard still walks through it.

**Try again**
- Spec 16 marks a reply that failed or was stopped and adds a plain "Try again". Give it the page's quiet button style, and say what happened in one short line.
- When that conversation is on the page, the line on the reply is enough. The notice is for a reply that failed while the writer was somewhere else, and it names the conversation.

**Names**
- A name the writer gives a conversation is never replaced by a generated one, whichever comes first. Failing test first.
- "1 message", "2 messages".

## Settled

- Nothing is sent by opening the page, by setting up a provider, or by "Try again" appearing. One exception, from spec 07: arriving from an entry starts its conversation, because the writer asked for that. An entry that waited for a provider counts as asked for, and starts once.
- Private mode hides this page. Turning it on stops replies and every other request (spec 16). Any new request about a conversation goes through `startRequest`, so that stays true.
- Titles in `chat.ndjson` are not rewritten. A leading date is hidden on screen only.
- Text becomes HTML only through `renderMarkdown`. Leave how that works alone. Its tests are security tests.

## Out of scope

Changing what the prompt contains, a stop button for a reply, searching conversations, and picking the model or the companion's style from this page.

## Files

Owns `components/chat/*`. Reads from `services/contextResolver.ts` and `contextAssembler.ts`, and may move the "what fits" decision into a shared function there.

Remove the old `entry*` route fields and their branch in `entryIdFromState`, once nothing sends them.

## Tests

- No provider, talk about an entry, set one up, return: the conversation starts with that entry, once.
- No provider: no input, and existing conversations still open.
- The strip names exactly what the prompt includes, for a chosen order, with one item too large to fit.
- Open the companion with three conversations: the newest is showing.
- A title saved as "2026-12-15 — The review" shows as "The review".

- The writer renames a conversation while its title is being generated: their name stays.

## Done when

No state of this page is a dead end, and a reader can tell what the companion knows.

## Hand-over

Filled in by the builder: choices made, checks run, what was not tried, and anything found outside this spec.
