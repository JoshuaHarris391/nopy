import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { streamChatResponse, type LlmConfig } from '../../services/llm'

/**
 * These tests run the real Anthropic and OpenAI libraries, because what a
 * library does with a cancelled request is the thing being tested. Only
 * `fetch` is replaced: `provider` is the far end of the one open connection.
 */
let provider: { requests: number; send: (event: object) => void; close: () => void }
const encoder = new TextEncoder()

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  let body: ReadableStreamDefaultController<Uint8Array>
  provider = {
    requests: 0,
    send: (event) => {
      const type = (event as { type?: string }).type
      body.enqueue(encoder.encode(`${type ? `event: ${type}\n` : ''}data: ${JSON.stringify(event)}\n\n`))
    },
    close: () => body.close(),
  }
  vi.stubGlobal('fetch', async (_url: unknown, init?: RequestInit) => {
    init?.signal?.throwIfAborted()
    provider.requests++
    const stream = new ReadableStream<Uint8Array>({ start: (controller) => { body = controller } })
    init?.signal?.addEventListener('abort', () => {
      try { body.error(new DOMException('Aborted', 'AbortError')) } catch { /* already closed */ }
    })
    return new Response(stream, { headers: { 'content-type': 'text/event-stream' } })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const config = {
  apiKey: 'k', anthropicMainModel: 'm', openaiApiKey: 'k', openaiModel: 'm', veniceApiKey: 'k', veniceModel: 'm',
  localBaseUrl: 'http://localhost:1234/v1', localModel: 'm',
} as LlmConfig

const openAiStyle = {
  begin: [],
  word: (text: string) => ({ choices: [{ delta: { content: text } }] }),
  end: [{ choices: [{ delta: {}, finish_reason: 'stop' }] }],
}
/** How each kind of provider says "here it comes", "here is a word" and "that is all". */
const wire = {
  openai: openAiStyle,
  venice: openAiStyle,
  local: openAiStyle,
  anthropic: {
    begin: [
      { type: 'message_start', message: { id: 'a', type: 'message', role: 'assistant', model: 'm', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    ],
    word: (text: string) => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }),
    end: [
      { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 2 } },
      { type: 'message_stop' },
    ],
  },
} satisfies Record<LlmConfig['provider'], unknown>

/** Ask for a reply and note, in order, everything that is reported about it. */
function ask(name: LlmConfig['provider']) {
  const heard: string[] = []
  const controller = new AbortController()
  void streamChatResponse(
    { ...config, provider: name }, 'main', 'sys', [{ role: 'user', content: 'hi' }], 100,
    (text) => heard.push(text),
    (text) => heard.push(`complete: ${text}`),
    (error) => heard.push(`error: ${error.message}`),
    'conversation',
    controller.signal,
  )
  return { heard, stop: () => controller.abort() }
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 10))

describe.each(['anthropic', 'openai', 'venice', 'local'] as const)('Stopping a reply from %s', (name) => {
  it('reports nothing after the stop, whenever it comes', async () => {
    /**
     * Private mode has to end a reply at once, whatever stage it is at. Each
     * provider's library describes a cancelled request in its own way, and the
     * OpenAI one says the reply is complete. Acting on that would send the
     * conversation again to have it given a title.
     *
     * Input: the same request four times: left alone; stopped before the first
     * word; stopped after one; and stopped when the last piece has been sent
     * but not yet read.
     * Expected: the first is reported in full. The others report the words
     * that came before the stop, and neither a completion nor an error.
     */
    const { begin, word, end } = wire[name]

    const whole = ask(name)
    await pause()
    ;[...begin, word('Hel'), word('lo'), ...end].forEach(provider.send)
    provider.close()
    await pause()
    expect(whole.heard).toEqual(['Hel', 'Hello', 'complete: Hello'])

    const early = ask(name)
    await pause()
    early.stop()
    await pause()
    expect(early.heard).toEqual([])

    const midway = ask(name)
    await pause()
    ;[...begin, word('Hel')].forEach(provider.send)
    await pause()
    midway.stop()
    await pause()
    expect(midway.heard).toEqual(['Hel'])

    const late = ask(name)
    await pause()
    ;[...begin, word('Hel')].forEach(provider.send)
    await pause()
    end.forEach(provider.send)
    provider.close()
    late.stop()
    await pause()
    expect(late.heard).toEqual(['Hel'])
  })
})

it('sends nothing when it is stopped before it starts', async () => {
  /**
   * Preparing a message takes a moment. If private mode goes on in that
   * moment, the request must not be made and then cancelled: by then the
   * writer's words would have left the computer.
   *
   * Input: a signal that is already aborted.
   * Expected: no request, and nothing reported.
   */
  const report = vi.fn()
  await streamChatResponse({ ...config, provider: 'openai' }, 'main', 's', [], 1, report, report, report, 'c', AbortSignal.abort())
  await pause()
  expect(provider.requests).toBe(0)
  expect(report).not.toHaveBeenCalled()
})
