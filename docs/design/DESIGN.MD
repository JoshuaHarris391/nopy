# NOPY

*Design Philosophy & Visual Language*

Design Document v2.4 — December 2026

*Reconciled with the app as it stands after the UI uplift. Key changes from v2.3: Lora is the official face for headings and the companion, the type scale and the text colors are listed as real tokens with their measured contrast, the page has two widths and one shared left edge, corners follow a single surface token, and section 11 says what each thing is called.*

*The tokens live in `src/index.css`. Where a value here and a value there differ, the stylesheet is what people see, and this document is what needs correcting.*

---

## 1. The Core Idea

Nopy is a digital **notebook**, not a digital book.

A book is finished, authored, published — something you receive.
A notebook is in progress, yours, held — something you inhabit.

This distinction is the foundation of every design decision that follows. Nopy is a space the user *lives in*, not content they *consume*. The interface should feel like a well-loved Moleskine: personal, tactile, carrying the warmth of use without the clutter of ornament.

The name comes from *canopy* — the sheltering crown of a tree — and carries a specific emotional target: reading in a private, warmly-lit place on a quiet afternoon. That feeling is atmospheric, never literal. There are no leaves in the interface. The canopy is in the temperature, the materials, and the restraint.

---

## 2. The Ten Principles

These are the rules of the house. They are meant to be memorized, quoted, and used to settle arguments.

### I. Disciplined Warmth

Warmth lives in the materials — paper, ink, serif type, golden color temperature. Structure stays rigorous. The grid does not yield. Cozy is earned by restraint, never by quirk.

### II. Material Over Decoration

If an element is warm, it is warm because of what it is made of, not because we drew something warm onto it. Paper grain, not leaf clip-art. Serif type, not hand-lettered flourishes. The material does the work.

### III. The Notebook, Not the Book

This is a place to write, not a place to read someone else. Finished-feeling "published" polish is the wrong register. The interface should carry the quiet invitation of a blank page.

### IV. Presence Over Productivity

Nopy is a place the user goes *to slow down*. Every decision is measured against: *does this invite the user to stay, or push them to finish?* Streaks, badges, completion meters, and urgency cues are the wrong language.

### V. Architecture Is Cut, Interaction Is Held

Containers (cards, panels, dialogs) are barely softened — they are *architectural*, like a trimmed page that has been handled for years. The page itself, the sidebar and the book covers stay square. Interactive elements (buttons, inputs, tags) are always rounder than the surface they sit on — they are *things the user touches*, and a hand-held object has no points. This mixed geometry is the single most distinctive formal choice in the system. It rejects the uniform 16px-rounded language of every other wellness app.

### VI. Two Registers, One Material

The app is spare, textual, and disciplined. The marketing site is warm, expressive, and at higher volume. They share the same palette, typography, and materials — only the *amount* changes. Marketing is the app, turned up.

### VII. Fast for Infrastructure, Slow for Content

Navigation should vanish. Content should arrive. Menu transitions are instant; opening an entry, starting a session, or surfacing a reflection should feel like opening a book to a marked page — unhurried, deliberate, honored.

### VIII. Atmospheric, Not Literal

The forest is a feeling, not a graphic. No leaves, no branches, no woodland mascots. The "canopy" is evoked through green-flecked color, warm paper, dappled gradients, and the sense of being gently enclosed.

There is one exception, and it is deliberate. While a profile is being written, the Profile page offers a small game of catching falling leaves. Writing a profile can take minutes, and a wait is the one moment when the writer has nothing of their own to do in the app. The game has no levels and keeps no record, it sits below the progress and the Stop button and never covers them, and it is absent when the system asks for reduced motion. It appears nowhere else, and an empty page is never dressed with it.

### IX. The Writer Is the Content

The user's words are the most important thing on any screen they appear on. UI chrome — buttons, sidebars, metadata — should visibly defer. If a user's journal entry is on screen, nothing should compete with it.

### X. Nothing Twee

No whimsical copy that calls attention to itself. No rustic flourishes. No watercolor mushrooms. No typewriter sound effects. No "your cozy little nook" microcopy. The warmth must be trustworthy, or it isn't warmth — it's marketing.

---

## 3. The Two Registers

Nopy lives on two surfaces, and they behave differently.

