import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// `findBy` and `waitFor` give up after one second by default. With the whole
// suite running, opening the editor can take longer than that on a busy
// computer, which looks like a missing button.
configure({ asyncUtilTimeout: 4000 })

// jsdom doesn't implement matchMedia, but components that adapt to the OS theme
// (Sidebar, JournalLauncher) call it on mount. Provide a minimal stub that
// reports "light" so those components render in tests without throwing.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })
}

// jsdom has no layout, so Element.scrollIntoView is missing. MonthScroll calls
// it when revealing the entry the reader just came back from.
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}
