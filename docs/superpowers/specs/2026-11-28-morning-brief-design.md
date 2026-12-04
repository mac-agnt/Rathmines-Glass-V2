# Morning Brief: design

Date: 2026-11-28. Status: approved (layout B, owner only, with voice note).

## What it is

The owner's 07:00 read, and the front page of the Briefing agent that already exists in the template
(`AGENT_DEFS` "briefing", the "Morning briefing" routine). It replaces opening six tools before coffee
with one three-minute read. Sentences, not tiles. It is judged by what it leaves out.

It answers the owner's morning questions in order: is anything on fire, what needs me, how is the money,
who is in, what is coming, and can I trust this.

## Where it lives

- A top-bar tab in the Home group: `Home · Brief · Dashboard`. The side rail keeps Home lit on Brief.
- Entry points: a "Morning brief" widget at the top of Home's right rail (Read, Listen), and ⌘K.
- Home's centre column is untouched (locked rule).

## Layout (B: brief + today rail)

Story column on the left, today rail on the right. When the content area is narrower than about 1020px
the rail folds under the story (a container query, so it follows the shell, not the window).

Two layers. The top is the thirty-second read; everything below explains the whole night in full.
(Revised 2026-11-28 after the first review: owners want the brief to show everything, explained, not a
short list. The top stays short; the areas carry the detail.)

Story, top to bottom:
1. Meta line: status chip (calm, watch, act), date, compiled time, read time.
2. Greeting ("Good morning Martin", set like Home's greeting, name in the accent), then the headline under it as a
   plain lede: one sentence, at most 20 words, with no greeting or verdict of its own (the status chip is the verdict).
3. Voice note: play, waveform, time.
4. Section bar: sticky, one tab per section with its count. Follows the scroll and the voice; click to jump.
5. Needs you: at most 3 decisions only the owner can make, acted on in place, actions centred in the row.
6. Areas, always in this order: Inbox, Messages and calls, Money, Customers and sales, Jobs and operations.
   Each has a summary sentence, optional numbers (what moved off its normal, with sparklines) and items.
   Every item: who (avatar, initials or the tool's badge), when, a tag, a title, what happened, a note on
   why it matters or what Pulse did, and at most one action. The inbox ends with what was filed.
7. Agents overnight: what the agents did while the owner slept, and the time it saved.
8. All clear: one line of what was checked and is fine.

Rail (sticky, scrolls on its own when tall): Coming up (from the Work calendar seed), Team, Read from
(each tool, when it synced, and what failed).

When every Needs you item is handled, the section settles into a "You're briefed" state.

## Voice note

Press play and Pulse reads the brief aloud, while the page highlights the line being read and scrolls to it.

- Browser speech (Web Speech API). No backend, no keys, works offline.
- The script is written for the ear in `briefData.js` (numbers as people say them), one line per target.
- Lines for items already handled are skipped. "Coming up" is spoken from the calendar.
- Voice preference per client (`voice.lang`, en-IE first for Irish clients). Hidden if the browser has no speech.
- Pause resumes from the start of the current line. Leaving the page stops it.

## Data contract: `src/logic/briefData.js`

- `BRIEF_SOURCES`: every tool the brief reads, with tint, abbreviation, last sync and an optional failure.
- `BRIEF`: `compiledAt`, `readMins`, `status`, `headline`, `needs`, `areas`, `team`, `agents`, `clear`, `voice`.
- `areas[]`: `id` (inbox, messages, money, customers, operations), `title`, `tab`, `sources`, `summary`,
  optional `footer` and `numbers`, and `items` (`who`, `org`, `person` or `initials` + `tint`, `at`, `tag`,
  `title`, `text`, `note`, `source`, `action`, `sync`).
- `needs[]`: `id`, `kind` (decision, deadline, overdue, risk), `title`, `why` or `joined` (one fact per tool),
  `sources`, `primary` and `secondary` actions, optional `sync`.
- Actions: `done` (mark handled with that label), `ask` (send the question to Helios on Home),
  `open` (open an approval's work viewer).
- `sync.inbox` is an `ITEMS` key and `sync.approval` an Approvals id, so acting in the brief updates
  the Action inbox, the Home pill and Agents › Approvals too.
- Text tokens keep it evergreen: `{today}`, `{in:N}` (weekday N days ahead), `{owner}`.

## Customisation model

Principle: the grammar is fixed, the vocabulary changes. Every business worries about the same things at
7am (money, demand, delivery, people, risk, decisions). Sections never change per client; nouns, tools and
thresholds do.

| Tier | Who | What | Where |
| --- | --- | --- | --- |
| Template | Us, once | Sections, layout, actions, voice engine | Code, locked like Ontology |
| Client | Us, at reskin | Names, nouns, tools, items, thresholds, voice script | `briefData.js`, from an industry pack |
| Owner | Them, in the app | What it covers, when it lands | Briefing agent tune flow |

Signal kinds are the reusable bricks: decision, deadline, overdue, stalled, variance, threshold, capacity,
absence, system, sentiment, win. An industry pack picks signals, renames nouns and sets thresholds:

| Signal | Trades supplier | Car dealer | Accountancy |
| --- | --- | --- | --- |
| decision | PO over €10k | Trade-in valuation | Engagement letter |
| stalled | Job waiting on stock 3 days | Car on forecourt 60 days | Return waiting on client 14 days |
| deadline | Lease notice | NCT before handover | Filing due |
| system | Xero sync failed | Lead feed stopped | Bank feed broken |

Discovery hook for `/demo`: ask three questions on the sales call and play the answers back as the brief.
1. What do you check first every morning, and where? (sources)
2. What did you wish you had known before 9 last week? (signals)
3. What decision always ends up waiting on you? (needs you)

Rules that keep it a brief:
- One headline and at most 3 Needs you at the top. The areas below carry everything else, explained.
- Every line names its source. No source, no line.
- At least one Needs you item joins two or more tools on one record. That is the line that sells.
- Every area item explains itself: what happened, then why it matters or what Pulse already did.
- Numbers live in sentences. Tiles stay on the Dashboard.
- Clients hide or reword; they never add section types. A new section goes into the template for everyone.

## Out of scope for v1

Briefs per role, evening and weekly editions, real delivery to WhatsApp or email, premium recorded voices,
industry pack files, `/demo` writing `briefData.js` from a transcript (next sub-project).

## Verification

`npm run typecheck`; Home, Brief and Dashboard tabs (highlight on the right tab, Agents under Home,
Ontology first, nothing new in the Home centre); light theme; 375px; voice plays, highlights and stops on
leaving the page.