**The App** is where the emotional work happens. It is spare, textual, confident, and quiet. The user is alone with their thoughts. Interface elements are present but recessive. The dominant visual material is the user's own writing, set on warm paper.

**The Marketing Site** is where the invitation happens. It uses the same palette and typography as the app but at higher expressive range: larger type, more generous whitespace, abstract color washes as hero backgrounds, and product imagery of the app itself. It can afford to be more beautiful because the user is not yet doing vulnerable work inside it.

Both registers share a material system. The marketing site is not a different brand; it is the same brand at a different volume.

---

## 4. Color

The palette is drawn from the canopy itself — forest greens, warm creams, and muted browns. It should feel like dappled sunlight through leaves, aged paper, worn leather, and the golden warmth of a summer afternoon.

### 4.1 Primary Palette (Light Mode)

| Name | Token | Hex | Role |
|---|---|---|---|
| Parchment | `--parchment` | `#FAF7F2` | Primary background — the page itself |
| Warm Cream | `--warm-cream` | `#F5F0E8` | Secondary background — cards, panels, sidebar |
| Ink | `--ink` | `#2C3E2C` | Primary text — headings, key content |
| Manuscript | `--manuscript` | `#3A3A3A` | Body text — journal entries, descriptions |
| Forest | `--forest` | `#5B7F5E` | Primary accent — filled buttons, active states, icons |
| Sage | `--sage` | `#6B8C6B` | Secondary accent — icons, borders, decoration |
| Amber | `--amber` | `#D4A574` | Warm accent — highlights, quotes, the focus ring |
| Bark | `--bark` | `#8B7355` | Tertiary — subtle borders, dividers, decoration |
| Stone | `--stone` | `#D4C9B8` | Neutral — borders, rules, inactive elements |

Two further sets stand apart from the palette. `--chart-1` to `--chart-8`, with `--chart-other` and `--chart-grid`, color the charts on Insights and are chosen to be told apart. `--cloth-*` is the book cloth on the shelf: pigment rather than light, so it keeps its values in dark mode, where `--cover-dim` lowers the covers like objects in a darkened room.

### 4.1.1 The No-Black Rule

Nopy contains no pure black, anywhere, ever. Every "dark" value in the system carries a trace of Ink green (`#2C3E2C`). This applies to:

- **Text** — always Ink or Manuscript, never `#000`
- **Shadows** — tinted with ink-green, not neutral gray (see 6.3)
- **Borders and dividers** — drawn from Stone, Bark, or Sage
- **Disabled states** — low-opacity Ink, not gray

This is a quiet but load-bearing rule. Neutral grays drift a product toward "software"; ink-tinted neutrals keep it anchored in the material world of the notebook.

### 4.2 Dark Mode — *"Midnight"*

Dark mode is not an inverted palette, and it is not a warmer one. It is a **different time of day**.

Where light mode draws its warmth from the paper itself — ambient, surrounding — dark mode draws its warmth from *specific points of light* against a cool, quiet ground. The metaphor is the room after dark: the lamp hasn't been turned on yet, the walls have gone blue, but the page still holds the amber of the last hours of daylight. The letters stay warm. The room goes cool.

This is deliberately not the "bourbon-lounge" dark mode common to wellness apps — all sepia, all brown, all heavy. Midnight has *space* in it. The cool ground breathes; the warm accents do the emotional work.

| Name | Token | Hex | Role |
|---|---|---|---|
| Parchment | `--parchment` | `#0F1420` | Primary background — the room after dark |
| Warm Cream | `--warm-cream` | `#171D2E` | Secondary background — cards, panels, sidebar |
| Ink | `--ink` | `#E8E4DF` | Primary text — warm white, not cool |
| Manuscript | `--manuscript` | `#C8C4BF` | Body text |
| Forest | `--forest` | `#6B9F6E` | Primary accent — brightened for legibility |
| Sage | `--sage` | `#7BA07B` | Secondary accent |
| Amber | `--amber` | `#E0B584` | Warm accent — now a primary source of warmth |
| Bark | `--bark` | `#A08A6C` | Tertiary — reads as golden highlight in dark mode |
| Stone | `--stone` | `#2A3040` | Neutral — cool blue-gray, anchors the palette |
| Gentle Green | `--gentle-green` | `#8BC18B` | Positive states |
| Soft Coral | `--soft-coral` | `#D49580` | Gentle alerts |
| Dusk Blue | `--dusk-blue` | `#92A8BC` | Informational |
| Sunlight | `--sunlight` | `#E0C48A` | Celebrations, milestones |

