# 16 Replies

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 3**, branch `feat/replies` into `ui-uplift`. Split from spec 10, which changes how the page looks and is built after this one. Built as written. Left out: keeping the last few seconds of a reply if nopy crashes.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. A reply stays in its own conversation | [x] | 5ad99a0 (tests), d32f4a5, 8d44e5e |
| 2. Private mode stops a reply, and nothing more is sent | [x] | 7371e6d (tests), d51d7c1 |
| 3. A failed or stopped message can be sent again | [x] | 87a934c |
| Docs updated | [x] | with each step |
| "Done when" checked line by line | [x] | |
| Hand-over written | [x] | |

## Goal

A reply always lands in the conversation it was asked in. When someone turns on private mode, nothing they wrote is sent from that moment on. A message that got no answer can be sent again without typing it twice.

## Why

- `chatStore` keeps one reply for whichever conversation is open. Opening another conversation while a reply arrives can leave the first stuck as "streaming", with its input disabled for good, and can put text from the first into the second. Reported by the builder of spec 07.
- `streamChatResponse` in `services/llm.ts` takes no stop signal, unlike the calls beside it. A reply in progress keeps arriving after private mode goes on. If it was the first exchange, `useChatSend.ts` then sends a **new** request, for a title, holding up to 200 characters from each of the first four messages. The switch promises that nothing is sent. Reported by the builder of spec 06, from reading the code.
- A message that fails has no way to be tried again.

## Read first

- `src/components/chat/useChatSend.ts`: the whole send, including the title request.
- `src/stores/chatStore.ts`: `updateStreamingMessage`, `finalizeStreamingMessage`, `patchSession`, and how `clear()` waits for work under way and then ends it with `generation`.
- `src/stores/profileStore.ts`: `stopGenerating()`, the pattern to follow for a run the store owns.
- `src/services/llm.ts` and the four providers: how `sendMessageStreaming` passes its signal. Providers report a cancelled request as an ordinary error, so ask the signal, not the error.

## In scope

**1. A reply belongs to its conversation**
- It is written into the conversation it was asked in, open or not, and saved there.
- Opening another conversation, leaving the companion, and coming back all leave it running. On return it is still arriving, or finished.
- Two conversations can each have a reply arriving. Within one conversation, one at a time.
- Deleting a conversation, or switching journal, stops its reply. Nothing is written afterwards.
- If nopy closed while a reply was arriving, the conversation opens usable. What had arrived is kept, and it is not shown as still arriving.

**2. Private mode**
- Turning it on stops every reply and title request in progress and lets no new one start, wherever the switch is flipped from.
- Words that had already arrived are kept. If none had, the empty reply is removed. No error notice is shown: the writer asked for this.
- A send that is still being prepared when the switch goes on sends nothing.

**3. Sending again**
- A reply that failed or was stopped is marked as such on the message, not only by its text. The error text itself is never sent to the provider as if the companion had said it.
- `retry` on the store or the hook sends the same conversation again and replaces the failed reply. It adds no second copy of the writer's message.
- It works for the first message of a conversation started from an entry.
- Show it as a plain "Try again" button under the message. Spec 10 decides how it looks.

## Out of scope

How the page looks (spec 10). A Stop button for replies: nobody has asked for one. What the prompt contains. The sidebar and Settings.

## Files

Owns `stores/chatStore.ts`, `components/chat/useChatSend.ts`, `types/chat.ts`, `services/chatPersistence.ts`, and `streamChatResponse` in `services/llm.ts`, `anthropic.ts`, `openai.ts`, `venice.ts` and `localServer.ts`. In `ChatView.tsx`, `ChatMessage.tsx` and `ChatMessageList.tsx`, only the lines needed to show the state and the button. In `PrivateModeSection.tsx`, one line if it is needed.

## Decided already

- Updating insights and everything that sends text stays something the writer starts.
- Deleting an entry removes its text from its conversations but keeps `entryId`. Do not bring the copy back.
- Unreadable lines in `chat.ndjson` are written back, never dropped.

## Tests

Failing first for 1 and 2.

