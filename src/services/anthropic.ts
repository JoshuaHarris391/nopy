import Anthropic from '@anthropic-ai/sdk'
import { LlmError, LLM_ERROR_MESSAGES, isOutputCapRejection } from './llm'
import type { ChatUsage } from '../types/chat'

let clientInstance: Anthropic | null = null
let currentApiKey = ''

/**
 * Ephemeral (5-minute) cache marker. A chat re-sends the same large system
 * prompt and the same growing history on every turn, so caching the prefix
 * means each turn only pays full input price for the newest user message and
 * the reply — the rest is served at ~0.1x. The 5-minute TTL is refreshed on
 * every turn, so it stays warm throughout an active conversation.
 */
const CACHE_CONTROL = { type: 'ephemeral' } as const

/**
 * Build the cached `system` + `messages` for a chat request. Two prefix
 * breakpoints (max is 4):
 *   1. the system block — the session-stable preamble (therapy prompt +
 *      profile + index + focused entry), read on every follow-up turn;
 *   2. the last message — the multi-turn pattern: each turn writes a cache
 *      entry covering `system + history + new message`, the next turn reads it.
 * Non-final messages keep plain-string content (no marker).
 */
function buildCachedRequest(
  system: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
): { system: Anthropic.TextBlockParam[]; messages: Anthropic.MessageParam[] } {
  const cachedSystem: Anthropic.TextBlockParam[] = [
    { type: 'text', text: system, cache_control: CACHE_CONTROL },
  ]
  const lastIndex = messages.length - 1
  const cachedMessages: Anthropic.MessageParam[] = messages.map((m, i) =>
    i === lastIndex
      ? { role: m.role, content: [{ type: 'text', text: m.content, cache_control: CACHE_CONTROL }] }
      : { role: m.role, content: m.content },
  )
  return { system: cachedSystem, messages: cachedMessages }
}

export function getClient(apiKey: string): Anthropic {
  if (clientInstance && currentApiKey === apiKey) {
    console.log('[anthropic] getClient: reusing existing client')
    return clientInstance
  }
  console.log('[anthropic] getClient: creating new client instance')
  clientInstance = new Anthropic({ apiKey, dangerouslyAllowBrowser: true })
  currentApiKey = apiKey
  return clientInstance
}

/**
 * Translate Anthropic SDK errors into the dispatcher's LlmError shape so the
 * UI can surface curated copy from LLM_ERROR_MESSAGES instead of raw API
 * messages — same contract as the OpenAI and local providers. Detection is
 * duck-typed on `status` (the SDK's APIError carries it) rather than
 * `instanceof` so it survives SDK module mocking in tests.
 */
function toLlmError(error: unknown): LlmError {
  if (error instanceof LlmError) return error
  const status = (error as { status?: unknown } | null)?.status
  const message = error instanceof Error ? error.message : String(error)
  if (typeof status === 'number') {
    if (status === 401) {
      return new LlmError('INVALID_API_KEY', "Your Anthropic API key isn't valid. Update it in Settings.", error)
    }
    if (status === 429) {
      return new LlmError('RATE_LIMITED', LLM_ERROR_MESSAGES.RATE_LIMITED, error)
    }
    // Checked before the context test: a rejected output cap also talks
    // about maximum tokens, but the remedy is a smaller cap or another model.
    if (isOutputCapRejection(status, message)) {
      return new LlmError('OUTPUT_CAP_REJECTED', LLM_ERROR_MESSAGES.OUTPUT_CAP_REJECTED, error)
    }
    if (status === 400 && /context|maximum.*token|too\s*long/i.test(message)) {
      return new LlmError('CONTEXT_TOO_LARGE', LLM_ERROR_MESSAGES.CONTEXT_TOO_LARGE, error)
    }
  }
  // The SDK's message is the whole response as JSON. What Anthropic said is inside it.
  const said = (error as { error?: { error?: { message?: unknown } } } | null)?.error?.error?.message
  return new LlmError('UNKNOWN', typeof said === 'string' && said ? said : message, error)
}

