import { normalizeBaseUrl } from '../../../../services/localServer'
import type { LlmProvider } from '../../../../types/settings'

const HOSTED: Record<Exclude<LlmProvider, 'local'>, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  venice: 'Venice',
}

/** Names for this computer. Anything else, including an address on the home network, is another machine. */
const THIS_COMPUTER = /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\])$/

/**
 * Where a request's text goes: a name, or null when it stays on this computer.
 * "Local" is only a kind of server. Its address is typed by the writer and may
 * be another machine, so read it the way `localServer` does before sending.
 */
export function textDestination(provider: LlmProvider, localBaseUrl: string): string | null {
  if (provider !== 'local') return HOSTED[provider]
  try {
    const { protocol, hostname } = new URL(normalizeBaseUrl(localBaseUrl))
    if (!/^https?:$/.test(protocol) || !hostname) return 'the address below'
    return THIS_COMPUTER.test(hostname) ? null : hostname
  } catch {
    return 'the address below'
  }
}
