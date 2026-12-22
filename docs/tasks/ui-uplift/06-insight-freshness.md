# 06 Insight freshness

**Status:** planned. **Wave 2**, branch `feat/insight-freshness`.

## Problem

Once an entry has been indexed it says "Indexed", in green, forever. Rewriting the entry does not change that, so summaries, charts and the profile can describe text that no longer exists, and nothing says so. The Index page's update button skips these entries, and skips ones with an older record too, because it runs in `unindexed` mode (`IndexView.tsx`).

Updating stays manual. This spec makes the button do the right entries and lets pages say how many there are.

## Behaviour

- When an entry is indexed, a short fingerprint of its text is kept with the record as `indexedHash`, in the store and in the file's frontmatter.
- `isInsightOutdated(entry)` is true when the entry has a fingerprint and its text no longer matches. This also catches edits made outside nopy.
- Entries indexed before this have no fingerprint. They count as current, so no one is asked to redo a whole journal because of an upgrade.
- Changes to title, mood, date or trailing space do not count.
- `needsInsight(entry)` is true for an entry that was never indexed, has a stale record, or is outdated. Entries with no text do not count.
- The `needed` run mode uses `needsInsight`. The `unindexed` and `stale` modes go if nothing uses them.
- Old insight data stays visible until it is replaced.
- What the indexer is asked, and what it extracts, does not change.

The fingerprint is a small synchronous string hash, computed once per entry object and remembered, so a list of a thousand entries stays quick.

## Files

Owns `types/journal.ts`, `schemas/frontmatter.ts`, `services/entryRecords.ts`, `services/entryProcessor.ts`, `stores/journalStore.ts`, `utils/contentHash.ts` (new), and the frontmatter lines in `services/fs.ts`. In components, only the run mode passed by `IndexView.tsx` and `MaintenanceSection.tsx`. Labels change in specs 09, 11 and 12.

## Tests

- Index an entry, edit its text, and it needs insight. Undo the edit, and it does not.
- Change only its mood: it does not.
- Save it to a file, load it back, and the answer is the same.
- Load an entry indexed by v0.11 with no fingerprint: it is current.
- Run an update over one current, one rewritten and one new entry: two are processed.

## Done when

`docs/architecture/data-pipeline.md` describes the fingerprint and which entries an update covers.
