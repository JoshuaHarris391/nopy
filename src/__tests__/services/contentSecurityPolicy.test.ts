import { describe, it, expect } from 'vitest'
import tauriConf from '../../../src-tauri/tauri.conf.json?raw'
import { getClient as anthropic } from '../../services/anthropic'
import { getClient as openai } from '../../services/openai'
import { getClient as venice } from '../../services/venice'

const policy: Record<string, string> = JSON.parse(tauriConf).app.security.csp

/**
 * The content security policy in `tauri.conf.json` is a list of what the
 * desktop window may run and which addresses it may contact. The window
 * enforces it only in the packaged app, never under `npm run dev`, so a
 * mistake here is not seen until after a release.
 */
describe('Content security policy of the desktop app', () => {
  it('runs only scripts that ship with the app', () => {
    /**
     * SECURITY TEST: later work must not weaken it. This is the second layer
     * behind `renderMarkdown`. Tauri itself adds the hash of the small theme
     * script in index.html when it builds.
     * Expected: scripts from the app only, no plugins and no frames.
     */
    expect(policy['script-src']).toBe("'self'")
    expect(policy['object-src']).toBe("'none'")
    expect(policy['frame-src']).toBe("'none'")
  })

  it('takes styles and typefaces from the app only', () => {
    /**
     * PRIVACY TEST: later work must not weaken it. nopy used to load its
     * typefaces from Google at every start, which told Google that somebody had
     * opened it. They are part of the app now, so no other address is needed
     * and none is allowed. `data:` is not on the list either: see
     * typefaces.test.ts, which checks that the build never needs it.
     * Expected: the app itself, and for styles also the inline ones that
     * components use.
     */
    expect(policy['font-src']).toBe("'self'")
    expect(policy['style-src']).toBe("'self' 'unsafe-inline'")
    expect(policy['default-src']).toBe("'self'")
    expect(JSON.stringify(policy)).not.toMatch(/google/)
  })

  it.each([
    ['Anthropic', anthropic('demo').baseURL],
    ['OpenAI', openai('demo').baseURL],
    ['Venice', venice('demo').baseURL],
  ])('lets the app reach %s', (_name, baseURL) => {
    /**
     * Hosted providers are called straight from the window, so each address
     * must be on the list or every call to it fails. A local server is called
     * through Rust instead, so its address needs no entry.
     * Input: the address the provider's own client uses.
     * Expected: its origin is in `connect-src`.
     */
    expect(policy['connect-src'].split(' ')).toContain(new URL(baseURL).origin)
  })
})
