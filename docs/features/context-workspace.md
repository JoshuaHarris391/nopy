# What nopy reads

A page that shows what the companion is given besides the conversation, and lets the writer choose. In the code it is called the context workspace.

## Why it exists

A companion that knows the writer needs material: the profile, recent entries, and things the writer wants it to know. That material is large. A full profile is thousands of words. On a small local model it can fill the model's whole window before the first message, and on a hosted one every message carries it and costs more.

The page makes that cost visible and puts the choice with the writer. A small model with one short note, or a large one with everything, are both good ways to use nopy.

## What was decided

- **Three kinds of item.** The profile, recent entries, and notes the writer writes here. Profile and entries can be switched on or off but not edited: each has its own page.
- **On or off, and in what order.** Items that are on form a row, first to last, and go into the prompt in that order. A model gives different weight to what comes first and last.
- **The usual choice is the profile, then recent entries.** Someone who never opens the page gets both. A new note starts off, so nothing is sent because it was written.
- **Tags on a note are for the writer.** They are never sent.
- **Nothing is cut in half.** An item that does not fit is left out whole and named, and the ones after it are still tried. Room is kept for the conversation.
- **The page and the request share one calculation**, so what the page says will fit is what fits. The strip at the top of the companion uses it too.
- **The choice belongs to the journal.** Notes and choices are saved in the journal folder, under `context/`, and go where the folder goes.
- **The entry a conversation is about is separate.** It is sent with that conversation whatever is chosen here.

## How it works

- [How the prompt is put together](../architecture/llm-pipeline.md#chat-context-assembly), and how room is shared out
- [`contextStore`](../architecture/state-management.md#contextstore), which holds the notes and the choices
- [The files in `context/`](../architecture/filesystem-layer.md#what-is-in-a-journal-folder)
- [The page's components](../architecture/components.md)

The plan it was first built from is [`tasks/10-context-workspace.md`](../tasks/10-context-workspace.md). It is kept for the reasoning; where it differs, the architecture docs are right.
