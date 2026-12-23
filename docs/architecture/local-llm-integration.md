# Local LLM Integration

Run nopy entirely on your own Mac, with no data leaving the machine.

**Audience:** technical users and contributors. For the pipeline, which is the same for every provider, see [`llm-pipeline.md`](./llm-pipeline.md).

**Contents**

- [Overview](#overview)
- [What you need](#what-you-need)
- [Setup walk-through](#setup-walk-through)
- [The surface area it touches](#the-surface-area-it-touches)
- [Security & local data](#security--local-data)
- [Provider switching](#provider-switching)
- [Errors you might see](#errors-you-might-see)
- [What still goes to a hosted provider](#what-still-goes-to-a-hosted-provider)
- [Verification](#verification)
- [Limitations](#limitations)

---

## Overview

**Local mode** routes every AI call in nopy — chat, journal indexing, profile generation, title generation — to a model running on your Mac via [LM Studio](https://lmstudio.ai/). No prompts, journal entries, summaries, or psychological profile content leave your machine in this mode.

What it isn't: an embedded model. nopy doesn't ship inference code itself; LM Studio handles the model loading, quantization, and Metal-accelerated inference. nopy just speaks LM Studio's OpenAI-compatible HTTP API on `http://localhost:1234/v1`. If LM Studio isn't running, the AI features sit idle and the UI tells you what to do.

The same chat UX, settings layout, and journal flow apply in both modes — toggling provider in Settings is meant to feel like flipping a switch, not entering a different app.

## What you need

- **A computer with ≥ 16 GB RAM** for the recommended model. nopy's local mode is written with Macs in mind; LM Studio also runs on Windows and Linux.
- **[LM Studio](https://lmstudio.ai/)** installed and the local server enabled.
- **One model loaded** in LM Studio. Recommended for 16 GB Macs:
  - **Gemma 4 E4B (Q4_K_M)** — ~5 GB resident, good quality. Default we guide users toward.
  - **Gemma 4 E2B (Q4_K_M)** — ~2 GB resident, fallback for older M1 Air-class machines.

### A note on which LM Studio endpoint we use

LM Studio exposes **two** HTTP APIs when "Start Server" is clicked:

| Endpoint | Path | Request shape | Used by nopy? |
|---|---|---|---|
| OpenAI-compatible | `/v1/chat/completions`, `/v1/models` | Standard OpenAI (`messages: [{role, content}]`, `stream: true`, etc.) | **Yes** |
| LM Studio native REST API | `/api/v1/chat`, `/api/v1/models` | LMS-specific (`system_prompt: string`, `input: string`) | Only `/api/v1/models`, to learn how much text the loaded model can take |

We use the **OpenAI-compatible** path because it's the cross-tool standard — the same client code works against Ollama, llama.cpp's server, and any other OpenAI-compatible runtime. LM Studio's "use in code" snippets sometimes default to the native REST API; if you copy one of those URLs (`http://localhost:1234/api/v1`) into nopy's Base URL field, the normalizer will quietly rewrite it to `http://localhost:1234/v1` so the request still reaches the right endpoint.

## Setup walk-through

If you prefer to skip the in-app card, here's what it walks you through:

1. **Install LM Studio.** From [lmstudio.ai](https://lmstudio.ai/). "Download LM Studio" in nopy's settings opens the same address in the system browser.
2. **Open the Developer tab and click "Start Server".** LM Studio's server starts on `http://localhost:1234`. nopy checks when Settings opens and when the Base URL changes, not in between, so press **Check again** afterwards. The status turns from "LM Studio isn't running" to "Running, but no model loaded".
3. **Search for and load a model.** In LM Studio, search "Gemma 4 E4B", click **Download** (one-time, ~5 GB), then **Load** in the right-hand pane.
4. **In nopy, go to Settings → Provider and choose Local.** If one model is loaded and none is set, nopy picks it and the status says "Ready".
5. **Otherwise choose the "Main model".** The list comes from `GET /v1/models`. "Custom…" lets you type a name that is not loaded yet. Common ids look like `google/gemma-4-e4b` or `lmstudio-community/Gemma-2-2B-it-GGUF`. The exact string LM Studio reports is what the API expects.
6. **"Lightweight model"** can stay on "Use main model".

That's it. Send a message; the reply comes from your local model. Press "Update insights" on Insights; entries are read by the same model.

## The surface area it touches

Concretely, here is everything local mode affects:

**Settings store** — four fields persisted in `localStorage` under `nopy-settings`:

| Field | Default | Purpose |
|---|---|---|
| `provider` | `'anthropic'` | Active provider. `'local'` is what this page describes. |
| `localBaseUrl` | `'http://localhost:1234/v1'` | Where to find LM Studio's OpenAI-compatible endpoint. |
| `localModel` | `''` | The exact model id LM Studio reports, for replies and the full profile. |
| `localLightweightModel` | `''` | For insights, the profile's summary and conversation titles. Blank means the main model. |

**Network egress in local mode**:

- `POST {localBaseUrl}/chat/completions` — chat send, title generation, entry summarisation, profile narrative, full profile (all routed through `services/localServer.ts`).
- `GET {localBaseUrl}/models` — settings-page probe (drives the status indicator and the model list). What nopy reads and the companion ask too, to know the model's size.
- `GET {host}/api/v1/models` — LM-Studio-only probe for the loaded model's context length (sibling of `/v1`, not nested). 404s silently for Ollama / non-LM-Studio runtimes — no warning is shown if the endpoint isn't there.
- One outbound call to `https://lmstudio.ai/` — only when you click **Download LM Studio** in the onboarding card. Opens via `tauri-plugin-opener` in the system browser.

**Zero requests to `api.anthropic.com`** while in local mode. You can verify this in the DevTools Network tab — see [Verification](#verification) below.

**Code paths**:

- Chat send: `ChatView.tsx` → `useChatSend.ts` → `services/llm.ts` → `services/localServer.ts` → `fetch(localhost:1234)`.
- Indexing: `entryProcessor.ts` (called from `journalStore.processEntries` and `journalStore.reindexEntry`) → `services/llm.ts` → `services/localServer.ts`.
- Settings UI: `ApiSection.tsx` mounts `LocalBlock.tsx`, which uses `useLocalModels()` to probe and `LocalOnboardingCard.tsx` for the install flow.

**Files written**: the same as with any provider (see [`filesystem-layer.md`](./filesystem-layer.md#what-is-in-a-journal-folder)). No local-provider-specific files are created.

**Tauri capabilities** (in `src-tauri/capabilities/default.json`):
- `opener:default` — powers the "Download LM Studio" link.
- `http:default` scoped to `http://localhost:*`, `http://127.0.0.1:*`, and `http://0.0.0.0:*` — lets the LM Studio fetches go through Rust's reqwest (`tauri-plugin-http`) instead of the WebView's fetch. Without this, the WebView blocks responses from LM Studio because LM Studio doesn't send `Access-Control-Allow-Origin` headers (CORS), even though the request itself succeeds. Routing through Rust bypasses the browser's same-origin policy entirely.

## Security & local data

What's **guaranteed**:

- In local mode, prompts and replies go only to the address in Settings. `services/llm.ts` resolves `provider === 'local'` to `services/localServer.ts`, which fetches that address and no other. There is no fall-through to a hosted provider.
- In the desktop app that address can only be this computer: the `http:default` scope above allows `localhost`, `127.0.0.1` and `0.0.0.0`. A browser build has no such limit, so there the writer's choice of address decides.
- The Anthropic API key field is *hidden* in local mode (the UI mounts `LocalBlock` instead of `AnthropicBlock`), but more importantly the dispatcher's routing is provider-driven, not key-driven — even if you had a stale key in the store, no Anthropic call can fire while `provider === 'local'`.
- nopy does not phone home. In local mode, or with no provider set up, it makes no request of its own to another computer. The typefaces come with the app (`src/fonts.css`), and the public list of model sizes is fetched only for a hosted provider that is set up, never in private mode (`mayFetch` in `modelCatalogStore.ts`). `src/__tests__/integration/noRequestsOfItsOwn.test.tsx` visits every page to check it. "Download LM Studio" opens a page in the system browser through `tauri-plugin-opener`.
- The chat-context assembler (`src/services/contextAssembler.ts`) is provider-agnostic — the same `{ system, messages }` shape feeds both providers. There's no place for local-mode prompts to leak through an Anthropic-only code path.

What's **not** guaranteed:

- LM Studio is third-party software. nopy doesn't control what LM Studio does with the prompt before passing it to the model. Refer to LM Studio's own privacy policy.
- Model output quality. Gemma 4 E4B (Q4) is a smart small model, but it produces noticeably less polished profiles than a large hosted model. This is an opt-in trade.
- Hallucination protection. Local models hallucinate too. The journal-content grounding in `contextAssembler.ts` is the same defence for both providers — strong but not perfect.
- Latency. A local model takes one request at a time. The post-chat title-generation call queues behind the chat itself, so titles appear with a slight delay on slower models.

## Provider switching

- **Toggling Anthropic ↔ Local** flips `settings.provider` and re-mounts the per-provider settings block. **Your other settings are preserved** — the API key, the local base URL, and the local model name persist independently. Toggling back doesn't clobber either side's setup.
- **Mid-session switch.** If you switch provider while a chat session has messages, future sends use the new provider. Messages do not record which provider wrote them, so a session can contain mixed-provider replies — that's fine for chat coherence, but worth knowing if you're auditing.
- **Mid-stream switch.** If you switch provider while a chat reply is streaming, the active stream finishes on the original provider (the dispatcher already resolved which module to call). The next message goes to the new provider.

## Errors you might see

`services/llm.ts` exports a single `LlmError` class with stable codes. A reply that fails says so **inline**. A **notice** is added only when its conversation is not on the page:
1. **Inline** — under whatever had arrived of the reply, with "Try again" below it. The message is kept in the reply's `error` field, not in its text, so it is never sent to a model as something the companion said.
2. **Notice** — names the conversation. It shows in the open sidebar, or under the page header when that is folded (`NoticeStack` renders `NotificationCard` for each item in `useNotificationStore`). Coral left-border accent for errors. Auto-dismisses after 8 seconds; click `×` to dismiss earlier.

| Code | When it fires | What the UI says |
|---|---|---|
| `CONNECTION_REFUSED` | `fetch` throws (LM Studio's server isn't running, or the URL is wrong). | "Couldn't reach your local AI. Open LM Studio and click Start Server in the Developer tab." |
| `NO_MODEL_LOADED` | LM Studio returns 400 or 404 from `/chat/completions` and the reason is not the prompt's size. | "LM Studio is running but no model is loaded. Open LM Studio, search for a model (e.g. Gemma 4), click Download, then Load." |
| `MODEL_NAME_MISMATCH` | Has copy, but nothing raises it. Settings compares the name with `/v1/models` and says "Model name doesn't match a loaded model". | "The model name in Settings doesn't match any model loaded in LM Studio. Update the model name or load that model in LM Studio." |
| `NO_MODEL_CONFIGURED` | The main model for the provider is blank. Caught by the dispatcher *before* any network call. | "Pick a local model in Settings before sending a message." |
| `TIMEOUT` | The probe call (`GET /v1/models`) doesn't respond within 2 seconds. | "Local AI didn't respond in time. Make sure LM Studio is running and a model is loaded." |
| `INVALID_API_KEY` | The provider returns 401 (wrong or revoked key). | "Your API key isn't valid. Update it in Settings." |
| `RATE_LIMITED` | Provider returns 429. | "Too many requests. Wait a moment and try again." |
| `CONTEXT_TOO_LARGE` | Provider returns 400 with a context-length signal **OR** sends a `data: {"error": "..."}` SSE event mid-stream mentioning context. The localServer parser sniffs both shapes for "context size", "context length", "n_keep" and similar phrases. | "Your prompt is too large for this model's context window. In LM Studio, click Eject and re-load the model with a larger Context Length (Tools → Model loader). For long conversations, load a model with at least 32k context." |
| `OUTPUT_TRUNCATED` | The answer stopped at the output limit (`finish_reason: "length"`). Not raised for a streamed reply. | Names the model and the limit it had. |
| `OUTPUT_CAP_REJECTED` | The model cannot write answers as long as the task needs. See [`llm-pipeline.md`](./llm-pipeline.md#models-with-a-small-output-limit). | Names the model and says to choose another in Settings → Provider. |
| `REFUSED` | Anthropic reports that the model declined. | "The model declined to answer this request." |
| `UNKNOWN` | Anything else. | What the server said, or "Something went wrong with the AI request. Check the console for details." |

## What still goes to a hosted provider

In local mode, to a hosted AI provider: **nothing**.

The Anthropic SDK module (`services/anthropic.ts`) is still imported by `services/llm.ts` as a peer to `services/localServer.ts`, but it's never invoked while `provider === 'local'`. The dispatcher routes by provider, not by what's "available". You can confirm this empirically — see Verification.

## Verification

Open Chrome DevTools (or the WKWebView equivalent in a Tauri build) → **Network** tab. Then:

1. **In Local mode, send a chat message.** You should see a `POST` to `http://localhost:1234/v1/chat/completions` and zero requests to `api.anthropic.com`.
2. **Press "Update insights" on Insights.** Same — only `localhost:1234` requests; nothing goes to Anthropic.
3. **Generate a profile in `ProfileView`.** Two `POST`s to `localhost:1234`: the summary, then the full text. Still zero Anthropic.
4. **Toggle back to Anthropic and repeat.** Now you'll see `api.anthropic.com` traffic and zero `localhost:1234` traffic.

Combined with the dispatcher's unit tests in `src/__tests__/services/llm.test.ts` (which assert provider routing), this shows that in local mode the writer's words go to the local model and to no hosted provider. The Network tab also shows the two requests named under [Security & local data](#security--local-data).

## Limitations

- **One model at a time.** LM Studio's constraint, not nopy's. Switching models requires unloading and loading in LM Studio.
- **No set-up help for Ollama.** The OpenAI-compatible client in `services/localServer.ts` *can* point at Ollama (`http://localhost:11434/v1`) — just paste that URL into the Base URL field. The card in Settings only describes LM Studio.
- **No embedded inference.** nopy does not include a model or anything to run one.
- **Quality.** The full profile asks for up to 10,000 tokens of careful writing. On Gemma 4 E4B Q4 it comes out shorter and less nuanced than from a large hosted model. The provider is one choice for everything; it cannot be set per task.
- **Multi-byte streaming**. SSE chunks split mid-codepoint occasionally; `services/localServer.ts` uses `TextDecoder({ stream: true })` and is unit-tested for this case. If you see corrupted CJK or emoji in streamed responses, file an issue with the model id and prompt — it's almost certainly a parser regression.