### 4.2.1 How Warmth Works Differently in Each Mode

This is the key insight that separates Nopy's dark mode from a naive inversion:

- In **light mode**, warmth is *ambient*. The whole environment is warm (Parchment, Warm Cream), and accents are restrained so they don't over-saturate an already-warm field.
- In **dark mode**, warmth is *sourced*. The environment is cool (blue-slate backgrounds), and the warm elements (Amber, Bark, Forest) glow against it.

A practical consequence: elements like Amber notifications or Forest buttons feel *brighter and more emphatic* in dark mode, because they are now the only warmth on screen. This is correct. Dark mode should feel slightly more event-driven, slightly more cinematic — like attention is being directed to specific moments of warmth against a resting ground.

### 4.2.2 Dark-Mode Shadows — Tinted, Not Black

The no-black rule is meant to hold in dark mode, too: shadows should be tinted toward the Parchment ground (`#0F1420`) rather than pure black. In light mode, shadows are ink soaked into paper. In dark mode, they are a deeper pool of the same night.

The tokens have not caught up with the rule. Their dark values are black at low strength:

| Token | Dark Mode Value |
|---|---|
| `--shadow-warm` | `rgba(0, 0, 0, 0.2)` |
| `--shadow-warm-hover` | `rgba(0, 0, 0, 0.3)` |
| `--shadow-warm-deep` | `rgba(0, 0, 0, 0.4)` |

At these strengths on so dark a ground the difference is hard to see. The rule still stands for anything new.

### 4.3 Semantic Colors

| Name | Token | Hex (light) | Role |
|---|---|---|---|
| Gentle Green | `--gentle-green` | `#7BAF7B` | Positive states, growth indicators |
| Soft Coral | `--soft-coral` | `#C4836A` | Gentle alerts, low-mood indicators (warm, never alarming) |
| Dusk Blue | `--dusk-blue` | `#7B8FA2` | Informational, reflection prompts |
| Sunlight | `--sunlight` | `#D4B87A` | Celebrations, milestones — held in reserve, not used yet |

### 4.3.1 Colors for Text

On light paper, Forest, Sage, Bark, Soft Coral and Gentle Green are too pale to read at small sizes. They are for lines, icons and decoration. Each has a deeper sister for words:

| Token | Light | Dark | For |
|---|---|---|---|
| `--forest-text` | `#3E6142` | Forest | Words that carry the accent, such as links in a reply |
| `--sage-text` | `#4F6E4F` | Sage | Quiet text: dates, counts, descriptions |
| `--bark-text` | `#7A6448` | Bark | Warm text: quotes, tags, links inside a sentence |
| `--coral-text` | `#99563C` | Soft Coral | Errors, and actions that cannot be undone |
| `--green-text` | `#457245` | Gentle Green | "It worked" |

In dark mode the plain hues are bright enough, so there each text token is simply its hue.

Text on a filled button uses `--on-accent`: white in light mode, the night ground (`#0F1420`) in dark. It sits on `--forest`, or on `--bark-fill` for the warm variant. A dangerous action is `--danger-fill` with `--on-danger`.

Entries that mention harm carry a small marker, which must never be hard to read. Each of the two has a color for its words, a wash behind them, and a line around them:

| Marker | Text (light / dark) | Fill | Line |
|---|---|---|---|
| Monitor | `--monitor-text` `#8A5A12` / `#E2B768` | `--monitor-fill` | `--monitor-line` |
| Concern | `--concern-text` `#8F2A20` / `#EBA398` | `--concern-fill` | `--concern-line` |

What the writer has said is set in `--said-ink`, in a conversation and under its name in the list: Manuscript mixed with Parchment, 78% of it in light mode and 72% in dark.

The fills and lines of the markers are see-through, so the page shows through them and they need no dark value of their own.

### 4.4 Color Rules

