# Pulse template: rules for customising

This repo is a template. It gets copied and re-skinned for each client (new name, data, labels, colours).
When customising, follow these rules. They override anything a client brief implies.

## Locked layout (never change)

1. **Side rail order is fixed: Home, Briefing, then the Dashboards group (Overview, one dashboard per area, any added ones, Add dashboard), then the Workspace group: Agents, Approvals, Records, Work, Activity.**
   Records and Work nest their tabs in the rail. Rename labels, swap icons and rename the two groups in `NAV` (`data.js`);
   `PulseLogic.js` puts the order back (`NAV` guard near the top). Don't remove the guard.
2. **Records: Ontology is the first tab and is never removed.**
   Order is Ontology, Files, Contacts, Data, then any client tabs. Records opens on Ontology.
   The graph is drawn clean, with nothing laid over it: no rings, sweeps or readouts (`drawGraph` in `PulseLogic.js`). Links take their cluster's colour (`CLUSTERS` in `data.js`) and dots are lit beads; don't put a head-up overlay or guide circles back.
   **Data** (`RecordsData.tsx`) shows the tools that used to be silos as connector cards feeding the one database, then each team's tables. Re-skin it in `src/logic/orgData.js`: `CONNECTORS` (what each tool brings in, what it holds, which teams it feeds, and which agent looks after it), `TABLE_ROWS` (rows per table and the connector that feeds it), `DATA` and `DB`.
   A connector shows the tool's real logo on one tile and the company on the other, with code flowing between them like water through a narrowing (`src/components/DataStream.tsx`, a canvas; its colour and typeface come from `.cn-stream`). Logos live in `src/components/brandMarks.tsx`: each tool's real full-colour mark and the tile colour its app icon sits on. Add a client's tools there and use `<BrandLogo tool="…">` wherever a tool is named. Don't stand initials, a generic icon or a one-colour glyph in for a tool that has a logo.
   **The demo shows nothing failing.** Every connector is live and no seed says a sync, token, routine or automation failed, stopped, expired or was retried. Things the owner must decide (approvals, overdue debt, an unassigned visit) are fine; the product breaking is not. Keep it that way when re-skinning: the failed-state code stays, but no seed should trigger it.
   Keep `src/views/pages/RecordsOntology.tsx` and its layout exactly as it is: the graph, the panels, the interactions.
   You may re-theme it (colours come from the theme tokens) and re-label entities and edges in `ONTO_NODES` / `ONTO_EDGES` in `data.js` to fit the client.
   Don't delete, simplify or replace it. `PulseLogic.js` puts it back if `REC_SECTIONS` drops it.
3. **Home centre column stays clean.** In `src/views/pages/Home.tsx` the centre holds only:
   the status pill, the greeting, one subline, the ask box and the chat thread.
   Do NOT add KPI tiles, stat grids, briefing cards, charts or lists there.
   - Numbers and KPIs go on the **Dashboards** (`src/views/pages/metrics/`, `KPI_DEFS` in `data.js`).
   - Briefings, inbox items and to-dos go in the **right widget rail** (`HomeWidgetRail.tsx`).

## UI system

Every page is built from the primitives in `src/components/ui.tsx` (PageHead, SectionHead, Card, Btn, IconBtn, Seg, Tabs, Chip, Avatar, AvatarStack, Check, Menu, Drawer, Empty, SearchField, Stat) and `src/styles/ui.css`. The rules (page anatomy, motion, what not to do) are in `docs/superpowers/specs/2026-12-01-premium-ui-design.md`; Metrics is the reference page.

- Re-skin through the theme tokens in `src/styles/pulse.css`. Don't hard-code colours in pages.
- Each page opens with `PageHead`: title, one meta line from real counts, at most one solid button.
- No mono uppercase eyebrows above titles and no gradient hero washes.
- Every list item that needs doing gets one primary button; the rest go in a `Menu`.

## Side rail

`src/views/SideNav.tsx`, styles in `src/styles/shell.css`. One highlight slides to the active row, measured from the DOM, so it follows nested tabs and the collapsed rail. The group you are in opens by itself; its chevron folds it. Counts: Briefing shows open Needs you items, Approvals the ones awaiting you, Work's tabs their own counts.

