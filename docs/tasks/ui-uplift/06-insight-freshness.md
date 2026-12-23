# 06 Insight freshness

**Status:** built, merged into `ui-uplift` on 23 December 2026. **Wave 2**, branch `feat/insight-freshness`. Built as written. Left out: noticing a rewrite of an entry that was read before fingerprints were kept.

## Problem

Once an entry has been indexed it says "Indexed", in green, forever. Rewriting the entry does not change that, so summaries, charts and the profile can describe text that no longer exists, and nothing says so. The Index page's update button skips these entries, and skips ones with an older record too, because it runs in `unindexed` mode (`IndexView.tsx`).

Updating stays manual. This spec makes the button do the right entries and lets pages say how many there are.

Two faults found while building spec 03 belong here, because they are about the same runs:

- **A cleared mood comes back.** Clearing a mood saves the same thing as never having rated the entry, so the next run fills in its own estimate.
- **Private mode does not stop a profile already being written.** It stops indexing, but the profile's stop control lives inside the Profile page, so text keeps going to the provider after the writer has said no.

## Behaviour

- When an entry is indexed, a short fingerprint of its text is kept with the record as `indexedHash`, in the store and in the file's frontmatter.
- `isInsightOutdated(entry)` is true when the entry has a fingerprint and its text no longer matches. This also catches edits made outside nopy.
- Entries indexed before this have no fingerprint. They count as current, so no one is asked to redo a whole journal because of an upgrade.
- Changes to title, mood, date or trailing space do not count.
- `needsInsight(entry)` is true for an entry that was never indexed, has a stale record, or is outdated. Entries with no text do not count.
- The `needed` run mode uses `needsInsight`. The `unindexed` and `stale` modes go if nothing uses them.
- Old insight data stays visible until it is replaced.
- What the indexer is asked, and what it extracts, does not change.

**A cleared mood stays cleared**
- Clearing keeps `moodSource: 'writer'` with an empty mood, in the store and in the file. The indexer's estimate is still kept in its own record, and is not used as the entry's mood.
- An entry the writer never rated is still filled in, as today.

**Stopping a profile**
- The profile store owns its run: `stopGenerating()` works from any page, and leaving the Profile page does not stop it.
- Turning on private mode stops indexing and profile writing. No further request is sent, and a half-written profile is not saved over a finished one.

The fingerprint is a small synchronous string hash, computed once per entry object and remembered, so a list of a thousand entries stays quick.

## Files

Owns `types/journal.ts`, `schemas/frontmatter.ts`, `services/entryRecords.ts`, `services/entryProcessor.ts`, `stores/journalStore.ts`, `utils/contentHash.ts` (new), `stores/profileStore.ts`, and the frontmatter lines in `services/fs.ts`. In `EntryEditor.tsx`, only the line in `persist` that works out `moodSource`; in `PrivateModeSection.tsx` and `ProfileView.tsx`, only the stop. In components, only the run mode passed by `IndexView.tsx` and `MaintenanceSection.tsx`. Labels change in specs 09, 11 and 12.

## Tests

- Index an entry, edit its text, and it needs insight. Undo the edit, and it does not.
- Change only its mood: it does not.
- Save it to a file, load it back, and the answer is the same.
- Load an entry indexed by v0.11 with no fingerprint: it is current.
- Run an update over one current, one rewritten and one new entry: two are processed.
- Clear a mood, then update insights: still no mood. Never set one: the estimate appears.
- Start a profile that needs several requests, turn on private mode after the first: no second request, and the old profile is still there.

## Done when

`docs/architecture/data-pipeline.md` describes the fingerprint and which entries an update covers.