- Never pure white (`#FFFFFF`) as a background — always Parchment or Warm Cream.
- Never pure black (`#000000`) for text — always Ink or Manuscript.
- Forest green is reserved for interactive elements. It is the app's signature; overuse dilutes it.
- Amber is an *event color*. It marks moments of significance. If Amber appears on every screen, it signifies nothing.
- Semantic colors (Coral, Dusk Blue, Sunlight) should remain rare. When something turns coral, the user should notice.
- All text must pass WCAG AA: a contrast of at least 4.5 to 1 with what is behind it.
- Text never uses a plain hue where a `-text` token exists, and never Stone.

Contrast, worked out from the tokens in `src/index.css`:

| Text | Light, on Parchment | Light, on Warm Cream | Dark, on Parchment | Dark, on Warm Cream |
|---|---|---|---|---|
| `--ink` | 10.7 | 10.1 | 14.5 | 13.2 |
| `--manuscript` | 10.6 | 10.0 | 10.6 | 9.6 |
| `--said-ink` | 5.5 | 5.2 | 6.0 | 5.4 |
| `--forest-text` | 6.5 | 6.1 | 5.9 | 5.4 |
| `--sage-text` | 5.3 | 5.0 | 6.2 | 5.7 |
| `--bark-text` | 5.2 | 4.9 | 5.5 | 5.0 |
| `--coral-text` | 5.2 | 4.9 | 7.3 | 6.7 |
| `--green-text` | 5.2 | 4.9 | 8.8 | 8.0 |
| `--monitor-text`, on its fill | 4.8 | 4.6 | 7.2 | 6.4 |
| `--concern-text`, on its fill | 6.2 | 5.9 | 7.8 | 7.1 |

| Text on a fill | Light | Dark |
|---|---|---|
| `--on-accent` on `--forest` | 4.5 | 5.9 |
| `--on-accent` on `--bark-fill` | 5.6 | 5.5 |
| `--on-danger` on `--danger-fill` | 5.5 | 7.3 |

And the reason the text tokens exist, in light mode on Parchment: Forest 4.2, Bark 4.1, Sage 3.5, Soft Coral 2.8, Gentle Green 2.3, Amber 2.0.

How the numbers are made: the WCAG 2 formula, `(lighter + 0.05) / (darker + 0.05)`, where each side is the color's relative luminance. A see-through fill is first blended with the page under it. Numbers are cut to one decimal, never rounded up. The paper grain is not counted. `src/__tests__/design/contrast.test.ts` does the same sums on every run and fails when a pair drops below 4.5, so change a color and the test says at once whether it can still be read. The table is for people; update it when a token changes.

---

## 5. Typography

Typography is doing most of the aesthetic work in Nopy. It deserves more attention than any other subsystem.

Nopy uses a **mixed-family system**: serifs for content (what the user reads and writes), a sans-serif for UI chrome (what the user operates). This is not a compromise — it is a deliberate separation of *voice* from *infrastructure*. The serifs hold the emotional register; the sans keeps the interface legible and quiet at small sizes without pretending to be a book when it isn't one.

### 5.1 The Typographic Stack

| Role | Face | Token | Use |
|---|---|---|---|
| Display | **Lora** | `--font-display` | Page and entry titles, large numbers, marketing hero |
| Heading | Lora | `--font-heading` | Section titles |
| Page title | Lora | `--font-title` | The wordmark, book covers, the titles of the shelf and a month |
| Body | **Source Serif 4** | `--font-body` | Journal entries, long-form reading |
| UI | **Source Sans 3** | `--font-ui` | Buttons, labels, nav, metadata |
| Companion | Lora | `--font-agent` | The AI companion's voice (see 5.2) |
| Mono | **JetBrains Mono** | `--font-mono` | Paths, addresses, technical metadata |

Four tokens name one face today. They are kept apart by role, so that one voice can change without the others.

The four families come with the app and are loaded in `src/fonts.css`, which claims only the weights and scripts nopy is drawn with. A token names only a face that loads or a fallback for it. After the face comes a near equivalent where one exists (Charter, Nunito Sans, Fira Code), then a common face or the system's own serif, sans or mono.

### 5.2 The Companion Has Its Own Type

The AI companion's messages are set in **Lora**, the same face as the headings — not the body serif the user writes in. This is a subtle but important distinction: the companion is *not the user*, and its voice should not camouflage itself as the user's own writing. A slightly warmer, more editorial face gives the companion a presence — like a letter from a thoughtful correspondent set in a different hand from your own.