- Ask in one conversation, open another, ask there, and let the first finish last: each has its own reply, and both inputs work.
- Turn private mode on while the first reply arrives: no title request, no error, what had arrived is kept.
- The same for a send that is still being prepared.
- A failed first message about an entry, then "Try again": one message from the writer, one reply, and the prompt holds no error text.
- A conversation saved part-way through a reply opens with a working input.
- `src/__tests__/stores/privateModeGuards.test.ts` stays as strict as it is.

## Done when

- Every line under "In scope" has been tried in the running app with a simulated provider, or is named in the hand-over as not tried.
- `docs/architecture/llm-pipeline.md` and `data-pipeline.md` describe what private mode stops and who owns a reply.

## Hand-over

### How it works

- `chatStore` owns every reply, by conversation. `startReply()` adds the writer's message and an empty reply together and returns a `Reply` with a stop signal. `useChatSend` identifies the reply by that, never by what is open.
- Changes to a stored conversation, and opening one, now run one at a time. A reply can finish in a conversation while it is being opened, and overlapping reads and writes would have lost it.
- After a stop, `streamChatResponse` in `llm.ts` reports nothing more. This is needed: the OpenAI library, also used for Venice, ends a cancelled reply as if it were complete.

### For spec 10

- `needsReply(session)` from `chatStore` says when to offer "Try again"; `retry` from `useChatSend` does it.
- On a message, `unfinished` is `'failed'` or `'stopped'`, and `error` is the text for the writer. `content` is only ever what the companion said.

### Choices made where the spec was silent

- A failed reply keeps the words that had arrived, with the error below. Before, the error replaced them.
- A stopped reply with words says "This reply was cut short."
- "Try again" is offered whenever the last message has no answer. That covers a reply stopped before its first word, an empty reply, and older conversations that end with the writer's message. It is hidden when no provider is set up.
- Try again replaces a partly arrived reply straight away. If the new attempt gets nowhere, the earlier partial words are not brought back.
- Pressing Try again is the only way to retry. Nothing is sent by itself.
- If the writer writes something new after an unanswered message, both go to the provider as one message. Some local models refuse two in a row from the same side.
- While a reply arrives, its conversation is saved every 5 seconds, which rewrites `chat.ndjson`, and once more when the window closes. A crash can lose about the last 7 seconds of a reply.
- Closing the window now also writes any conversation changes still waiting for their 2 second delay.
- v0.11 opens these files, and shows a reply that failed before its first word as an empty one. v0.11's own failed replies have no mark, so they stay as ordinary messages.

### Also fixed

A change made while `chat.ndjson` was being written was dropped from the file until the next change. Saving during replies would have made that common (1eb5ad4, bba0011).

### Existing tests that changed

- `chatStore.test.ts`: `addMessage` is gone, and the streaming actions take the reply they are for. The same behaviour is checked through `startReply`. Message counts are 2 where a lone message was added before, because a reply always comes with its question.
- `llm.test.ts`: "forwards the routing hint to Venice only" checked that OpenAI got 8 arguments. It now gets a stop signal as well, so the test checks that the hint is not among them.
- `anthropic.test.ts`: the stand-in stream accepts the `abort` event. No expectation changed.
- `privateModeGuards.test.ts` is untouched.

### Checks

- `npx vitest run --maxWorkers=3`: 539 passed in 76 files. `npx tsc -b --noEmit` and `npx eslint src`: no problems.
- `stopReply.test.ts` runs the real Anthropic and OpenAI libraries against a pretend connection, stopping before the first word, part-way, and as the last piece arrives, for all four providers.
- In the running app, in a browser with a simulated disk and Anthropic connection: two replies at once; leaving and returning; deleting; switching journal (46 ms with a reply arriving); the real private mode switch during a reply and a title request; a message still being prepared; failing and trying again from an entry; opening a file saved part-way.
- Failed, unanswered and stopped states looked at in light and dark at 1200 x 800 and 800 x 600.

Not tried: the packaged Mac app, a real provider, OpenAI, Venice and LM Studio in the running app, LM Studio through Tauri's own connection, really quitting or crashing (the save that quitting triggers was called directly), and opening a new file in an actual v0.11.

### Found and not fixed

- Switching journal while the companion page is showing makes the page load the old journal's conversations once more. They are not shown or saved in the new journal, but their records stay in the app's own storage. This was there before.
- A title that arrives after the writer has renamed the conversation replaces their title. This was there before.
- The header says "1 messages" for a single message.
