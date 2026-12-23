# LLM Pipeline

How nopy uses Claude, OpenAI, Venice, or a local LM Studio model to index journal entries and generate psychological profiles, and how the Insights page and the chat's context are built from those results without further calls.

**Contents**

- [Overview](#overview) — where the model is called, and where it is not
- [Provider routing](#provider-routing) — Anthropic vs. OpenAI vs. Venice vs. local LM Studio
- [Entry indexing](#entry-indexing) — one structured record per entry, read from its text
- [Profile generation](#profile-generation) — corpus report, record tiers, incremental revisions, versions
- [Insights](#insights) — local time-series over the index, no model involved
- [Private mode](#private-mode) — what turning it on stops
- [Chat context assembly](#chat-context-assembly) — building the system prompt for conversations
- [Therapy agent selection](#therapy-agent-selection) — swapping the chat agent's therapeutic frame (CBT, ACT, …)
- [Shared utilities](#shared-utilities) — `parseLLMJson`, token limits, prompt templates
- [File reference](#file-reference)

---

## Overview

The guiding split is **instrument versus analyst**:

- The **indexer** is an instrument. It reads one entry's raw text, once, and writes a fixed-schema record into that entry's frontmatter. It measures what is on the page; it does not diagnose.
- The **profile generator** is the analyst. It reads only index records and a deterministic report computed from them. It never gets the entries themselves, which is what keeps generation affordable as a journal grows. The records do carry some of the writer's own words: titles, up to four verified quotes per entry, recurring phrases and the evidence behind a safety flag. A revision also gets the previous profile.

| Operation | Model slot | Trigger | Reads | Writes |
|---|---|---|---|---|
| Entry indexing | lightweight | "Update insights" on Insights, "Rebuild all insights" in Settings, or "Update insights for this entry" in an entry's menu | one entry's raw text + hints | mood, domains, summary and the `insight` record in the entry's frontmatter |
| Summary profile | lightweight | profile generation | corpus report + brief records | themes, patterns, strengths, growth areas, trends (JSON) |
| Full profile | main | profile generation | corpus report + standard/digest records (+ the selected prior profile in incremental mode) | a 2000–3500 word clinical markdown document |
| Chat | main | each message | assembled context (below) | streamed reply |
| Conversation title | lightweight | by itself, after a reply, while the conversation has no name | the first 200 characters of each of the first four messages | the conversation's title |

The Insights page makes no calls at all. Everything on it is computed from the stored records.

All calls flow through the dispatcher at `src/services/llm.ts`, which routes to `src/services/anthropic.ts`, `src/services/openai.ts`, `src/services/venice.ts` or `src/services/localServer.ts` based on `settings.provider`.

## Provider routing

The dispatcher takes an `LlmConfig` slice from `settingsStore` and resolves a **role** (`main` or `lightweight`) to a configured model id per provider (`resolveModel`). Two rules:

- **All-or-nothing scope.** With `provider === 'local'`, *every* AI call goes to LM Studio. There is no mixed mode where indexing stays on a hosted provider, which would silently send journal data elsewhere.
- **Blank lightweight slots fall back to the main slot** for OpenAI, Venice and local providers, so a single-model setup works with no extra configuration.

Venice is OpenAI-compatible — same `{ model, messages, stream }` request and SSE response shape — so `src/services/venice.ts` is built from the same parts as `src/services/openai.ts` with its own base URL (`https://api.venice.ai/api/v1`), error copy and cache key. Its dropdown merges a small curated model list into whatever the live `/models` response returns, so the supported models always appear even if the API listing omits them.

**Prompt caching.** Anthropic caches only what we mark, so `anthropic.ts` places explicit `cache_control` breakpoints on the system block and the last message. Venice caches automatically for supported models and injects Anthropic's own markers server-side, so `venice.ts` needs no equivalent — it only sends `prompt_cache_key` (the chat session id, threaded through the dispatcher as an optional trailing argument) so the turns of one conversation keep landing on the backend that holds the warm prefix. Cached usage is read back the same way in both providers and accumulated onto `ChatSession.usage`: Venice requests set `stream_options: { include_usage: true }` and the trailing chunk's `usage` is mapped to `ChatUsage`, with `inputTokens` reduced to the *uncached* remainder because Venice (like OpenAI) reports `prompt_tokens` as a total that already includes cache reads and writes.

**Stopping a reply.** `streamChatResponse` takes an `AbortSignal` as its last argument, after the Venice routing hint, and hands it to the provider. A signal that is already aborted sends nothing. After an abort the dispatcher reports nothing more: no text, no completion, no error. It has to be done there because the providers describe a cancelled reply differently: the OpenAI SDK, also used for Venice, ends the stream as if the reply were complete, the Anthropic SDK raises an `abort` event, and a local server fails as if it could not be reached. The other calls (`sendMessage`, `sendMessageStreaming`) also take a signal but report a cancelled request as an ordinary error, so their callers ask the signal, not the error.

For the user-facing walk-through of local mode see [`local-llm-integration.md`](./local-llm-integration.md).

---

## Entry indexing

An entry's full text is handed to a model in two places: here, and in a conversation about that entry (see [chat context assembly](#chat-context-assembly)). `processEntry()` in `src/services/entryProcessor.ts` runs one entry; `processAllEntries()` runs a batch, oldest first, sequentially.

```
journalStore.processEntries(config, mode, onProgress, signal)
  └─ processAllEntries(entries, config, mode, onProgress, signal, { onRecord })
       ├─ mode selects the batch: 'needed' | 'all'
       └─ for each entry, oldest first:
            hints = buildIndexHints(entries so far, entry)     ← roster, recurring phrases, stated mood
            processEntry(entry, config, signal, hints)
              ├─ sendMessage(lightweight, ENTRY_METADATA_SYSTEM, [hints + entry text], 8000 tokens)
              ├─ parseLLMJson(response, EntryRecordCoercedSchema)   ← tolerant shape
              ├─ finaliseRecord(...)                                ← local guards (below)
              ├─ findRecordProblems(...)  → repair loop, up to 3 retries
              └─ returns { mood, domains, summary, insight, indexModel, indexedHash }
            onRecord(entry.id, record)
              └─ journalStore.applyProcessedMetadata(...)           ← memory → IndexedDB → disk, for this entry
       returns { attempted, indexed, failed: [{ id, title, reason }] }
```

Each record is saved the moment it comes back, not at the end of the batch. Stopping a run, or quitting the app part-way, keeps every entry finished so far.

### The record

Each indexed entry stores, in its frontmatter (`src/schemas/journal.ts`, `EntryInsightSchema`):

| Field | What it holds |
|---|---|
| `mood` + `moodSource` | The writer's own rating (`writer`) is never overwritten, and neither is a mood the writer cleared (`writer` with no mood); otherwise the indexer's estimate (`indexer`). The estimate is also kept as `insight.inferredMood`. |
| `tags` | Closed **domains** vocabulary (work, family, health, …). |
| `summary` | 2–4 sentences: what happened, the emotional core, what helped or hindered. |
| `insight.states` | Seven inferred 0–10 states (anxiety, irritability, sadness, calm, agency, connection, meaning), each with an anchored confidence and a short evidence string. Confidence below 0.3 means the value is null. |
| `insight.emotions` | Up to four labels from a closed list, with intensity. |
| `insight.people` | Who appears, their role, the interaction kind and how the writer felt afterwards (closed lists). |
| `insight.quotes` | Up to four verbatim excerpts with a category, and a link to a recurring phrase when one matches. |
| `insight.focalEvent` | Trigger → interpretation → emotion/body → behaviour → outcome (→ the writer's own alternative view). |
| `insight.revelations`, `insight.prediction` | Explicit realisations or decisions in the writer's voice; an explicit expectation with a target date. |
| `insight.coping`, `insight.body`, `insight.safety` | Coping strategies with reported effect; sleep, substances, symptoms; a `none | monitor | concern` flag with evidence. |
| `insight.observations` | Up to three hedged hypotheses, each tagged `stated` or `inferred`. The only interpretive field. |
| `insight.unclassified` | Raw terms that fit no vocabulary, kept for review rather than invented into a category. |
| `indexVersion`, `indexModel` | Which schema/prompt version and which model produced the record. |
| `indexedHash` | Fingerprint of the text the record was made from, so a later rewrite can be noticed. See [`data-pipeline.md`](./data-pipeline.md#which-entries-an-update-covers). |

The system prompt (`buildEntryIndexSystemPrompt()` in `src/services/prompts/entryMetadata.ts`) interpolates every vocabulary from the zod enums, so the prompt cannot drift from what the parser accepts. It is byte-identical for every entry; per-entry material goes in the user message.

### Hints

The user message carries, before the entry text: the writer's stated mood (so the model never argues with it), a **known-people roster** (names and roles aggregated from already-indexed entries, spelling reference only), and the **recurring phrases** seen recently, so the model can mark a quote that repeats one with minor drift.

### Local guards

Nothing the model returns is stored unchecked. After parsing, `finaliseRecord()` (`src/services/entryRecords.ts`) applies, in order:

1. **Vocabulary routing** — near-misses land on the canonical term ("Doom scrolling" → `doomscrolling`); unknown terms go to `other` where the list has one, otherwise are dropped, and are recorded in `unclassified`.
2. **Verbatim quotes** — a quote is kept only if it appears in the entry (whitespace and curly quotes folded) and has at least four words.
3. **Recurring-phrase links** — `matchesRecent` must name a phrase that was actually in the hints.
4. **Roster leakage** — a person is dropped unless their name or role phrase appears in the entry.
5. **Confidence floor** — state values below 0.3 confidence are nulled.

### Repair loop

If the response is not JSON, fails the tolerant schema, or is degenerate (no summary, no domains, or mostly off-vocabulary), the model is asked to fix it: the conversation is extended with its own output and the specific problems, up to `MAX_INDEX_RETRIES` (3) times. An empty response is asked again with the conversation unchanged, because an empty assistant turn is rejected by the API. A still-unusable entry stays unindexed for that run and is reported as failed.

### Failures and reporting

A run never fails silently. `processAllEntries` sorts every error into one of two kinds:

| Kind | Examples | What happens |
|---|---|---|
| About this entry | Unparseable or unusable record after the repair loop; `OUTPUT_TRUNCATED`, `REFUSED`, `CONTEXT_TOO_LARGE` from the provider; the entry's file could not be written | Recorded in `failed` with a one-sentence reason; the run moves on to the next entry |
| About the setup | Invalid API key, rate limit, no connection, no model loaded, a model whose output limit is too low (`OUTPUT_CAP_REJECTED`) | The run stops with an `IndexRunError` carrying the provider's message and what was indexed before it |

Three entry failures in a row (`MAX_CONSECUTIVE_INDEX_FAILURES`) also stop the run, so a broken setup that fails every entry does not bill a whole journal.

`indexingStore` turns the outcome into what the writer sees:

- While running, Insights shows the entry being read and how far it is. On other pages the sidebar does, see [components.md](components.md#sidebar).
- "Already up to date" appears only when no entry needed indexing.
- A run with failures shows "N read, M could not be read" next to the button and a notification naming up to three failed entries and the first reason. All entries marks them "not included" in their detail, with the reason as the tooltip.
- A run that indexed nothing ends in the error state with the reason.
- There is one run at a time for the whole app. `job` records which button started it: Settings shows the outcome only of a rebuild it started, and offers Stop for any run that is going.

### Reading the provider's answer

The non-streaming `sendMessage` of each provider returns the answer text and throws on anything that is not a complete answer:

- **Anthropic**: the answer is every `text` block, read by type. Current Claude models think by default, so a response starts with one or more `thinking` blocks; reading `content[0]` returns nothing. `stop_reason: "max_tokens"` throws `OUTPUT_TRUNCATED`, and `"refusal"` throws `REFUSED`.
- **OpenAI, Venice, local**: `finish_reason: "length"` throws `OUTPUT_TRUNCATED`.

Thinking and reasoning tokens count against the output cap, which is why `entryMetadata` and `titleGeneration` are sized well above the answer itself.

### Models with a small output limit

The 8,000-token indexing cap is more than some older or smaller models can output at all (Claude 3 Haiku, gpt-3.5-turbo and gpt-4-turbo stop at 4,096), and such a model rejects the request outright. Each provider's error translator recognises that rejection (`isOutputCapRejection` in `src/services/llm.ts`) and raises `OUTPUT_CAP_REJECTED`, checked ahead of the context-overflow test because both messages mention maximum tokens.

The dispatcher's `sendMessage` then:

1. Retries the request once at `FALLBACK_OUTPUT_CAP` (4,096).
2. Remembers the lower cap for that `provider:model` for the rest of the session, so a run pays for the rejected request once.
3. If the fallback is rejected too, throws `OUTPUT_CAP_REJECTED` with a message naming the model, the refused limit and the provider's own wording, and telling the writer to choose a different model. This stops an indexing run.
4. If the fallback is accepted but the answer is cut off, throws `OUTPUT_TRUNCATED` naming the model and its 4,096-token limit and recommending a model with a larger one. This fails that entry.

The streaming calls (chat, profile generation) are not retried; a rejected cap there surfaces the same code with the generic "choose a different model" copy.

### Versions and re-indexing

`CURRENT_INDEX_VERSION` bumps whenever the schema or the prompt changes. An entry is **stale** when it is indexed under an older version or its stored record could not be read back. Stale entries are never re-read automatically; "Update insights" on Insights reads them (together with never-indexed and rewritten entries), the list of all entries marks them `legacy`, and the Insights page explains which charts they are missing from.

---

## Profile generation

Orchestrated by `profileStore.generateProfile()` (`src/stores/profileStore.ts`). Before anything runs, the entry list is narrowed by the Profile page's **scope** setting, called "Entries to include" there (all entries, newest N, or last N months), and every step below sees that same list.

The profile is written from the records there are. Entries that need updating are left alone: the page says how many there are and links to Insights, where the writer can update them first.

1. **Local stats** — `computeLocalStats()`: average mood, journaling streak, entry length, reflection depth. No call.
2. **Corpus report** — `buildCorpusReport()` (`src/services/entryRecords.ts`) computes deterministic rollups from the records, never re-estimated: per month, the writer's mood mean/min/max, the indexer's mood, each state's mean over confident values, top emotions, domains, people with how the writer felt afterwards, coping with mean effect, sleep and substances, safety flags; plus a people roster with first/last-seen dates, recurring verbatim phrases with counts, the predictions made, and every safety flag with its date. Rendered as compact markdown. No call.
3. **Summary profile** — `generateProfileFromEntries()` (lightweight): the corpus report plus **brief** records (summary, realisations, safety) for the recent window and one-line **digests** for older entries, fitted to the lightweight model's context window. Output validated by `ProfileResponseSchema`.
4. **Full profile** — `generateFullProfile()` (main): the corpus report plus **standard** records (summary, people, quotes, focal chain, realisations, prediction, safety, observations) for the recent window (last 90 days or newest 60 entries) and digests for the rest, fitted to the main model's window; oldest records are omitted first and the prompt says how many. In **incremental** mode (the default setting) the selected prior profile is sent too and the model revises it with only the records it has not seen, and those of entries that were rewritten and updated since it saw them, which one line of the message names as replacing what it read before; a scope change forces a full write. The evidence rules in `src/services/prompts/fullProfile.ts` tell the analyst how to weigh each field: the writer's mood is primary, quotes are the only verbatim material, observations are leads to confirm by convergence, safety flags are never averaged away.
5. **Persist** — the result becomes a new **version** (`id`, `createdAt`, `scope`, `basedOn`, `isRevision`). Every version is kept; the newest is selected automatically, and the selected version is what the companion reads. See [`data-pipeline.md`](./data-pipeline.md#profile-generation) for storage.

Each phase updates `phase` and `progress` for the UI, and `stopGenerating()` ends the run between or during requests without saving a profile. Turning on private mode calls it. A failed full-profile step keeps the prior full profile rather than dropping it.

---

## Insights

`src/services/insightSeries.ts` turns the stored records into time series for the Insights page: mood points (writer-rated vs inferred) with bucket means, state means at confidence ≥ 0.5, emotion and domain counts with a top-N-plus-other rule, sleep and body events, a window summary and the safety rows. Buckets come from `src/utils/timeSeries.ts` (week → days, month → weeks, year and all-time → months). The charts involve no model; only the page's "Update insights" button does, and only when it is pressed. It counts the entries for which `needsInsight()` is true, over the whole journal, and a line under the period says how many of them are in the period on show. The charts work offline. In private mode the page is hidden along with the other AI-derived surfaces.

---

## Private mode

While private mode is on, nothing the writer has written is sent to a provider. Turning it on also ends what is under way:

| Work | How it ends |
|---|---|
| A reply in a conversation, arriving or still being prepared | `chatStore` watches the setting and aborts it. Words that had arrived are kept and marked `unfinished: "stopped"`; a reply with none is removed. No error is shown. |
| The request for a conversation's title | The same. The title is not used. |
| One entry being indexed | `journalStore.reindexEntry` watches the setting |
| An index run, or a profile being written | `PrivateModeSection` calls `indexingStore.abort()` and `profileStore.stopGenerating()` |

New work is refused in the stores: `startReply`, `reindexEntry`, `processEntries` and `generateProfile`. Who owns a reply is described in [`state-management.md`](./state-management.md#chatstore).

---

## Chat context assembly

`assembleContext()` (`src/services/contextAssembler.ts`) builds the system prompt and message history for chat sessions. It is a **pure function** with clean ordering:

1. **Base system prompt** — the active therapy agent's system prompt (see [Therapy agent selection](#therapy-agent-selection)) plus today's date.
2. **The items chosen on "What nopy reads"**, in the writer's order. There are three kinds:
   - the **profile**: the selected version's full markdown (or its summary as a fallback), then its recurring themes;
   - **recent entries**: a markdown table of entries that have insights (title, date, mood, tags, summary), newest first, capped by the `journalIndexLimit` setting. The structured `insight` record is not part of it;
   - **notes** the writer wrote for the companion: title and text, without their tags.
3. **Focused entry context** — if the conversation is about an entry, that entry's full content is injected, as it reads when the message is sent (see [`data-pipeline.md`](./data-pipeline.md#conversations-and-their-entries)).
4. **Session summary** — a session with a `summary` and more than 20 messages has it put in front as a synthetic user and assistant message. Nothing writes that summary at present.
5. **Message history** — the session's messages, truncated from the oldest when the token budget is exceeded. A question that got no answer is followed by the writer's next one; `useChatSend` joins neighbours from the same side into one message, because some local models refuse two in a row.

The function has explicit **token budgeting** — it estimates token usage and drops the oldest messages first when the history exceeds the budget. The token estimator is at `src/utils/tokenEstimator.ts`.

**What is left out.** The items the writer chose on "What nopy reads" (`/context`) go in after the base prompt, in their order there. Room for them is the model's window less the longest reply (`maxOutputTokens`) and a share kept for the conversation (`conversationReserve()`). An item that would go past it is skipped, and the ones after it are still tried. The page's meter does not work this out for itself: `fitPrompt()` (`components/context/promptFit.ts`) asks `buildSystemPrompt()`, below.

It is made of two parts: `buildSystemPrompt()` (1 to 3), which also reports which of the chosen items had room, and `fitMessages()` (4 and 5), which also reports how many of the oldest messages did not. Both are pure.

The line under the message box and the panel it opens, both in `ReadingLine`, say what the next message will carry by calling the same two. `readingWords.ts` only puts the answer into words. Of the recent entries the line says "summaries of 30 entries", because entries without insights are passed over and no entry's own text is sent. `components/chat/companionPrompt.ts` gathers what they need: `currentSources()` when a message is sent, `useSources()` to follow every change on the page. To change what goes into a prompt, change it there or in `contextAssembler.ts`, never in one of the two callers. The copy of the entry comes from `currentEntryContext()` in `conversationLinks.ts` for both.

Anthropic and Venice reuse a prompt they have just seen and charge less for it, so any change to the text or its order costs the writer money.

Tests: `src/__tests__/services/contextAssembler.test.ts` for the prompt, and `src/__tests__/integration/companion.test.tsx`, which compares the panel's names with the request that is sent.

---

## Therapy agent selection

The live chat agent's therapeutic frame is user-selectable. The registry at `src/services/prompts/therapists/` maps a `TherapyType` key to a full `TherapyAgent` definition (label, description, `systemPrompt`). `promptFor()` in `src/components/chat/companionPrompt.ts` takes `therapyType` from the settings, calls `getTherapyPrompt(therapyType)`, and passes the result as the base system prompt to `assembleContext()`.

```
src/services/prompts/therapists/
├─ index.ts   → TherapyType union, TherapyAgent interface, THERAPIES record,
│               DEFAULT_THERAPY, getTherapyPrompt(type), listTherapies()
├─ cbt.ts     → CBT_SYSTEM_PROMPT  (structured CBT session, cognitive restructuring)
└─ act.ts     → ACT_SYSTEM_PROMPT  (psychological flexibility, defusion, values, workability)
```

The selection is persisted on the `therapyType` field of the settings store. When the field is absent, `getTherapyPrompt(undefined)` falls back to `DEFAULT_THERAPY` (`'cbt'`).

The UI control lives in `src/components/settings/sections/TherapySection.tsx`. Only the live chat agent prompt swaps; the profile generator remains framework-neutral.

### Adding a new therapy type

1. Create `src/services/prompts/therapists/<name>.ts` exporting a `<NAME>_SYSTEM_PROMPT` constant.
2. In `src/services/prompts/therapists/index.ts`: import it, widen the `TherapyType` union, add a `THERAPIES` entry with `id`, `label`, `shortLabel`, `description`, and `systemPrompt`.
3. Add a test case to `src/__tests__/services/therapyRegistry.test.ts`.
4. Nothing else changes — the settings UI and store pick up the new entry automatically.

---

## Shared utilities

### `parseLLMJson<T>(raw, schema)`

**File**: `src/services/parseLLMJson.ts`

Strips markdown fences and trailing prose, `JSON.parse`s, pipes through `schema.safeParse()`, and throws `LLMParseError` (carrying the raw text and the zod issues) on failure. Every structured call site uses it; the indexer's repair loop reads the issues off the error to tell the model what to fix.

### Token limits and context windows

**File**: `src/services/models.ts`

`TOKEN_LIMITS` holds the output caps per operation (`entryMetadata: 8000`, `profileNarrative: 4000`, `fullProfile: 10000`, `titleGeneration: 1024`). They are ceilings, not spend; the two short tasks leave room for the thinking that current models do by default. `getModelContextWindow()` resolves the active model's context window (manual override → LM Studio's reported window → provider-reported window → LiteLLM catalog → static map → provider default); the profile steps use it to decide how many records fit. The LiteLLM catalog is there only for somebody who has set up a hosted provider: `modelCatalogStore` fetches it for nobody else, and never in private mode.

The provider-reported layer matters for Venice: its `/models` response carries each text model's real usable window at `model_spec.availableContextTokens` (e.g. 1M for the Kimi models), which LiteLLM doesn't index under Venice's ids. `useVeniceModels` records those windows into `modelCatalogStore` on fetch, so the meter on "What nopy reads" and message budgeting use the true number instead of the conservative Venice default.

### Prompt templates

**Directory**: `src/services/prompts/`

| File | Operation |
|---|---|
| `entryMetadata.ts` | `buildEntryIndexSystemPrompt()` and `buildEntryIndexUserMessage()` for indexing |
| `profileNarrative.ts` | Summary profile system prompt |
| `fullProfile.ts` | `FULL_PROFILE_SYSTEM` (first write) and `FULL_PROFILE_REVISE_SYSTEM` (incremental revision), sharing one set of evidence rules |
| `voice.ts` | Tone preamble shared by the human-facing prompts (not the indexer) |
| `therapists/*` | Chat agent registry and prompts |

---

## File reference

| Concern | File |
|---|---|
| Provider dispatcher and role resolution | `src/services/llm.ts` |
| Provider wrappers | `src/services/anthropic.ts`, `src/services/openai.ts`, `src/services/venice.ts`, `src/services/localServer.ts` |
| Indexing, repair loop, both profile generators, local stats | `src/services/entryProcessor.ts` |
| Record guards, roster, recurring phrases, corpus report, record rendering and budget fitting, scope | `src/services/entryRecords.ts` |
| Insights time series | `src/services/insightSeries.ts`, `src/utils/timeSeries.ts` |
| Context assembly | `src/services/contextAssembler.ts` |
| LLM JSON parser | `src/services/parseLLMJson.ts` |
| Token limits and context windows | `src/services/models.ts` |
| Prompt templates | `src/services/prompts/*.ts` |
| Index and profile schemas | `src/schemas/journal.ts`, `src/schemas/profile.ts` |
| Profile generation orchestration and version history | `src/stores/profileStore.ts` |
| Tests | `src/__tests__/services/{entryProcessor,entryRecords,structuredIndex,insightSeries,contextAssembler}.test.ts`, `src/__tests__/stores/profileHistory.test.ts` |