This is the material equivalent of a therapist's voice: familiar, but distinctly *other*. Giving the companion its own type is also what *holds* its messages on the page, so they need no bubble around them. The writer's own messages sit on Warm Cream, in the face they write in.

What the writer has sent is quieter than the reply to it: 16px in `--said-ink`, where the companion's words are 19px in Manuscript. In a conversation the reply is what is new, and one's own words are there to look back at. While the writer is writing it is the other way round: their words are 18px in full Ink, and nothing on the page is stronger.

### 5.3 Typographic Scale

One scale of ten sizes, rendered across the stack above:

| Token | Size | Use |
|---|---|---|
| `--text-display` | 44px | The year on a book cover |
| `--text-h1` | 32px | An entry's title, the wordmark |
| `--text-h2` | 24px | The title of a month or the shelf, large numbers |
| `--text-title` | 20px | Page titles in the header, section titles in a page |
| `--text-reply` | 19px | The companion's words in a conversation |
| `--text-body` | 18px | Long-form reading, a message being written, titles of cards, dialogs and sections in Settings |
| `--text-said` | 16px | What the writer has said, in a conversation and in the list of them |
| `--text-ui` | 14px | Buttons, nav, settings |
| `--text-label` | 13px | Labels, descriptions, quiet controls |
| `--text-meta` | 12px | Timestamps, word counts, tags — in `--sage-text`, never plain Sage |

A size typed as a number is how a scale drifts, so `src/__tests__/design/styleScan.test.ts` reads every component and fails on one. It also fails on text in Stone or plain white. The few exceptions are listed in the test with their reasons.

The size of an entry on its own page is the writer's choice, from five steps in the editor, and is remembered. The marketing site may go far larger (80–120px for a hero): same faces, higher volume.

Body text leans **larger than SaaS convention**. A journal is for reading; body text should feel like an open book, not a Slack message.

### 5.4 Reading Width

Content areas are capped at `--content-max: 720px`. This produces a reading line of roughly 60–75 characters in Source Serif 4 at 18px — the zone where long-form prose is most comfortable to read. This cap is honored on all content surfaces (journal entries, the companion, profile prose) regardless of viewport width. The user's writing never stretches to fill a 1600px monitor.

### 5.5 Typographic Rules

- Never justify body text. Left-aligned, ragged right, like a book.
- Use true small caps and old-style numerals where the face supports them.
- Em dashes, not hyphens, for parenthetical breaks — they feel considered.
- Curly quotes always. Straight quotes are forbidden.
- Sans-serif UI stays sans-serif. Do not "upgrade" a button label to serif because it feels more literary; the mixed system only works if the split is clean.

---

## 6. Shape, Structure, and Space

### 6.1 Corners — The Mixed System

Nopy uses two corner radii, and a third for one thing only. They are applied by *role*, not by aesthetic preference.

**Barely softened (`--radius-surface: 3px`) — surfaces:**
- Cards, panels, content containers
- Dialogs, popovers, notices
- Quotes

These are cut like paper, and then used. A trimmed page that has been handled for years has lost its point but not its edge. The rule is *barely softened, always less than a button*.

Every container takes its corner from this one token, and none writes a number of its own, so one line of `src/index.css` changes them all.

A few things hold to a straight edge:
- The page, the sidebar and the writing surface are square, because they are not a card lying on the page. So are the book covers on the shelf: they are cut book cloth.
- A block marked only by a bar at its left, such as a quote, keeps that side straight. Rounded, the bar looks bent. A card with a line all the way round is rounded on all four corners, bar or not.
- Two boxes that meet are one panel: only its outer corners are softened.

**Gently rounded (`--radius-sm: 6px`) — interactive elements:**
- Buttons, links that look like buttons, menu items
- Inputs, selects, form fields
- Month tabs and other small controls

These are *things the user touches*. A held object has no sharp points. The gentle rounding signals interactiveness without descending into the generic 16px+ rounding of the wellness-app category.

**Round (`--radius-words: 18px`) — what holds the writer's words to the companion:**
- The box a message is written in
- What the writer has sent
- The paper behind a conversation in the list, while it is pointed at

