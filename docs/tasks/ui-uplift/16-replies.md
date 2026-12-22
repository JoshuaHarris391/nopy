# 16 Replies

**Status:** building. **Wave 3**, branch `feat/replies` into `ui-uplift`. Split from spec 10, which changes how the page looks and is built after this one.

## Progress

| Step | Done | Commit |
|---|---|---|
| 1. A reply stays in its own conversation | [ ] | |
| 2. Private mode stops a reply, and nothing more is sent | [ ] | |
| 3. A failed or stopped message can be sent again | [ ] | |
| Docs updated | [ ] | |
| "Done when" checked line by line | [ ] | |
| Hand-over written | [ ] | |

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

The builder writes this: choices made where the spec was silent, existing tests whose expectation changed and why, numbers from each check, and anything found and not fixed.
