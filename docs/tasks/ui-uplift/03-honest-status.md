# 03 Honest status

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 1**, branch `feat/honest-status`. Built as written. Specs 11 and 13 later changed some of its words, and one entry's own update moved to its menu (spec 09).

## Problem

- With OpenAI, Venice or a local model set up, the sidebar still says "No API key", because it only looks for an Anthropic key (`Sidebar.tsx:25`, `:231`). When it does say "Connected" it has checked nothing.
- Settings says "Your data never leaves your machine" (`SettingsView.tsx:35`), and the launcher says "Everything stays on your device" (`JournalLauncher.tsx:308`). With a hosted provider, conversations and indexing send text to it.
- The private mode text leaves out Insights, which it also hides (`PrivateModeSection.tsx:47`).
- Both Maintenance buttons show the progress of whichever one was pressed (`MaintenanceSection.tsx`).
- A mood cannot be cleared once set. Hovering a dot makes it grow and pushes its neighbours. The number in the chosen dot is 8px (`ui/MoodBar.tsx`).
- `var(--paper)` does not exist (`NewJournalDialog.tsx:64`), so that field has no background.

## Behaviour

**Sidebar status**
- Uses `isLlmConfigured`, so it is right for every provider.
- Set up: a green dot and the provider's name, such as "OpenAI" or "Local model". Not "Connected".
- Not set up: "Companion not set up".
- Private mode stays as it is.
- The line is a link to `/settings#provider` (`#private-mode` in private mode), and has a useful name for screen readers. With the sidebar folded, the settings icon's tooltip carries the same words.

**Settings anchors**
- Sections get ids: `appearance`, `private-mode`, `companion-style`, `provider`, `journal`, `insights`.
- Opening `/settings#provider` scrolls that section to the top of the view and moves focus to its heading. A remembered scroll position still wins when coming Back.
- An anchor to a hidden section, or one not yet shown, opens the page at the top.

**Privacy words**
- "Your journal stays on your device. If you connect a hosted AI provider, the text you talk about or index is sent to it." Shorten to fit each place, and keep both halves.
- Private mode names everything it hides: the companion, what it reads, insights and the profile.

**Maintenance**
- Only the button that was pressed shows progress and Stop. The other is disabled with a reason.

**Mood**
- Pressing the chosen dot again clears it.
- Dots keep their layout size. Growth is a transform.
- The number shows beside the row, not inside the dot.
- The row is a group of radio-like buttons that arrow keys move through, each named like "7 of 10, good".

## Files

Owns `components/settings/SettingsView.tsx`, `settings/sections/PrivateModeSection.tsx`, `MaintenanceSection.tsx`, `ui/SettingsSection.tsx`, `ui/MoodBar.tsx`, `ui/NewJournalDialog.tsx`, the footer block of `sidebar/Sidebar.tsx`, and the one privacy line in `launcher/JournalLauncher.tsx`. In `EntryEditor.tsx`, only the `MoodBar` line if its type changes: spec 01 owns that file.

## Tests

- Set up OpenAI only: the sidebar names OpenAI. Set up nothing: it says so and links to the provider section.
- Open `/settings#provider`: focus is on that section's heading.
- Run one Maintenance job: only its own button shows progress.
- Choose mood 7, press 7 again: the entry has no mood.

## Done when

Every status and privacy line on screen is true for every provider.