Most of a conversation is words with nothing around them, so whatever holds the writer's own has to be known at a glance. Cut like a card, these looked like one more panel. With round corners they are plainly something said, and the writer finds their own words in a long conversation without reading. The radius is for this and nothing else: not for cards, panels, dialogs or buttons. The button in the message box is a circle. On the page of conversations the box has round ends (31px, half its height), so that it is a bubble while it holds one line: there it is the one thing on the page that asks to be written in.

**Exception:** Avatars, mood dots, and other circular markers remain fully circular. Pills — tags, markers, switches — have round ends.

The test: *Is this element a surface that holds content, or an object the user acts upon?* Surfaces are softened by 3px, objects by 6px, and only what the writer says to the companion by 18px.

### 6.2 Borders and Rules

Hairline rules only. One pixel, in Stone or Bark. Rules are used to divide sections, not to enclose them. Heavy borders, double rules, and boxed containers are editorial anti-patterns.

### 6.3 Elevation — Ink-Tinted Shadows

Nopy does not use pure-black shadows. All shadows are tinted with Ink green, producing a subtly warm penumbra that feels like ink soaked into paper rather than a software drop-shadow.

| Token | Value | Use |
|---|---|---|
| `--shadow-warm` | `rgba(44, 62, 44, 0.06)` | Resting state — cards on page, as `0 2px 8px` |
| `--shadow-warm-hover` | `rgba(44, 62, 44, 0.12)` | Hover, as `0 6px 22px` |
| `--shadow-warm-deep` | `rgba(44, 62, 44, 0.18)` | Dialogs and popovers, as `0 12px 40px` |

The tokens are colors only. Each component writes the offset and blur beside them, as shown.

Shadows remain restrained. Most elements should feel *printed on* the page, not *floating above* it. `--shadow-warm-deep` is reserved for true overlays — modals and popovers — and for a card while it is being dragged, never for decorative lift.

### 6.4 Whitespace

Generous. Breathe. The page is not a resource to conserve. A journal entry screen might have half its pixels empty, and this is correct. Whitespace is the primary signal that the user has space to think.

### 6.5 Paper Texture

A subtle grain laid over the whole window. The texture must:

- Be *nearly imperceptible* at normal viewing distance — felt, not seen.
- Resemble the tooth of real paper stock, not a Photoshop filter.
- Tile seamlessly without visible repetition.
- Stay crisp on any display. It is drawn as noise in an inline SVG in `src/index.css`, so there is no image to provide at several sizes.
- Suit both modes. Light mode darkens the paper with it at a strength of 0.15; dark mode lifts the ground with it at 0.03.

If the texture becomes noticeable, it has failed. It should only be missed when it is removed.

### 6.6 The Page Frame

| Token | Value | Role |
|---|---|---|
| `--content-max` | `720px` | The *reading* width: entries, the companion, the profile, Insights, Settings |
| `--content-wide` | `1000px` | The *wide* width: the shelf, a month's cards, All entries, What nopy reads |
| `--page-gutter` | `44px`, or `20px` in a window under 640px | The least space between the column and the edge of the page |
| `--sidebar-width` | `221px`, or 64px folded | Primary nav rail width |

Two widths, and no page invents a third. The reading width is load-bearing — it enforces a comfortable line length on every surface that holds prose (see 5.4). The wide one is for things that are scanned rather than read.

Header and content share one centered column, so **the page's title and the content under it start on the same line down the left edge**. Moving between pages of the same width, that edge does not move. `MainHeader` and `PageBody` do this when given the same `width`; a page should not set its own margins. The back arrow hangs in the gutter, so a page that has one starts no further right than a page that has not.

**Conversations**, the companion's page, begins with the box to write in, and has every conversation under it, the one last written in first. What holds words there, the box and the paper behind a row that is pointed at, reaches 24px past the column on both sides. So the words themselves start in line with the page's title, and the times end where the column ends.

**A conversation is the exception.** It has the whole window: no sidebar, no header, no lines. There is a way back in words, a menu, and one column 720px wide. The title scrolls away with the words, like one in a notebook. The title and the companion's words are set in by 24px, in line with the writer's words inside their paper, and the message box is the same paper with a line round it. Words fade into the page at the top and bottom instead of being cut. A message's time shows only when it is pointed at. Before adding anything here, ask whether it takes something away from around the words.

---

## 7. Motion

The governing principle: **fast for infrastructure, slow for content.**

