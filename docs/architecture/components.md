# Components and Hooks

The UI building blocks: shared primitives, custom hooks, and component organization guidelines.

**Contents**

- [UI primitives](#ui-primitives) — reusable components in `src/components/ui/`
- [Page frame](#page-frame) — how a title and its content line up
- [Custom hooks](#custom-hooks) — reusable logic in `src/hooks/`
- [View components](#view-components) — page-level components
- [Guidelines](#guidelines) — when to extract, how to size files

---

## UI primitives

All shared presentational components live in `src/components/ui/`. They are reusable across views and keep little or no state of their own.

| Component | File | Props | Purpose |
|---|---|---|---|
| `Button` | `Button.tsx` | `variant?: 'primary' \| 'secondary' \| 'danger'`, `children`, `ref?`, and any `<button>` attribute | Standard button with three visual variants |
| `MoodDot` | `MoodDot.tsx` | `mood: MoodScore \| null` | Coloured circle for a mood |
| `ProgressBar` | `ProgressBar.tsx` | `current: number`, `total: number` | Horizontal progress indicator |
| `EmptyState` | `EmptyState.tsx` | `title: string`, `description: string`, `action?` | Centred message for empty views, with a button if there is something to do |
| `MainHeader` | `MainHeader.tsx` | `width: 'reading' \| 'wide'` (see [Page frame](#page-frame)), `title?`, `leading?` (replaces the title, e.g. a breadcrumb), `back?: { label, onBack }` (always show the arrow, run this), `hideBack?`, `children` (right-side actions) | Page-level header bar. Shows the back arrow itself on pages reached from inside content (see `navigationStore`) |
| `PageBody` | `PageBody.tsx` | `width`, `scrollRef?`, `onScroll?`, `style?` (the scroll area), `columnStyle?` (the column inside it), `children` | The scrolling part of a page, with its centred column |
| `BackButton` | `BackButton.tsx` | `label: string`, `onClick` | Icon-only `ArrowLeft` labelled "Back to {label}"; rendered by `MainHeader` |
| `Tag` | `Tag.tsx` | `children: string` | Tag chip. No page uses it at present |
| `MoodBar` | `MoodBar.tsx` | `value: number \| null`, `onChange: (v: number \| null) => void` | Row of ten dots. Pressing the chosen one clears it (`null`). One Tab stop; arrow keys move focus without rating |
| `ConfirmDialog` | `ConfirmDialog.tsx` | `open`, `title`, `body`, `confirmLabel?`, `cancelLabel?`, `danger?`, `onConfirm`, `onCancel` | Accessible confirmation modal with focus trap (`utils/keepTabInside.ts`), rendered at `document.body` |
| `Popover` | `Popover.tsx` | `label`, `trigger: (button) => ReactNode`, `align?`, `clearOfWriting?`, `onOpenChange?`, `style?`, `children: (close) => ReactNode` | Small panel that opens from a button. See [Popover](#popover) |
| `SettingsRow` | `SettingsRow.tsx` | `label`, `description?`, `descriptionFont?: 'ui' \| 'mono'`, `children` | Label and description with the control on the right; below 800px the control goes under them |
| `SettingsSection` | `SettingsSection.tsx` | `id`, `title`, `children` | Section wrapper with heading for settings. `/settings#id` lands on it, and a line in the margin marks it while the heading has focus |
| `NopyMark` | `NopyMark.tsx` | `size: number`, `style?` | The nopy mark, in the version that suits the theme |
| `RunButton` | `RunButton.tsx` | `running`, `idleLabel`, `icon`, `sizes?`, `variant?`, `disabled?`, `onRun`, `onStop` | Button for work that takes a while. It reads "Stop" for as long as the work runs |
| `SteadyLabel` | `SteadyLabel.tsx` | `children: string`, `sizes: string[]`, `icon?` | The changing words on a button, laid out so that the button keeps one width |
| `DateTimePicker` | `DateTimePicker.tsx` | `value: string` (ISO), `onChange`, `onOpenChange?` | An entry's date and time, in a `Popover` with a calendar |
| `HelpTooltip` | `HelpTooltip.tsx` | `children`, `maxWidth?`, `label?` | A question mark that explains a setting |
| `IndexLimitInput` | `IndexLimitInput.tsx` | `value: number`, `onChange` | How many recent entries the companion reads, with "All". Shared by Settings and What nopy reads |
| `MetricCard` | `MetricCard.tsx` | `label`, `value`, `trend?`, `testId?` | One number on Insights |
| `ProfileSection` | `ProfileSection.tsx` | `title`, `children`, `aside?` | A titled section of the profile or of Insights |
| `NotificationCard` | `NotificationCard.tsx` | `title`, `description?`, `progress?`, `accent?`, `onDismiss?`, `action?`, `inProgress?` | One notice, or one piece of running work |
| `NewJournalDialog` | `NewJournalDialog.tsx` | `onCreate: (name) => void`, `onCancel` | Asks for the name of a new journal |

When adding a new UI element that will appear in more than one view, create it here rather than inlining it.

### Popover

```tsx
<Popover label="Entry details" align="end" trigger={(button) => <button {...button} type="button">Details</button>}>
  {(close) => <MenuContent onDone={close} />}
</Popover>
```

- It opens below the button, or above when there is no room, and never leaves the window. `clearOfWriting` also keeps it off the line the writer was on. `utils/placePanel.ts` decides where it goes.
- A panel must be short enough to fit above or below any line of a 600px window, so 270px or less with `clearOfWriting`. `DateTimePicker` puts the time beside a smaller calendar in windows up to 760px tall for this.
- Escape or a press outside closes it. Focus then goes back to where it was before the button was pressed, so someone who was writing goes on writing.
- While it is open it is the top layer: Escape and the page-turning keys do not reach the page. Tab stays inside.
- Focus starts on the panel, or on the control marked `data-first-focus`.

---

## Page frame

A page is a `MainHeader` followed by a `PageBody`, both given the same `width`:

```tsx
const scrollRef = useRef<HTMLDivElement>(null)
const { onScroll } = useRememberedScroll(scrollRef, loaded)

<MainHeader width="reading" title="Insights">{buttons}</MainHeader>
<PageBody width="reading" scrollRef={scrollRef} onScroll={onScroll}>{content}</PageBody>
```

- `reading` is `--content-max` (720px), for prose, forms and charts. `wide` is `--content-wide` (1000px), for tables and cards. `--page-gutter` is the space at the sides.
- **The title and the content share a left edge.** The styled scrollbar takes room from the body and not from the header. So `PageBody` always keeps that room, even on a short page. It measures the room into `--scrollbar-room`, and the header leaves the same on its right.
- **The back arrow hangs in the gutter**, so it never moves the title. The title shortens with an ellipsis; buttons keep their size.
- A page that needs its content to fill the height passes `style={{ display: 'flex', flexDirection: 'column' }}` and `columnStyle={{ flex: 1 }}`.

**Notices** (`app/NoticeStack.tsx`) are results and errors. `Sidebar` renders the stack in one place at every width, and only its styles change:

- With the sidebar open they are in it, above running work and the status line. `--notice-space` is not set, so nothing on the page moves.
- With the sidebar folded or away, or under 768px, they are at the top right under the header. The stack then writes its height to `--notice-space`, and `MainHeader` leaves that much room beneath itself, so notices push the page down and never cover it. A conversation has no `MainHeader` and leaves the same room under its own bar, with a `.notice-space` element. Every page needs one or the other.
- Errors are announced at once (`role="alert"`), everything else when the screen reader is free (`role="status"`). The regions are never taken off the page, because putting one back announces everything in it again. This is why the sidebar keeps an empty box under 768px and in a conversation. Do not render the stack twice or move it when the layout changes.

**Colours and sizes** are tokens in `src/index.css`. For text use `--forest-text`, `--sage-text`, `--bark-text`, `--coral-text` and `--green-text`; the plain Forest, Sage, Bark, Coral and Gentle Green are for lines and icons. `--on-accent` is text on Forest and on `--bark-fill`, and `--on-danger` is text on `--danger-fill`. `__tests__/design/contrast.test.ts` holds them all to 4.5:1, and `__tests__/design/styleScan.test.ts` fails on a font size typed as a number. [DESIGN.MD](../design/DESIGN.MD) says what each is for.

---

## Custom hooks

All custom hooks live in `src/hooks/`. Each hook encapsulates a single reusable behavior.

| Hook | File | Parameters | Returns | Purpose |
|---|---|---|---|---|
| `useKeyboardShortcut` | `useKeyboardShortcut.ts` | `shortcut: 'mod+s' \| 'mod+enter' \| 'escape' \| 'mod+[' \| 'mod+]'`, `handler: () => void`, `enabled?: boolean` | `void` | Bind a keyboard shortcut with a ref-stable handler (no re-registration on handler change). When several components bind the same shortcut, only the one enabled last hears it, so Escape reaches the top dialog only. Pass `enabled` as false while mounted but closed |
| `useAutosave` | `useAutosave.ts` | `save: ({ leaving }) => Promise<void>`, `{ delay?, maxWait? }` | `{ markDirty, markClean, saveNow, flush }` | Saves after a pause, at least every 3 seconds while typing, and when the page is hidden, closed or left |
| `useAutoResizeTextarea` | `useAutoResizeTextarea.ts` | `ref: RefObject<HTMLTextAreaElement>`, `content: string`, `deps?: unknown[]`, `minHeight?: number` | `{ resize, glideNextResize }` | Auto-resize a textarea to fit its content. `glideNextResize(ms)` makes the next change smooth, for when another entry is swapped in |
| `useAnthropicModels`, `useOpenaiModels`, `useVeniceModels` | `useProviderModels.ts` | `apiKey: string` | `{ models, loading, error }` | The provider's own list of models, for the pickers in Settings. Without a key nothing is asked |
| `useLocalModels` | `useLocalModels.ts` | `baseUrl: string` | `{ models, loading, error, refresh }` | The models loaded in LM Studio or another local server, with their context length when LM Studio reports it. An empty address asks nothing |
| `useMediaQuery` | `useMediaQuery.ts` | `query: string` | `boolean` | Follow a CSS media query |
| `useJournalIndex` | `useJournalIndex.ts` | none | `JournalIndex` | The entries sorted and grouped by year and month (`services/journalBooks.ts`), worked out once per change |
| `useEnsureEntriesLoaded` | `useEnsureEntriesLoaded.ts` | none | `boolean` | Load the entries from IndexedDB if nothing has yet |
| `usePageSwipe` | `usePageSwipe.ts` | `ref`, `{ onCommit, onProgress?, onCancel?, threshold?, enabled?, locked? }` | `void` | Turn a page with a sideways trackpad swipe |
| `useFold` | `useFold.ts` | `remembered: boolean`, `remember: (folded: boolean) => void` | `{ folded, setFolded, narrow }` | Fold a side panel: the writer's remembered choice in a wide window; folded at first below 1024px, where opening it is not remembered |
| `useRememberedState` | `usePageMemory.ts` | `name: string`, `initial: T` | `[value, setValue]` | `useState` remembered per history entry, so history Back finds it and a fresh visit starts from `initial` |
| `useRememberedScroll` | `usePageMemory.ts` | `ref: RefObject<HTMLElement>`, `ready?: boolean` | `{ onScroll }` | Restore a page's scroll container on Back (before paint, once `ready`); save on scroll and unmount |

### When to create a hook

Create a custom hook when:

- The same `useEffect` / `useState` / `useRef` pattern appears in two or more components.
- A component has a block of logic (>15 lines) that is independent of the component's JSX.
- You want to test behavior without mounting a full component.

Don't create a hook for one-off effects or simple derived state — a `useMemo` inline is fine.

---

## View components

View components are page-level components rendered by the router. Each lives in a subdirectory of `src/components/`:

| View | Directory | Key files |
|---|---|---|
| Journal | `components/journal/` | `books/BookshelfView.tsx`, `books/BookView.tsx`, `books/MonthScroll.tsx`, `EntryEditor.tsx`, `EntryPage.tsx`, `PagePreview.tsx`, `EntryNav.tsx`, `EntryMenu.tsx`, `EntryCard.tsx`, `EditorToolbar.tsx`, `PageCarousel.tsx` (turning a page) |
| Companion | `components/chat/` | `ChatView.tsx` (both addresses), `CompanionPage.tsx` (all conversations), `ConversationPage.tsx` (one conversation), `ConversationHead.tsx` (its name and what it is about), `WayBack.tsx`, `ChatMessageList.tsx`, `ConversationMenu.tsx`, `RenameField.tsx`, `useShownRow.ts`, `useOpenConversation.ts` (the conversation at the address), `useArrival.ts` (from an entry to its conversation), `useChatSend.ts`, `ReadingLine.tsx`, `readingWords.ts` and `companionPrompt.ts` (what the next message carries), `CompanionSetup.tsx` (without a provider), `ChatMessage.tsx`, `ArrivingWords.tsx` (a reply while it arrives, with `inkPace.ts`, `arrivedWords.ts` and `inkPage.ts`), `ChatInput.tsx` |
| Profile | `components/profile/` | `ProfileView.tsx`, `ProfileOverview.tsx` (the profile in short), `EmptyProfile.tsx` (what the page says before there is one), `NextProfile.tsx` (what the next one is written from), `ProfileProgress.tsx`, `ProfileHistoryPanel.tsx`, `LeafCatcherGame.tsx` (while one is written) |
| Insights | `components/insights/` | `InsightsView.tsx`, `InsightsSections.tsx`, `InsightsUpdate.tsx` (the update button, its progress and what it left), `useInsightsUpdate.ts`, `charts/` |
| What nopy reads (`/context`) | `components/context/` | `ContextView.tsx`, `ContextShelf.tsx` ("Reads"), `ContextGrid.tsx` ("Not read"), `ContextCard.tsx`, `ContextBudgetBar.tsx` (the meter), `promptFit.ts`, `ContextNoteEditor.tsx`, `ContextItemViewer.tsx` |
| Settings | `components/settings/` | `SettingsView.tsx`, `sections/AppearanceSection.tsx`, `sections/PrivateModeSection.tsx`, `sections/TherapySection.tsx` ("Companion style"), `sections/ApiSection.tsx` ("Provider"), `sections/DataPrivacySection.tsx` ("Journal"), `sections/MaintenanceSection.tsx` ("Insights and profile"; `InsightsPausedSection.tsx` stands in for it in private mode) |
| All entries (`/journal/list`) | `components/index/` | `IndexView.tsx`, `EntryRow.tsx`, `EntryInsightPanel.tsx` (the row's detail), `useOptionalColumns.ts` |
| Sidebar | `components/sidebar/` | `Sidebar.tsx`, `BottomNav.tsx` (under 768px), `navItems.ts` (the pages of both), `useRunningWork.ts`, `RunningWorkList.tsx` |
| Launch | `components/launcher/` | `Launch.tsx`, `JournalLauncher.tsx` |

### Sidebar

`navItems.ts` holds the groups Write, Talk and Look back for the sidebar and the bottom bar, and `isCurrent()` decides which item a page belongs to: `/context` counts as Companion. Private mode leaves Write. Folding or unfolding the sidebar moves focus to the button that undoes it. All entries is reached from the journal. What nopy reads is reached from the line under the message box, on the companion's page and in a conversation, and from the header of the companion's page while there is no provider and so no box.

**In a conversation the sidebar is away.** `AppShell` leaves out the bottom bar and passes `away` to `Sidebar`, which then renders only its notices. Its box leaves the row but keeps its width, so nothing slides when it comes back, and what the writer chose about folding is not touched. After leaving, focus goes to the page if the pressed button took it along.

**Running work is told once.** Insights, Profile and an entry's page each show their own work with Stop. `useRunningWork()` returns the work that the page being shown says nothing about. The open sidebar shows it as rows, the folded one as rings that lead to its page, and under 768px it is a card among the notices. It is not in a live region, because the writer started it. If one entry fails after its page was left, the hook raises a notice.

### Launch

`AppShell` renders `Launch` until a journal is open (desktop only), and no page before that. Opening clears every store, so a page could otherwise show an earlier journal or take words that are then lost.

- One recent journal that is also `journalPath`: opened without asking, once. The nopy mark shows meanwhile, with "Still opening" after three seconds.
- None, several, or the two disagree: `JournalLauncher` asks.
- The folder is missing or cannot be read: `JournalLauncher` with the reason. Nothing has been cleared. `switchJournal()` checks that it can read the folder before it clears anything, and adds the journal to `recentJournals` once it is open.

### All entries

The list and search of every entry belongs to the journal, so its route sits outside `PrivateModeGuard`. In private mode it hides Tags, Summary and the detail, and a search does not look in them. The cards of a month (`EntryCard`) hide tags then too. `/index`, its old address, redirects to it. A page opens it with the cursor in the search box by passing `SEARCH_STATE` (`components/index/searchState.ts`) as route state.

`useOptionalColumns` measures the table's own width, not the window's: Summary goes first, then Tags.

Cards and untitled rows show the start of an entry through `plainText(markdown, length)` (`utils/plainText.ts`). It takes out the marks it is sure of and leaves the rest as typed, so it never hides words.

### The companion

`/chat` is the companion's page, called Conversations on screen, and `/chat/:conversationId` is one conversation. They are one route with an optional part, so `ChatView` stays mounted between them and sending carries on while the address changes.

**The address decides what is on the page.** The store holds one open conversation and changes separately from the address. `useOpenConversation(id)` loads the one in the address and returns null until the two agree, so one conversation's words never show at another's address. Everything on the page, "Try again" included, goes by the conversation it returns. An address with no conversation behind it is replaced by `/chat`, as a root page without an arrow.

**From an entry**, `useArrival` replaces `/chat` with the conversation's address, so history holds the entry and then the conversation. Nothing but the header shows on the way. It does so only while the writer is still on the companion's page.

**The way back** (`WayBack`) stands in words in the conversation's bar: where the writer came from, or the companion's page when there was nothing before, which then takes the conversation's place in history.

`CompanionPage` begins with `ChatInput` and `ReadingLine`, the same ones as in a conversation. Sending there goes to `ChatView`, which gets a conversation from `startConversation()`, opens it and sends, once however often Enter is pressed. The words stay in the box if no conversation could be made. `ReadingLine` gets `session={null}`, because there is none yet: no entry, nothing left out, and nothing in its panel about a conversation. Arriving puts the cursor in the box without scrolling.

Under it is every conversation, under Today, Yesterday and then its month, each with what the writer last said. The order, the groups and the times go by when the writer last wrote (`lastWrittenAt()` in `services/lastSaid.ts`), not by `updatedAt`, which also changes when a reply ends. Everything in a row comes from the saved list, so no conversation is read to show it. What the writer said is plain text rendered by React, never HTML. A conversation in which only nopy has written shows what it is about, with the words of its own page (`aboutEntry()`). Conversations nobody has written in are not listed. After the way back, focus is on the conversation the writer was in instead of the box.

`ConversationMenu` is the "…" button with Rename and Delete, and asks before deleting. The page does the renaming with `RenameField` in the place of the name. `useShownRow` decides which one row shows its button and stands on paper: the one whose panel is open, else the one pointed at, else the one with keyboard focus. Do not use `:hover` for this, or two could show at once. Where nothing can hover, all of them show. The time of a message works the same way, and there a tap counts until the next one.

**A conversation's page** uses neither `MainHeader` nor `PageBody`. Its title, messages and message box share `.conversation-column`, measured from the window, so a scrollbar does not move it. `.writer-words` is what the writer has sent. The box (`.message-box`) holds a `textarea` whose right border is the room for the send button, so its scrollbar stands left of the button and a press beside the words still writes. The fades at both ends of the words are `::before` and `::after` of `.conversation-words`, over the column only.

**The opening message nopy writes** ("Let's talk about ...") is not shown, because the line under the title says the same. `isOpeningByNopy()` decides this for the page and for the card. It is still saved, counted and sent, so read `session.messages` for anything but the screen.

`ChatMessage` is memoised: pointing at a message or typing must not read every message's Markdown again.

**A reply that arrives** is written out by `ArrivingWords`, slower than it comes in. The store always holds everything that arrived, and that is what is saved and counted, so never read the words of a reply from the page. Four steps:

1. `readyPart()` (`arrivedWords.ts`) leaves out the last word while it can still grow, and a line whose kind is not clear yet. A table waits until it is complete.
2. `renderMarkdown()` makes elements of that part, inside a `<template>`, which is not on the page. `findWords()` finds the words in them. A formatting mark that is still in the text was not closed, so the words from there on wait.
3. `InkPace` decides when each word appears. It never hurries to keep up with the provider. How fast, from where and in what colour words come is in `src/config/wordAnimation.ts`. `inkMotion.ts` turns that into custom properties: the ones all words share on the reply, and a random way for each word. The keyframes at `.ink` in `src/index.css` read them.
4. `InkPage` copies the words that are due into the page. It changes only what is different, so a fade goes on and selected text stays selected. A word has an element of its own only while it fades. Its `animation-delay` comes from the moment it begins. While it floats, the word itself keeps its place with a transparent fill, and `::after` draws a copy that moves on a layer of its own. To move the word itself would go in whole pixels, and a block of its own would shift the line when it lands. A word that a line can break inside has no copy, because a copy is always on one line.

When the last word has settled the page holds exactly what `renderMarkdown()` gives and nothing runs. Everything is there at once when a reply fails, is stopped or is followed by another message, and when its conversation is opened again.

**Where a conversation is scrolled to** is decided by `ConversationScroll` (`conversationScroll.ts`), and only there. `useChatScroll` ties it to the conversation that is open.

- A conversation opens at its end. While a reply fits, nothing moves. When it grows out of view, and the last line was in view until then, the page travels once, until the first line of the reply is at the top. The numbers are in `src/config/replyScroll.ts`. After that nothing moves for this reply. Any scrolling by the writer ends the travelling where it is.
- It goes by the height of the words on the page and not by the store, because words appear later than they arrive.
- The room below a short reply is `.conversation-scroll::after`: an empty element beside the words, from `--room` down, as high as the view. So the page can be scrolled at least as far as `--room` and nothing in it moves. "The end" is always the end of the words. Do not use `scrollHeight` for it: that counts the room.
- When the next message is sent, the page keeps its position if the dots are in view there, and the room is set to that position. Otherwise it goes to the end.
- Each time something changes size, it compares the page with how it was: whether the end was in view, and which message was at the top. That is how it keeps the place when the message box grows, a long name arrives or the window changes, because WebKit does not.

### An open entry

The entry being written and the previews on either side of it (`PagePreview`) are both an `EntryPage` with the styles in `entryPageStyles.ts`. A turned page lands exactly because they share these, so change them there and not in one of the two.

`EntryMenu` ("Entry details") holds the word count, the insight status and what can be done with the file. It counts words and compares fingerprints only while it is open, so neither costs anything on a key press. Opening it saves the entry first: what it says is about the saved text.

Updating one entry's insights runs through `indexingStore.runEntry(id, task)`, with `journalStore.reindexEntry` as the task. The run belongs to the app, so its page can still show it and stop it after the writer has been elsewhere.

The editor opens the companion with `{ talkAbout: entryId }` as route state. It saves first, which puts the words in the store before the companion looks for them.

While someone writes at the end of an entry, the page scrolls only when the last line comes near the foot. An almost empty text area is taller than its words, so its height does not say where the last line is; `utils/caretLine.ts` does.

### Links into Settings

`/settings#<id>` opens Settings with that section at the top and focus on its heading (`components/settings/useSettingsAnchor.ts`). The ids are `appearance`, `private-mode`, `companion-style`, `provider`, `journal` and `insights`. Coming Back to Settings restores the remembered offset instead. An anchor for a section that is not on the page, such as `#provider` in private mode, opens the page at the top.

### Where text goes

Under the choice of provider, Settings says "Runs on this computer" or "Sends text to OpenAI". The line under a conversation's message box says "Stays on this computer" or "Sent to OpenAI". `textDestination()` (`services/textDestination.ts`) decides which for both. For the local provider it reads the typed address the way `localServer.ts` does before sending, so a server on another machine is named instead of being called local. Use it wherever a page says who will receive text.

---

## Showing AI text

Replies, profiles and context cards are markdown. `renderMarkdown()` in `src/utils/renderMarkdown.ts` is the only place where nopy turns text into HTML, and every component that shows markdown calls it. Only markdown's own formatting comes out: HTML in the text is shown as the characters typed, web and mail addresses become links that open outside nopy, and pictures are shown as their description, never loaded. `src/__tests__/utils/renderMarkdown.test.ts` fails if a file parses markdown or writes HTML any other way.

How links, list marks and tables look is one set of rules in `src/index.css`, for `.chat-message-content`, `.profile-markdown` and `.context-markdown` together. A table wider than its column scrolls inside itself. Headings and quotes are set for each: for replies in `src/index.css`, for the other two in `ProfileView.tsx` and `ContextItemViewer.tsx`.

The packaged app also has a content security policy, in `src-tauri/tauri.conf.json`. It allows scripts, styles and typefaces from the app only, and connections only to the addresses nopy uses. It does not apply under `npm run dev` or `npm run tauri dev`, so check a change against it:

- A new hosted provider, or any other address called with the window's own `fetch`, must be added to `connect-src`. Calls through the Tauri HTTP plugin, such as those to a local model server, do not need an entry.
- A typeface must be a file of its own in the build. `data:` is refused, so `vite.config.ts` keeps small font files out of the stylesheet, and `src/__tests__/design/typefaces.test.ts` checks the built result. The rules are in `src/fonts.css`.
- `eval` is not allowed. This is why the files in `src/schemas/` turn off zod's generated validators.
- Components may use inline styles and `<style>` elements. `dangerousDisableAssetCspModification` keeps Tauri from adding a nonce to `style-src`, which would switch that off.

---

## Guidelines

### File size

Aim for ~300 lines at most in a component file. A few are over it (`EntryEditor.tsx`, `JournalLauncher.tsx`, `ContextView.tsx`, `Sidebar.tsx`). When a file grows past this:

1. **Extract hooks** — any `useEffect`/`useState` cluster that manages a distinct concern (autosave, keyboard shortcuts, resize, API calls) should become a hook in `src/hooks/`.
2. **Extract sub-components** — any JSX block with its own state or conditional rendering should become a named component in the same directory.
3. **Extract UI primitives** — any UI pattern used in more than one view belongs in `src/components/ui/`.

### Store access

Components read from stores via **selectors**, not full destructure:

```typescript
// Good — subscribes only to entries
const entries = useJournalStore(s => s.entries)

// Bad — re-renders on every store change
const { entries, syncing, ... } = useJournalStore()
```

Action references (functions returned by the store) are stable and don't cause re-renders, so they can be selected individually.

### Accessibility minimums

- Every icon-only button needs `aria-label`.
- Modal dialogs need `role="dialog"`, `aria-modal="true"`, and a focus trap (`onKeyDown={keepTabInside}` with `tabIndex={-1}`).
- Interactive elements must be keyboard-reachable (no `onClick` on `<div>` without `role="button"` and `tabIndex`).

---

## File reference

| Concern | File |
|---|---|
| UI primitives | `src/components/ui/*.tsx` |
| Custom hooks | `src/hooks/*.ts` |
| Numbers to tune by eye: how a reply's words arrive, the leaf game, turning a journal page | `src/config/*.ts` |
| Router setup | `src/App.tsx` |
| App shell layout | `src/app/AppShell.tsx` |
