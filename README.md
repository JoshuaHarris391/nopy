<h1 align="center">nopy</h1>

<p align="center">
  <strong>A quiet, local-first journal that thinks with you.</strong><br/>
  <sub>Your words live on your machine as plain Markdown. The AI features run through your own API key from the provider you choose — Anthropic, OpenAI, Venice, or a local model — nothing in between, no accounts, no servers of ours.</sub>
</p>

<h3 align="center">
  🌿 <a href="https://nopy-site.vercel.app/">nopy-site.vercel.app</a>
</h3>

<p align="center">
  <a href="https://nopy-site.vercel.app/"><img src="https://img.shields.io/badge/website-nopy--site.vercel.app-5b7f5e?style=for-the-badge" alt="Website"></a>
  <a href="https://github.com/JoshuaHarris391/nopy/releases/latest"><img src="https://img.shields.io/github/v/release/JoshuaHarris391/nopy?style=for-the-badge&color=863bff&label=version" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/JoshuaHarris391/nopy?style=for-the-badge&color=89b4fa" alt="License"></a>
  <a href="#"><img src="https://img.shields.io/badge/macOS_%7C_Linux_%7C_Windows-supported-a6e3a1?style=for-the-badge" alt="Platforms"></a>
  <a href="#"><img src="https://img.shields.io/badge/built_with-Tauri_%7C_React_19-47bfff?style=for-the-badge" alt="Stack"></a>
</p>

![nopy psychological profile](assets/img/profile.png)

---

## A cosy place to think

Nopy is a journal you keep on your own machine. Entries are plain Markdown files in a folder you choose — readable in any editor, grep-able, backup-able, yours. When you want to go deeper, a gentle AI companion — grounded in CBT and ACT — can sit with the page alongside you, notice patterns over time, and ask better questions than a blank screen ever will.

There is no nopy server. There is no account. There is no telemetry. What you write leaves your laptop only when you use the AI — and then it goes straight to your chosen provider's API through your own key. Point it at a model on your own computer instead and your words don't leave it at all.

## Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| **Node.js** | 20 LTS (v20.x) | [nodejs.org](https://nodejs.org/) or via [nvm](https://github.com/nvm-sh/nvm) |
| **npm** | 10.x (bundled with Node 20) | Comes with Node.js |
| **Rust** | Latest stable | [rustup.rs](https://rustup.rs/) (required for the Tauri desktop app) |

### Recommended: use nvm

```bash
# Install nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash

# Install and use the correct Node version (reads .nvmrc)
nvm install
nvm use
```

## Quick start

```bash
# Clone the repo
git clone https://github.com/JoshuaHarris391/nopy
cd nopy

# Switch to the correct Node version (if using nvm)
nvm use

# Install dependencies
npm install
```

### Run as a desktop app (recommended)

```bash
npm run tauri dev
```

Opens a native window that can save to disk. The first time, nopy asks where your journal should live. After that it opens the journal by itself, or asks which one when you have several. You can change it in **Settings → Journal**.

#### macOS: "nopy is damaged and can't be opened"

The macOS binary isn't code-signed yet, so Gatekeeper may quarantine it and show
**"nopy" is damaged and can't be opened. You should move it to the Bin.** The app is
fine — this is just the unsigned-binary warning. Clear the quarantine attribute, then
reopen it:

```bash
xattr -dr com.apple.quarantine /Applications/nopy.app
```

Adjust the path if you keep the app somewhere other than `/Applications`.

### Run in the browser (no file system access)

```bash
npm run dev
```

Open `http://localhost:5173`. Entries are stored in browser IndexedDB only.

## A look inside

Write a daily entry, with mood and word-count at a glance:

![nopy editor](assets/img/editor.png)

Then sit down with the AI companion to make sense of what you wrote:

![nopy chat](assets/img/chat.png)

## Privacy & your data

Nopy separates cleanly into two layers, and we'd rather be upfront about both than hand-wave at "privacy-first."

**What stays fully local, always**

- Your journal entries — stored as `.md` files in the folder you pick (desktop app) or in browser IndexedDB (web).
- What nopy has noted about an entry — stored in the entry's own `.md` frontmatter, so it travels with the journal.
- Your psychological profiles — every generated version kept as JSON on disk under `profiles/`, never synced anywhere.
- Your AI provider API key (Anthropic, OpenAI, or Venice) or local server URL — saved locally, used only to make calls directly from your machine to the provider you picked.
- App state, preferences, session history — all on-device.

**What gets sent to your AI provider, and only then**

When you talk to the companion or update insights, nopy sends the relevant text (that entry, or your message, the conversation so far and what the companion reads) to your chosen provider's API using your key. Writing a profile sends what nopy has noted about your entries, which includes their titles and short quotes from them, and the profile in use when you revise it. It does not send the entries themselves. Nothing you have written is sent otherwise — not when you type, and not when you save. **What nopy reads**, opened from the companion, shows and changes what goes along with your messages: your profile, a table of recent entries, and notes you write for it. A conversation about an entry also carries that entry's full text. After the first reply nopy asks the lightweight model for a short title, from the start of the first messages. You can use nopy as a plain Markdown journal and never send a word of it anywhere.

You pick the provider: **Anthropic**, **OpenAI**, **Venice**, or a **local model via LM Studio** — and with a model on your own computer, your text stays there. The desktop app can reach a local model only on this computer. In a browser, nopy uses whatever address you give it. For the cloud providers, each one's own data policies apply to that slice of traffic. The notes below cover Anthropic, the default; if you use OpenAI, see [OpenAI's policies](https://openai.com/policies/); if you use Venice, see [Venice's privacy architecture](https://venice.ai/privacy#privacy-architecture).

- **Not used for training.** Under Anthropic's Commercial Terms, API inputs and outputs are not used to train their models. ([Commercial Terms](https://www.anthropic.com/legal/commercial-terms))
- **Short retention by default.** Anthropic retains API inputs and outputs for up to **30 days**, after which they are deleted, unless flagged by their automated trust & safety systems (in which case retention may extend up to 2 years for safety review). ([Privacy Policy](https://www.anthropic.com/legal/privacy))
- **Zero Data Retention available.** Qualifying organisations can enable **Zero Data Retention (ZDR)** on their Anthropic account, which means API inputs and outputs are not retained past the response. If you have ZDR enabled on your Anthropic account, nopy's AI features automatically inherit it — nopy doesn't override anything. ([ZDR details](https://privacy.anthropic.com/en/articles/10440198-what-is-zero-retention-mode))

If any of this ever changes upstream, the source of truth is Anthropic's policy pages linked above — not this README.

For **Venice**, [Venice's privacy architecture](https://venice.ai/privacy#privacy-architecture) is the source of truth for what it logs, retains or processes; nopy makes no additional claims about it, and the same "only the text you send" rule above applies.

**What nopy fetches for itself**

Without an AI provider, or with a model on your own computer, nothing: nopy contacts no other computer. Its typefaces come with the app.

If you use Anthropic, OpenAI or Venice, two requests carry nothing you have written. When you open the companion or What nopy reads, nopy downloads a public list of model sizes from GitHub, at most once a week. And once you have entered a key, Settings asks that provider which models it offers. In private mode nopy makes neither request. As with any request, the other side sees your internet address.

**Private mode** is a switch in Settings. While it is on, nothing you have written is sent to an AI provider, and a reply, an update of insights or a profile under way is stopped. The companion, What nopy reads, Insights and Profile are hidden, and so are the tags on your entries, and summaries and details in All entries. Moods stay. Nothing is deleted: it is all there when you switch private mode off.

**Want zero AI involvement?** Leave the API key blank. Nopy still works as a markdown journal with mood tracking and the writing surface, and nothing you write is sent anywhere.

## Tech stack

- **React 19** + **TypeScript** — UI framework
- **Vite** — build tool and dev server
- **Tailwind CSS** — utility-first styling
- **Tauri** — lightweight desktop shell (Rust) for native file system access
- **Zustand** — state management, kept in IndexedDB, local storage and your journal folder
- **AI providers** — bring your own: Anthropic (defaults to Claude Sonnet 4.5 for chat, Claude Haiku 4.5 for insights and summaries), OpenAI, Venice, or a local model via LM Studio. Uses the `@anthropic-ai/sdk` and `openai` SDKs; Venice is OpenAI-compatible, so it reuses the `openai` SDK pointed at Venice's base URL.

## Features

- **Journal** — a Markdown editor that saves as you write, with a mood and a date. Entries gather into months, and months into books on the **Shelf**
- **All entries** — every entry in one list, to search and to filter by year and month
- **Companion** — conversations with streaming replies, in a style you choose: CBT or ACT. **Talk it through** starts one from an entry
- **What nopy reads** — choose what the companion is given, and in what order, and see how much room it takes
- **Insights** — charts of mood, inferred states, emotions, sleep, body and life areas, worked out on your machine. They come from one record per entry (mood, states, emotions, people, verbatim quotes, coping, body, safety), which an AI model writes when you press **Update insights** and which is stored in the entry's own frontmatter
- **Profile** — a clinical-style formulation written from those records. Choose which entries to include, revise it or start fresh, and go back to any earlier version
- **Private mode** — hides everything that uses AI, and sends nothing you have written
- **Multiple AI providers** — use Anthropic, OpenAI, Venice, or a local model via LM Studio — or none at all
- **Local-first storage** — entries and their insights saved as `.md` files to a directory you choose; profiles, conversations and notes beside them
- **Privacy by design** — no cloud, no telemetry, no accounts

## Pages

| Page | Address | In private mode |
|---|---|---|
| Journal: the current month | `/journal`, which leads to `/journal/books/:year/:month` | shown |
| Shelf: your years as books | `/journal/books` | shown |
| All entries | `/journal/list` | shown, without tags, summaries and details |
| An entry | `/journal/:id`, `/journal/new` | shown, without insights and Talk it through |
| Conversations with the companion, and a box to start one | `/chat` | hidden |
| A conversation | `/chat/:id` | hidden |
| What nopy reads | `/context` | hidden |
| Insights | `/insights` | hidden |
| Profile | `/profile` | hidden |
| Settings | `/settings` | only Appearance, Private mode, Journal and About, and a note that insights and profile are paused |

A hidden page's address leads back to the journal.

## Available scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the browser dev server with hot reload |
| `npm run build` | Type-check and build for production (output in `dist/`) |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint to check code style |
| `npm run tauri dev` | Run the desktop app with hot reload |
| `npm run tauri build` | Build the desktop app for distribution |

## Testing

The test suite uses [Vitest](https://vitest.dev/) and covers schemas, utilities, service helpers, stores, hooks, and a few end-to-end integration flows. Tests are focused on behaviour (inputs → expected outputs) rather than coverage metrics.

### Running tests

```bash
# Run all tests once
npm test

# Run in watch mode (re-runs on file change)
npm run test:watch
```

On Node 25 and later, switch off Node's own web storage, which takes the place of the one the tests bring:

```bash
NODE_OPTIONS=--no-experimental-webstorage npm test
```

### Test structure

Tests live in `src/__tests__/`, mirroring the source tree:

| File | What it covers |
|------|---------------|
| `schemas/journal.test.ts` | Zod validation + AI output coercion for mood, tags, summary |
| `schemas/profile.test.ts` | Profile schema validation and framework catch defaults |
| `schemas/frontmatter.test.ts` | Frontmatter parsing with optional field defaults |
| `services/fs.test.ts` | `slugify`, `entryToMarkdown`, `parseMarkdown`, `extractDateFromFilename` |
| `services/entryProcessor.test.ts` | `computeLocalStats` — mood averaging, streak, reflection depth |
| `services/contextAssembler.test.ts` | Context assembly — token budgeting, message truncation, profile injection |
| `services/llm.test.ts` | Provider-agnostic LLM request dispatch |
| `services/localServer.test.ts` | LM Studio local server client |
| `services/venice.test.ts` | Venice provider client (OpenAI-compatible) |
| `services/chatPersistence.test.ts` | Chat history persistence (NDJSON) |
| `services/therapyRegistry.test.ts` | Therapy agent registry (CBT / ACT) |
| `stores/settingsStore.test.ts` | Settings store and per-provider model selection |
| `hooks/useLocalModels.test.ts` | Fetching the available local model list |
| `integration/journalToChat.test.tsx` | End-to-end journal entry → chat flow |
| `integration/chatStreamRender.test.tsx` | Streaming chat rendering |

(The table above is representative, not exhaustive — see `src/__tests__/` for the full set.) Live calls to external AI providers are mocked rather than hit directly. The suite favours functional flow tests over exhaustive edge-case matrices.

## Configuration

1. **Journal location** — the desktop app asks for it the first time it starts. Your entries are saved there as Markdown files.
2. **AI provider** — optional. In **Settings → Provider** choose Anthropic, OpenAI, Venice or Local, then enter an API key and pick the models. A local model needs LM Studio's address and a model name, and no key. The companion, Insights and Profile need a provider; your key is saved on your computer.

## Documentation

See the [`docs/`](docs/README.md) folder for the architecture docs (data pipeline, LLM pipeline, filesystem layer, state management, components), design notes and feature specs.

## License

See [LICENSE](LICENSE) for details.

nopy comes with four typefaces: Lora, Source Sans 3, Source Serif 4 and JetBrains Mono. They are under the [SIL Open Font License 1.1](public/typeface-licenses.txt), which travels with the app.