Motion in Nopy is encoded into three tokens, each with a defined role. Developers and designers should use the token, not a one-off value.

| Token | Duration | Easing | Use |
|---|---|---|---|
| `--transition-fast` | `150ms` | `ease-out` | Hover states, button presses, menu opens, tab switches, toasts, modal close |
| `--transition-gentle` | `280ms` | `ease-out` | Default for most interactions — the "normal" pace of the app |
| `--transition-slow` | `450ms` | `cubic-bezier(0.4, 0, 0.2, 1)` | Opening a journal entry, entering a session, surfacing the companion, transitions into content |

### 7.1 The Rule

- **Infrastructure is fast.** Navigation, menus, toggles, hovers — the plumbing of the app — uses `--transition-fast`. The user's time is respected. Administrative motion disappears.
- **Content is slow.** Opening something the user will read or write in — a journal entry, a session, a reflection — uses `--transition-slow`. Content arrives; it is handed to the user; the transition is the handoff.
- **Everything else** uses `--transition-gentle`. When in doubt, gentle.

### 7.2 What Is Absent

No parallax. No loading spinners where a skeleton will do. No decorative motion. No animated illustrations. No "breathing" buttons. No celebration confetti.

### 7.3 The One Ambient Motion

A single permitted ambient motion: a soft, slow blink on the text cursor when the user is invited to write. This is the app breathing — not decorative, but alive. It suggests the page is listening. The cursor is the system's own, colored Forest.

### 7.4 Words Like Ink

A reply from the companion comes up out of the page, one word after another, as if the page were writing it. Nothing types and nothing blinks.

- A word drifts into its place, once. It starts up to half an em to the right, slightly tilted, drifts a little past its place and comes back to rest. Each word comes its own way, at random. After that it is ordinary text and never moves. No other word moves with it.
- Its ink goes from bare paper to full strength, and turns Forest green on the way. There is no blur. `--fresh-ink` is Manuscript with the green of Forest.
- About 12 words a second. The ink of each takes a little over a second and its way 2 seconds. A bullet, a quotation's bar and the lines of a table come up with their first word.
- The pace belongs to the page and never follows the provider. A long reply goes a little faster, up to 18 words a second. The writer can answer while words are still coming up.
- The page never follows line by line. When the words reach the bottom it moves once: in about a second it gathers speed, travels and slows down, until the first line of the reply is at the top. Then it lies still, however long the reply gets. The writer's hand always wins. With "Reduce motion" on it is the same move, at once.
- Only a reply that is being written does this. Everything else that is opened is simply there. With "Reduce motion" on, whole words appear as they arrive.

The owner chose the numbers of the words. They are in `src/config/wordAnimation.ts`, and only there. Those of the scroll are in `src/config/replyScroll.ts`.

---

## 8. Iconography

Line icons only. Thin stroke (1.5px), rounded caps, drawn on a consistent grid. **Lucide** or **Phosphor Regular** are appropriate starting libraries.

Icons appear:
- In navigation (small, Sage-colored)
- Inside buttons (paired with a label, never alone unless the function is unambiguous)
- As metadata prefixes (word count, read time)
- As the header's back arrow (`ArrowLeft`, icon-only, named "Back to X" in its tooltip and aria-label). Chevrons stay reserved for stepping prev/next; a breadcrumb, where one exists, replaces the arrow rather than sitting beside it. In a conversation the arrow has its word beside it, because there is no other navigation on the page

Icons do not appear:
- As decoration
- In empty states (use typography instead)
- In the journal writing surface itself

The brand should ultimately develop a small set of custom icons for the product's signature actions (new entry, start session, reflection). These may carry a slight engraved/woodcut quality, echoing the wordmark's secondary mark.

---

## 9. Imagery

### 9.1 In the App

None. The app contains no photography and no illustration, the game in Principle VIII aside. The user's writing, well-set on warm paper, is the imagery.

### 9.2 On the Marketing Site

**Abstract color washes only.** Large, soft gradients sampled from the app's palette — parchment into sage, amber into bark, dusk into cream. These function as atmospheres rather than pictures.

No stock photography. No hands holding journals. No candles, tea cups, cozy cabins, fireplaces, or forests. The market is saturated with this imagery and Nopy must never be confused with it.