- **New** (top of the rail) opens the create menu: task, record, agent, event, send for signature, Ask Helios. Items and shortcuts live in `createMenu()` in `AppShell.tsx`. Next to it, search opens the command palette (⌘K).
- **Pins**: hover any row or tab for its pin; pinned pages show under Home and Briefing. Pins and folded groups are saved in the browser (`pulse.rail.pins`, `pulse.rail.folds`).
- The rail's groups come from `side.groups` in `PulseLogic.js`. Each heading folds its group down to the page you are on, so you never lose your place.
- **Add dashboard** ends the Dashboards group and **Add record** ends Records' tabs. Both are `add` on the group or item; don't turn them into pages.
- Agents nests Team and Org chart, like Records and Work.
- The list scrolls inside the rail (`.sn-list`): New and search above it and the signed-in card below it stay on screen, and the end with more to show fades. Don't let the whole rail scroll again.

The signed-in card sits at the bottom (`src/views/MeCard.tsx`, styles in `src/styles/me.css`). Keep the Settings button and its hover animation (`setBtn*` styles in `PulseLogic.js`).
Above it is the owner's status: Available, Focus (holds anything that isn't urgent until the next meeting, or for an hour) or Away (approvals go to `OWNER.delegate`). The top-bar island and Team today read the same status. Name, role, company and delegate come from `OWNER` in `data.js`. Don't put a usage meter back.

## Top bar

`src/views/topbar/TopBar.tsx`, styles in `src/styles/topbar.css`. Layout: back and forward, the breadcrumb, the island in the middle, then search, Team today, theme and collapse.

- **Back and forward** walk the pages visited this session (⌘[ and ⌘], or Alt with the arrows). Each stop is the rail's `activeKey`, so every rail row and nested tab needs its own key.
- **Every crumb switches**: the first jumps to any page, the page crumb swaps for a sibling in its rail group (so a dashboard swaps for another dashboard), and the last swaps the tab (Records, Work, Agents). The current one is ticked.
- Pages whose tabs are filters (Activity, Settings) get a segmented control on a second row: tabs come from `contextNav` in `PulseLogic.js`, any number, any label length. It is the shared `Seg` from `ui.tsx`, whose thumb measures the active tab. Settings opens on All. Don't go back to a fixed-width or index-based highlight.
- Narrow bars drop search words first, then earlier crumbs and history, then the island's words; on phones the crumbs step aside for the island.

- **Island** (`Island.tsx`) replaces the bell. At rest it is one pill: the thing that matters most now, its live countdown and how many things need you. Clicked, it grows into the Today card: that item as a hero with one action, the rest stacked with one action each, Later today from the calendar seed, and an Updates tab.
- Re-skin it through `NOTIFY` in `data.js`. `needs` are `ITEMS` keys in priority order, so acting there clears the same inbox item (and the Approvals entry when `approval` is set). `updates` are for information and never badge the island. `arrival` is one live update the island shows once a session.
- A meeting takes the island from 15 minutes before it starts until 10 minutes in.
- **Agents live in it.** Helios's ball holds the pill and wears the day (worried when something failed, looking at you while things wait, at work, pleased when clear). The dots beside it are the agents at work. Each item shows the face of the agent that raised it (`by` on a `NOTIFY` need, an `AGENT_DEFS` id).
- **Keep the open card simple**: the one item in hand with one action, at most three one-line rows (the rest and Later today sit behind "more"), one line saying how many agents are working, and the box that asks Helios. Don't add bars, tickers or chip rows to it.
- **An agent in the hero slot.** When you act on a need an agent raised (`by`), that agent takes the hero slot and the pill while it does the job: its face and the rolling steps (`stepsFor` in `Island.tsx`), then a done face with who else is at work. A failed need (`tone:"bad"`) shows as the agent with flat eyes, the reason in red and one round retry. These replace the hero; they are not extra sections.
- **Home's Agents widget** (`pages/HomeBots.tsx`, `styles/home-bots.css`) sits in the old Action inbox slot (widget id `inbox`): four faces in rings, the ones that need you first and always one at work. Press a face and it grows to fill the widget with its steps, the one thing it needs, or done; the header switches to a list of names. It plays one choreography when Home first opens (work, list, done, back to the grid: the timings are in the `useEffect` marked "The opening") and then holds still: nothing in it loops, and each press plays its own part again. Keep it that way; don't add idle motion. What an agent needs is the open `NOTIFY` need it raised, so acting there clears the top bar, the brief and Approvals too.
- The open card is a portal over the whole app (`.isl-port`), above every page and the Helios dock. Don't put it back inside the top bar's stacking order.
- **Team today** (`TeamNow.tsx`) is who is working today, ringed by when they were last active. Opened, each person shows where they are, their next commitment from the calendar seed, and a one-line WhatsApp message. Re-skin through `TEAM_TODAY` in `data.js`.

