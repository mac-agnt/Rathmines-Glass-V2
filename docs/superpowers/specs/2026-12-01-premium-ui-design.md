# Pulse premium UI: design spec

Date: 2026-12-01. Owner: Mac. Status: approved direction, in build.

## Goal

Every page of the Pulse demo keeps its function and gets rebuilt to look and behave like the references below: expensive, calm, simple to use. A client should feel they are looking at a finished product, not a template.

## References (described, so you don't need to see them)

**divan_raj reels (the look).** Dashboards for "maydin.co" and "slashpro":
- Sidebar: workspace switcher on top, small uppercase section labels, quiet icon rows, count badges, the active row is a filled pill. Settings and a usage meter at the bottom. (Pulse already has this.)
- Page top: a breadcrumb pill ("Workspace / Analytics"), then a big title (about 32px, semibold, tight tracking), one meta line under it ("48,920 assets · 312 GB · 96% linked to products"), buttons on the right (secondary pills, one dark solid pill like "Export" or "+ New product").
- Under the title: segmented control or underline tabs, a search field, filter pills ("Type: All ▾", "Status: All ▾").
- Cards: one surface colour, 1px soft border, generous padding, small 13–14px semibold titles, numbers big and tabular, small delta chips ("↗ 12.4%").
- Tables: checkbox column, avatar or file thumbnail with two lines (name, small meta), chips for type and status, status dots, thin usage bars, right-aligned numbers. Row hover is a faint tint. Selecting rows turns the toolbar into a dark "18 selected | Actions ▾" pill; the actions menu lists actions with keyboard hints (Download ⌘D, Add tags T, Link to product L, Move to folder ›, Approve A, Delete ⌫). Moving items animates them out and leaves a friendly empty state ("Nothing here anymore · 18 assets moved to Holiday Drop · Open folder").
- Users page: an overview row with one large tinted feature card (a playful cluster of avatar bubbles plus a big number "2,184 · +8.2% vs Oct"), a bubble chart card ("Users by plan": circles sized by count), a "New this month 186" card with an avatar stack, "Pending invites 23 of 186" with a "5 expire soon" chip. Then "All users" with a Table / Cards toggle.
- Projects board: Board / List / Timeline segmented control, kanban columns with counts, cards with a client tag, title, one-line description, progress ring with "18/24 tasks", avatars, comment and attachment counts, a due-date chip. Cards drag between columns with a slight tilt.
- Overview: "Good morning, Jessica" + "Today's briefing" card: one hero item with a segmented progress bar and three numbered to-dos with a primary button each; KPI cards with sparklines; a pipeline card where hovering a stage magnifies its detail.
- Copilot panel docked right: chat, answers that contain structured rows (product, issue in red), one primary action ("Fix all 18 with AI") and one secondary, suggestion chips above the input.
- Drill-down: clicking a card opens a right-side sheet with its own tools (that is how Metrics' skyline works today).

**Demos that sold (the substance).** Ray of Sunshine, Lydon, Precision Health. What they share: every list item has exactly one button that does the job ("Approve Aisling", "Send reminder", "Match", "Assign nurse"); names, amounts and times are specific; there is always a short narrative line saying what Pulse noticed; nothing is decoration.

## Design read

Premium operations OS for an owner-run Irish trade business. Dark Harbour theme by default (keep it: deep blue-black, mint-green accent); the light theme must look just as finished. Restrained: one accent, tabular numerals, soft borders, no glow, no gradient washes, no mono uppercase eyebrows above titles.

## Non-negotiables

1. **Keep function.** Every button, handler and `v.*` value a page used must still be reachable. You may move things, regroup them, put secondary actions in a menu or a drawer. You may not drop features.
2. **File ownership.** Only edit the files your brief lists. Never edit `src/logic/PulseLogic.js`, `src/logic/data.js`, `src/views/AppShell.tsx`, `src/components/ui.tsx`, `src/styles/ui.css`, `src/styles/pulse.css` or `src/styles/shell.css`. Need derived data? Compute it in your component. Need state the logic doesn't hold? Keep it in the component (`useState`, or `usePersist` from `src/components/usePersist.ts` if it must survive leaving the page). Need a primitive that doesn't exist? Build it in your own file and say so in your report.
3. **Tokens only.** Colours from the theme variables (`--bg --panel --surface --surface-2 --border --border-strong --ink --body --dim --faint --mid --track --accent --accent-soft --accent-faint --accent-line --accent-fill --on-accent --ok --ok-soft --warn --warn-soft --bad --bad-soft --overlay --scrim --pill-bg --pill-ink --card-r --r-sm --r-md --mono --ui`). Data colours that already come through `v` (avatar tints, agent tints) are fine. No new hex colours otherwise.
4. **Locked layout (CLAUDE.md).** `RecordsOntology.tsx` keeps its layout exactly (re-theme only). Home's centre column holds only the status pill, greeting, one subline, the ask box and the chat thread. Briefing's sections and their order are fixed (see CLAUDE.md › Brief).
5. **Copy.** Keep the existing data strings. New copy: plain, specific, no exclamation marks, no em dashes, no "Welcome to", no hype words. Sentence case.
6. **Accessibility.** Real buttons for actions, `aria-label` on icon buttons, visible focus (the primitives already have it), keyboard-reachable menus. Motion is already cut by the global `prefers-reduced-motion` rule in `pulse.css`.

## Primitives (`src/components/ui.tsx`, styles in `src/styles/ui.css`)

| Component | Use |
|---|---|
| `PageHead({title, sub, actions, children})` | Every page opens with it. `children` = the controls row (Seg, Tabs, SearchField, filter Menus). |
| `SectionHead({title, meta, actions})` | Section headings inside a page. |
| `Card({title, meta, actions, pad, className, style})` | Every panel. `pad={false}` for tables that run edge to edge. Add class `is-hover` for lift on hover. Stagger entrance with `style={{"--i": n}}`. |
| `Btn({variant, size, icon, on})` | `primary` (accent), `secondary` (default), `solid` (ink pill, one per page head), `ghost`, `dashed`, `danger`. `size="sm"` in rows. |
| `IconBtn({label})` | Square-ish round icon button. |
| `Seg({items, value, onPick, size, label})` | Segmented control with a sliding thumb. Items can carry `color` and `count`. |
| `Tabs({items, value, onPick, label})` | Underline tabs. |
| `Chip({tone, dot})` | `neutral ok warn bad accent info`. Status chips use `dot`. |
| `Avatar({name, color, size, src})`, `AvatarStack({names})` | Initials avatars with a stable tint per name. |
| `Check({checked, mixed, onChange, label})` | Row selection. |
| `Menu({trigger, items, align, label})` | Dropdowns and action menus. Items: `{label, icon, kbd, danger, onSelect}` or `"divider"`. Keys in `kbd` fire while the menu is open. |
| `Drawer({open, onClose, title, sub, actions, width})` | Right-side sheet for detail. Already portalled and animated; Esc and scrim close it. |
| `Empty({icon, title, sub, action})` | Empty states. |
| `SearchField({value, onChange, placeholder})` | Search inputs. |
| `Stat({label, value, note, tone})` | Big number with label. |
| `Kbd` | Keyboard hint. |

CSS helpers in `ui.css`: `.ui-page` (page wrapper: max width 1280, padding, container queries; add `is-wide` for 1480), `.ui-grid.is-2/3/4` (responsive grids), `.ui-table` + `.ui-tr` + `.ui-td` (grid rows; set `--cols` on `.ui-table`, e.g. `style={{"--cols":"28px minmax(0,2fr) 1fr 120px 96px"}}`; `.ui-tr.is-head`, `.is-click`, `.is-selected`; cells `.is-num`, `.is-end`), `.ui-who` (avatar + two-line cell: `<span class="ui-who"><Avatar/><span><b/><small/></span></span>`), `.ui-bar` (thin usage bar: `<span class="ui-bar"><i><b style={{width}}/></i>142</span>`), `.ui-bulk` (dark selection pill), `.ui-spacer`.

Metrics (`src/views/pages/metrics/`) is the finished reference implementation of this language: open it for patterns (KPI cards with sparklines, hover tooltips, drawer, chart motion).

## Page anatomy

```
<div className="ui-page">
  <PageHead title sub actions>  controls row  </PageHead>
  optional KPI/overview row (ui-grid is-4 of Card + Stat, or richer feature cards)
  SectionHead + content cards / tables
  Drawer for detail
</div>
```

- Title 32px. One meta line, built from real counts.
- One `solid` button per page head at most (the main create action). Others `secondary`.
- Tables in a `Card pad={false}`, head row inside, toolbar row above the table inside the card.
- Lists of things that need doing: one primary button per row, a quiet secondary, the rest in a `Menu`.
- Numbers: `font-variant-numeric: tabular-nums`; money and counts big, labels small.
- Spacing: 12px gaps between cards, 30px above sections, 18–20px card padding.

## Motion

- Entrance: cards `springIn` staggered by `--i` (60ms). Rows `rowIn` staggered (30ms). Already built into `.ui-card` / `.ui-tr`.
- Hover: 1–2px lift on cards meant to be clicked; colour/tint changes 160–200ms; icons may spring slightly.
- State changes animate: sliding thumbs (Seg), row out on approve/move (opacity + translate, then remove), counters tick, drawers slide.
- Drag: lift with a 2–3° tilt and a shadow; drop target column tints.
- Keep durations under 300ms for frequent actions; entrances up to 500ms. Transform and opacity only, except where a height change is unavoidable.

## Verify before you report

1. `npx tsc --noEmit -p tsconfig.json` passes (don't use `npm run typecheck`; parallel builds share a cache file).
2. The dev server runs at http://localhost:5176. In the built-in browser, open your own tab (`tabs_create`, then `navigate`), don't front it (`tabs_select`) and don't touch other tabs. Navigate with JS clicks on the rail (`.sn-row`, `.sn-kid` buttons, matched by text). Check your page renders, every control you touched still works, and `read_console_messages` shows no errors. Screenshots of a background tab may lag; prefer DOM checks. Close your tab when done.
3. Report: files changed, what each page now looks like, anything you couldn't keep, and any primitive you had to build locally.