**Product shots are welcome.** Screenshots of the app itself, set against warm backgrounds, are the strongest possible marketing imagery: the restraint of the app becomes the promise of the brand.

### 9.3 The Wordmark Mark

A small engraved/woodcut-style glyph accompanying the "nopy" wordmark functions as a secondary brand signature — the modern equivalent of a book publisher's colophon. It may appear:

- Beside the wordmark at the top of the sidebar
- Alone on the page while a journal opens
- As a favicon
- Enlarged as a decorative element on marketing section breaks
- As a closing mark at the end of long-form content (the colophon tradition)

The glyph should feel *printed*, not *drawn* — rough-edged, single-color, carrying the texture of ink on paper.

---

## 10. The Wordmark

"nopy" set in a distinctive serif, always lowercase. The lowercase is important: it carries the cozy, unassuming quality. Uppercase "NOPY" reads as a tech company; lowercase "nopy" reads as a notebook label.

The wordmark is the brand's primary asset. It should be treated with the seriousness of a book publisher's logo: specific letterspacing, specific optical adjustments, deployed at consistent proportions. A bespoke or lightly customized serif is warranted precisely because there is no icon to hide behind.

The wordmark pairs with the small woodcut mark (section 9.3) as a secondary lockup. Together they form the brand's signature.

---

## 11. Writing and Voice (placeholder)

The app's voice is *companion-like* — addressing the user as a gentle, literate presence rather than a tool. A dedicated voice and copywriting document is forthcoming. Until then, two guardrails:

- The companion speaks at **moments of significance** (prompts, reflections, AI messages). Administrative UI (settings, navigation, buttons) remains plainly labeled.
- There is a razor-thin line between *gentle companion* and *twee AI concierge*. When in doubt, write less and more plainly.

### 11.1 One Name for Each Thing

Each thing in the app has one name, wherever it appears. Names are plain words for what the writer gets, not for how it is made.

| Use | Instead of |
|---|---|
| Shelf (the journal's years only) | Shelf, for what the companion reads |
| All entries | Index, when it means the list |
| Update insights (Insights page); Rebuild all insights (Settings) | Index, Re-index, Update Index |
| Conversation | Chat, Session |
| Companion (the area, and its line in the sidebar) | Chat |
| Conversations (its page, and every way back to it) | Companion, Chat history |
| What nopy reads | Context, Shelf |
| Talk it through | Start Session |
| Entries to include | Scope |
| Revise, Start fresh | Build: Incremental, Full |
| Plenty of room, with the number on hover | ~150 tok |

"Index" stays in two places, because both show something exactly as it is: the heading "Journal Entry Index" in the full view of Recent entries, which is word for word what the companion is sent, and the field names in an entry's raw details.

These are names on screen. Code, stores and the journal's files keep the words they have.

---

## 12. Anti-Patterns (Things Nopy Is Not)

A list to be held close. If the design starts to resemble anything in this list, something has gone wrong.

- The Headspace/Calm school — too saccharine, uniformly rounded, too illustrated
- The Notion/Linear school — too cold, too grid-forward, too "productivity"
- The cozy-aesthetic Pinterest board — mushrooms, cottagecore, rustic calligraphy
- The meditation-app gradient — generic purple-to-pink "serenity"
- The clinical journal app — forms, scores, charts, "CBT worksheet" energy
- The AI chatbot aesthetic — bubbles, avatars, conversational UI conventions
- The "wellness startup" landing page — stock photos of meditating people, gradient buttons, soft-sell copy

Nopy is a *notebook with a quiet, well-read friend inside*. Everything flows from that.

---

## 13. Applying This Beyond the Product

This design language is intended to extend to:

- **App UI** (primary surface, most restrained)
- **Marketing site** (same language, higher volume)
- **Documentation** (treated as editorial — long-form serif, generous margins)
- **Email and notifications** (plain, serif, minimal chrome)
- **Social and PR assets** (wordmark and mark, abstract washes, product screenshots)
- **Any future extensions** (onboarding guides, physical merchandise, conference materials)

The test for any new surface is: *does it feel like it came from the same notebook?* If a designer would plausibly sketch the new asset in the margins of the product itself, the answer is yes.

---

*End of document. Version 2.4, December 2026. A full voice and copy guide is to follow in a separate document. The app's components are described in [`docs/architecture/components.md`](../architecture/components.md).*