## Work tabs

Work's tabs are Tasks, Canvas, Signatures, Calendar (`WORK_SECTIONS` in `data.js`; Calendar keeps the id `schedules`). They nest under Work in the rail. Approvals is its own rail item in the Workspace group (it opens the Agents page on its approvals tab), not in Work.

- **Canvas** (pages, sheets, trackers, pipelines, files): `src/views/pages/work/canvas/`. Seed data: `src/logic/canvasData.js`.
- **Signatures** (prepare, send, sign, certificate): `src/views/pages/work/Signatures.tsx` and `work/signatures/`. Seed data: `src/logic/signData.js`.
- **Calendar** (week, day and month views, agent routines, Up next tasks, Plan my day): `src/views/pages/work/calendar/`. Seed data: `src/logic/calendarData.js`, with days relative to the current week so the demo always opens on a full week.

Re-skin all three through their data files, the same way as `data.js`. All three are frontend only: state lasts for the session (`usePersist`) and resets on reload.

## Brief

The owner's morning brief is **Briefing**, directly under Home in the rail. Keep it there.
Page: `src/views/pages/brief/`. Seed data: `src/logic/briefData.js`. Design: `docs/superpowers/specs/2026-11-28-morning-brief-design.md`.

- Re-skin it through `briefData.js` only. The sections are fixed, in this order: headline and voice note, Needs you, the five areas (`areas` ids `inbox`, `messages`, `money`, `customers`, `operations`), Agents overnight, All clear, and the rail (Coming up, Team, Read from). Reword or empty them; don't add new ones. The sticky section bar is built from them.
- The top is the thirty-second read: one headline sentence under the greeting, at most 3 Needs you. Don't open the headline with a greeting or a verdict like "Good week"; the status chip carries the mood. The areas below can run long and should: every item says who, what happened (`text`), why it matters or what Pulse did (`note`), its source and at most one action. Numbers go in an area's `numbers`, never as tiles.
- Every item names its source (a key of `BRIEF_SOURCES`). Use the owner's real name through `greetingName` in `PulseLogic.js`; the brief and Home both read it.
- Make one Needs you item join two or more tools on one record (`joined`). That is the line that sells.
- `sync` ties an item to the rest of Pulse: `inbox` is an `ITEMS` key, `approval` an Approvals id. Acting in the brief then updates the inbox, the Home pill and Agents › Approvals.
- Write `voice.script` for the ear: numbers the way people say them, one line per target id. Put the client's accent first in `voice.lang` (`en-IE` for Irish clients).
- Use `{today}`, `{in:N}` and `{owner}` instead of fixed days or names, so the demo always reads as this morning.
- Coming up reads the Work calendar seed (`calendarData.js`), so keep the two in step.

## How agents look

Every agent, on every page, is the same character: a ball with two eyes, drawn by `src/components/AgentFace.tsx`. The design and its states are in `docs/superpowers/specs/2026-12-01-agent-presence-design.md`. Don't draw an agent any other way (no icons, initials or logos standing in for one).