export async function streamChatResponse(
  apiKey: string,
  model: string,
  system: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
  maxTokens: number,
  onChunk: (fullText: string) => void,
  onComplete: (fullText: string, usage?: ChatUsage) => void,
  onError: (error: Error) => void,
  signal?: AbortSignal,
): Promise<void> {
  console.log('[anthropic] streamChatResponse: model', model, '| messages', messages.length, '| maxTokens', maxTokens)
  try {
    const client = getClient(apiKey)
    const cached = buildCachedRequest(system, messages)
    const stream = client.messages.stream(
      {
        model,
        max_tokens: maxTokens,
        system: cached.system,
        messages: cached.messages,
      },
      { signal },
    )

    let fullText = ''

    stream.on('text', (text) => {
      fullText += text
      onChunk(fullText)
    })

    stream.on('finalMessage', (message) => {
      // Real billed usage straight from the API — what the user is actually
      // charged. With prompt caching on, this is where the split shows: cache
      // reads bill at ~0.1x and writes at ~1.25x, the rest at full input rate.
      const u = message?.usage
      if (u) {
        console.log(
          '[anthropic] streamChatResponse: cache —',
          'read', u.cache_read_input_tokens ?? 0,
          '| write', u.cache_creation_input_tokens ?? 0,
          '| uncached input', u.input_tokens,
        )
      }
      const usage: ChatUsage | undefined = u
        ? {
            inputTokens: u.input_tokens ?? 0,
            outputTokens: u.output_tokens ?? 0,
            cacheReadTokens: u.cache_read_input_tokens ?? 0,
            cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
          }
        : undefined
      console.log('[anthropic] streamChatResponse: complete —', fullText.length, 'chars received')
      onComplete(fullText, usage)
    })

    stream.on('error', (error) => {
      console.error('[anthropic] streamChatResponse: stream error —', error instanceof Error ? error.message : String(error))
      onError(toLlmError(error))
    })

    // A cancelled request raises this instead of 'error', and an unhandled
    // rejection when nobody listens.
    stream.on('abort', (error) => {
      console.log('[anthropic] streamChatResponse: stopped after', fullText.length, 'chars')
      onError(toLlmError(error))
    })
  } catch (error) {
    console.error('[anthropic] streamChatResponse: setup error —', error instanceof Error ? error.message : String(error))
    onError(toLlmError(error))
  }
}

export async function fetchModels(apiKey: string): Promise<{ id: string; displayName: string }[]> {
  console.log('[anthropic] fetchModels: requesting model list')
  const client = getClient(apiKey)
  const response = await client.models.list({ limit: 100 })
  const filtered = response.data
    .filter((m) => m.id.startsWith('claude-'))
    .map((m) => ({ id: m.id, displayName: m.display_name ?? m.id }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName))
  console.log('[anthropic] fetchModels: total', response.data.length, '| after claude filter', filtered.length)
  return filtered
}

export async function sendMessage(
  apiKey: string,
  model: string,
  system: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
  maxTokens: number = 500,
  signal?: AbortSignal,
): Promise<string> {
  console.log('[anthropic] sendMessage: model', model, '| messages', messages.length, '| maxTokens', maxTokens)
  try {
    const client = getClient(apiKey)
    const response = await client.messages.create(
      {
        model,
        max_tokens: maxTokens,
        system,
        messages,
      },
      { signal },
    )
    // Read the answer by block type, never by position: models that think by
    // default (Haiku 5.5 and the other current models) put one or more
    // `thinking` blocks ahead of the text.
    const text = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('')
    console.log('[anthropic] sendMessage: response', text.length, 'chars | stop_reason', response.stop_reason)
    // Thinking counts against max_tokens, so the cap can be spent before the
    // answer is complete (or started). A cut-off or declined answer is a
    // failure the caller must see, not text to parse.
    if (response.stop_reason === 'max_tokens') {
      throw new LlmError('OUTPUT_TRUNCATED', LLM_ERROR_MESSAGES.OUTPUT_TRUNCATED)
    }
    if (response.stop_reason === 'refusal') {
      throw new LlmError('REFUSED', LLM_ERROR_MESSAGES.REFUSED)
    }
    return text
  } catch (error) {
    throw toLlmError(error)
  }
}

export async function sendMessageStreaming(
  apiKey: string,
  model: string,
  system: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
  maxTokens: number,
  onProgress: (charsReceived: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  console.log('[anthropic] sendMessageStreaming: model', model, '| messages', messages.length, '| maxTokens', maxTokens)
  try {
    const client = getClient(apiKey)
    const stream = client.messages.stream(
      {
        model,
        max_tokens: maxTokens,
        system,
        messages,
      },
      { signal },
    )

    let fullText = ''
    stream.on('text', (text) => {
      fullText += text
      onProgress(fullText.length)
    })

    await stream.finalMessage()
    console.log('[anthropic] sendMessageStreaming: complete —', fullText.length, 'chars')
    return fullText
  } catch (error) {
    throw toLlmError(error)
  }
}
