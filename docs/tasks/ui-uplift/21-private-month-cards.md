# 21 Month cards in private mode

**Status:** built by the director, because it is one condition, and merged into `ui-uplift` on 23 December 2026. **Wave 7**, branch `feat/private-month-cards`. Beside spec 22, which touches no file of this one.

## Why

Tags are written by the AI. Private mode hides everything the AI wrote, and the list of all entries already hides them, but the cards of a month still show them. The owner chose to hide them there too (23 December).

## Behaviour

- While private mode is on, the cards on a month's page show no tags. The room they took goes with them.
- Moods stay, as they do in the list of all entries.
- Switching private mode off brings the tags back. Nothing is deleted from an entry or its file.

## Files

`src/components/journal/EntryCard.tsx`, `privateMode.test.tsx`, the paragraph on private mode in `README.md`, and `docs/architecture/components.md`.

## Tests

Open a month in private mode: the entry's title, words and mood are there and its tags are not. Switch it off: the tags are there.