- **Two looks.** `flat` (the default) is the agent's own colour: use it wherever several agents show together (lists, chips, the org chart). `look="hero"` is the white ball whose lower half takes the state colour: use it for the one agent in focus (a conversation header, the details card, the inspector, Helios).
- **State shows three ways at once**: the eyes, the colour and the badge on the top-left shoulder. `working` and `thinking` get the typing badge on a hero, `attention` gets flat dash eyes, `complete` the tilted happy pair. Keep the six states (`working`, `thinking`, `waiting`, `complete`, `attention`, `idle`).
- **`shape` picks the eyes**, not an outline (`FACE_SHAPES` in `data.js`); `tint` picks the colour (`FACE_TINTS`). Re-skin agents there.
- A hero wears the same two tall pills whoever it is (`own` keeps the agent's own eyes, for the studio preview).
- The eyes follow the pointer, glance and blink from one shared loop (`agentGaze.ts`). A press makes the ball flinch, three make it dizzy and then annoyed for a moment. All of it stops under reduced motion.
- **The hello** is one choreographed move (2.3s; body and hands in `agent-face.css`, eyes in `agentGaze.ts`, kept in step by `HELLO_MS`): land, eyes wide, a nod with eyes shut, two hands out, one waves from the wrist while the body rocks against it, tuck, settle. Change both files together.
- The ball is drawn as a physical thing: a highlight top-left, shade bottom-right, a shadow on the floor under a hero. `react="upload"` squares it into a box with a slot (dropping a file on an agent's conversation uses it).
- Picking an agent on Agents › Team swaps the conversation in place. Nothing flies across the page (the owner asked for that flight to go; don't bring it back).
- The details column on Agents › Team folds the way the side rail does: "Hide details" slims it to a 56px strip (a button to open it, the agent's face, one icon per section) and the grid column animates between the two widths. Pressing a section's icon opens the column on that section. Each section under the agent card (`Fold` in `Agents.tsx`) also slides open and shut from its heading. Routine starts open; both are remembered (`agents.details`, `agents.folds`). Keep the strip; don't make the column vanish.
- **Answers with numbers** use `src/components/insight.tsx` (styles in `src/styles/insight.css`): `InsightTiles` (figures side by side: a share gets a ring, "7 of 11" gets dots, numbers count up) and `InsightList` (one row per thing, its figure on the right). Home's answers, the agent chat and the Helios dock all use them; don't hand-build answer tables.
- **The parts around an agent** are in `src/components/agent.tsx` (styles in `src/styles/agent.css`): `AgentSteps` (the rolling three-row step list), `AgentChip` (an agent as a pill), `AgentWash` (a card lit from below in the state colour), `AgentNote` (what went wrong and one round action), `AgentProgress`, and `ActorFace` (a face for an agent, initials for a person, in feeds and tables). Build agent screens from these.
- Agents › Team shows the live strip under the conversation header (`pages/agents/AgentLive.tsx`): what the agent is doing now (`ACT` in `orgData.js`) and who it hands work to (`handoffs`).

## Agents and Org chart

Agents nests two tabs in the rail: Team (`src/views/pages/Agents.tsx`, styles in `src/styles/agents.css`) and Org chart (`src/views/pages/agents/`, styles in `src/styles/orgchart.css`). Both share the Team / Org chart switch in their page heads.

- **Team**: the agent list, the conversation and the details cards. "Show in org chart" lands on the chart framed on that agent.
- **Org chart**: Helios on top and a panel per team (lead and members), faces first, sized so every agent is on screen at once. The camera (`useCamera.ts`) never zooms out past everything and never lets the chart leave the frame; `REACH` and `SLACK` set how far you can lean in and nudge it. Don't turn it back into a free canvas. Hover an agent to light its lines, click one for the inspector, and Run walks through a workflow step by step. What the teams read and write is in Records › Data, not here.
- Re-skin it through `src/logic/orgData.js`. `DEPTS`, `ORCH`, `AGENTS`, `EX`, `ACT`, `SCENARIOS` and `DATA` keep the original org chart design's schema.
- Give an agent an `AGENT_DEFS` id and it takes that agent's real face, and its Message button opens its chat in Team. Any other agent can have an `ask` instead, which its Message button puts to Helios.
- Team colours come from `FACE_TINTS`, so the chart adds no colours. Keep the seed in step with `AGENT_DEFS` when you rename agents.

## Metrics

The Dashboards group: `src/views/pages/metrics/` (`Metrics.tsx`, `Overview.tsx`, `charts.tsx`, `Skyline.tsx`, `Drawer.tsx`, `model.ts`), styles in `src/styles/metrics.css` and `src/styles/dashboards.css`.

- **Overview** comes first and is never removed: one sentence on where to look, then a tile per dashboard with its main number, its twelve-month line and what else moved. A dashboard with two or more `metrics` whose direction is `"down"` reads "Needs a look" and comes first and larger; one is "One to watch". It all comes from `ASPECT_DEFS`, so re-skin there. Keep it concise; detail belongs on the dashboard itself.
- Every `ASPECT_DEFS` area is its own dashboard with its own rail row, coloured by the area's `color`.
- **Add dashboard** (rail, page and New menu) names a new one in plain words; `synthesizeCustomArea` in `data.js` builds it and it joins the rail and the Overview for the session. Its one-tap suggestions are `DASHBOARD_IDEAS` in `data.js`; re-skin them per client.
- **Add record** (under Records in the rail, and New record in the New menu) opens the template dialog; a named record joins Records' tabs for the session (`src/views/pages/RecordsCustom.tsx`). Ontology stays first.

- Re-skin it through `data.js`: `KPI_DEFS` (the core KPI row), `ASPECT_DEFS` (one area at a time) and `ASPECT_ACTIVITY` (what each area's activity grid counts).
- Each area draws its monthly trend against last year, its split as rings (or its `funnel` as flow bands), its weekday bars with a target (or `stacked` / `rows` when the area has them), a 26-week activity grid that opens the skyline drawer, and its `table`.
- The activity grid, last-year line, sparklines and team rows are generated from a seed per area in `model.ts`, so the same area always draws the same picture. Keep `chart` values in thousands for EUR areas.
- Areas, custom filters and KPI editing still write through `PulseLogic.js`.

## Maps

Every map is a real one: `src/components/LiveMap.tsx` draws OpenFreeMap vector tiles with MapLibre (free, no API key) and recolours them from the theme tokens. MapLibre only loads with the first map on screen.
Re-skin the places through `GEO` in `data.js`: `places` gives each location's `[lat, lng]` (the names in `LOCATIONS` and the Operations legend), and `sites` gives this week's jobs per location. Metrics › Operations ("Yards and vans") and the "Map & locations" template thumbnail read it. Don't go back to drawn or schematic maps.

## Scaling

The app is drawn once, for a screen 1440 wide, and the whole thing scales to fit the window (`src/runtime/uiScale.ts`, `src/styles/scale.css`). A bigger screen shows the same layout larger and a smaller one shows it smaller; the window's shape decides how much room the layout gets, so a wide short window gets a wider layout and a narrow one reflows. Phones are not scaled. The numbers (`BASE_W`, `MIN_H`, `MIN`, `MAX`) are at the top of `uiScale.ts`.

- `<body>` is laid out at the layout's own size and drawn through one transform. `uiScale.ts` also makes the browser report element rects, pointer positions, the window's size and the pixel density in layout pixels, so code that measures and places things needs no changes. Don't correct for the scale in a component.
- **No `vw`, `vh` or `dvh` in styles.** Use `calc(N * var(--avw))` and `calc(N * var(--avh))`: one hundredth of the layout's width and height.
- **No `@media` width breakpoints.** Use a page's own container, or `@container app (max-width: …)` for the whole layout (`<body>` is the container `app`).
- Canvases read `window.devicePixelRatio`, which already includes the scale, so they stay sharp. Don't cap it below `1.5 * uiScale()`.
- `?scale=off` turns scaling off for the tab, `?scale=on` forces it, `?scale=auto` goes back to the default. It is off by default in automated browsers (a test driver, the Claude desktop app's built-in browser), because browser tools read positions from the page and click in screen pixels. Testing in a real browser with those tools, load `?scale=off` first, or keep the window about 1440 wide where nothing is scaled. To look at scaling itself, load `?scale=on`.

## Backgrounds

Change them in `src/App.tsx`, one colour each:

- `dashboardBackdrop`: the abstract background behind the top of Metrics (hidden on light themes).
- `recordsBackdrop`: the faint wash behind the New record dialog. `""` uses the theme's gradient. (Records pages no longer have a hero wash.)

Theme colours (accent, surfaces, text) live in `src/styles/pulse.css` per `[data-theme]`. The default theme is `harbour`.
Every theme must set `--panel` (the page inside the frame); a theme without one shows the wrong inside colour. New themes go in `THEMES` in `data.js` too, so Settings › Appearance lists them.

## Settings

`src/views/pages/Settings.tsx`, styles in `src/styles/admin.css`. Areas and their rows are `ADMIN_CARDS` in `data.js`.
`ADMIN_CHOICES` (same file) says how a row is changed, keyed by the row's label: a list is a menu to pick from, `"text"` is typed in, and a row with no entry is shown as a fact. Keep it in step when you re-skin the rows.
Changes show a toast with Undo and are listed on the Audit log area. Like the rest of the template they last for the session.

## Re-importing from Claude Design

`npm run import-design` overwrites `src/views/`, `src/styles/pulse.css`, `src/styles/interactions.css` and `src/logic/`.
That wipes the guards above. Don't run it on a customised copy.

## Before saying done

- `npm run typecheck` passes.
- Check Home, Briefing, Metrics and every Records and Work tab in the browser: rail highlight on the right row, rail order intact, Ontology first under Records, nothing extra in the Home centre.
