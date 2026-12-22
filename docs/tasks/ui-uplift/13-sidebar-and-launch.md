# 13 Sidebar and launch

**Status:** planned. **Wave 3**, branch `feat/sidebar-and-launch`.

## Problem

The sidebar lists six pages in an order that suits the code: Chat, Context, Profile, Insights and Index all under "Understand". People write, then talk, then look back. And nopy asks which journal to open every time, even when there is only one.

## Behaviour

**Sidebar**

| Group | Items |
|---|---|
| Write | Journal |
| Talk | Companion |
| Look back | Insights, Profile |

- Companion opens `/chat` and is also active on `/context`. Journal is active on every `/journal` page.
- The All entries page is reached from Journal, and What nopy reads from Companion. Neither is in the sidebar.
- Private mode leaves Write and the status line.
- With the sidebar folded, each icon has a tooltip and a name.
- `labelForPath` gives the new names, so "Back to…" reads correctly.
- The window title, if any page sets one, matches.

**Work in the background**
- Updating insights and writing a profile show in the sidebar above the status line: what is running, how far, and Stop. Folded, it is a small ring with the same words in its tooltip.
- Notices show there too while the sidebar is open: results and errors stack above the status line, in the sidebar's width. Nothing on the page is covered, and nothing moves. Since spec 04 a notice pushes the page down, which would shift the text under someone who is writing.
- With the sidebar folded, or on the web under 768px, notices stay where spec 04 put them, at the top right. Running work is the ring when folded and a notice under 768px.
- They are announced to screen readers once, wherever they show.

**Bottom bar** (web, under 768px)
- Journal, Companion, Insights, Profile, Settings.
- Pages end above the bar, so it never covers the editor's footer or the message box.

**Launch**
- With exactly one recent journal, and its folder there, nopy opens it. The page shows the nopy mark on paper while it loads, for as long as it takes and no longer.
- With none, or two or more, the launcher shows as today.
- If the folder is missing or cannot be opened, the launcher shows with the reason.
- Opening this way loads from disk exactly as choosing it does.
- Changing journal stays in Settings, under Journal.

## Files

Owns `app/NoticeStack.tsx`, `components/ui/NotificationCard.tsx`, `components/sidebar/*`, `components/launcher/*`, `app/*`, `services/routeLabels.ts` apart from spec 08's two labels, and `services/journalSwitch.ts`.

## Tests

- Start with one recent journal: its entries are showing and no launcher appeared.
- Start with two: the launcher asks. Start with one whose folder is gone: the launcher explains.
- On `/context`, Companion is the active item.
- In private mode, Journal is the only page listed.
- Start an update, move to another page: the sidebar shows it running, and Stop stops it.

## Done when

One action, New Entry, separates launch from the first word for someone with one journal.
