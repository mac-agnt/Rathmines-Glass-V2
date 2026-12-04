# Rathmines Glass Pulse

An operations workspace for Rathmines Glass, Mirrors Dublin and Slim Glaze Heritage, built on the Pulse template.

This is a demo. Records are held in the browser and start from a fixed story on Thursday 12 November at 09:00. Integrations are simulated or proposed: nothing is sent, charged or dispatched. Settings › Demo data resets the records.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
```

## What's in it

| Area | Where |
| --- | --- |
| Operational pages (Control Centre to Performance), record workspaces, demo store | `src/ops/` |
| Pulse pages: Home (Helios chat), Briefing, Agents, Records, Work, Activity, Settings | `src/views/pages/` |
| Overlays: command palette, agent studio, Helios mini chat, new record, background gallery | `src/views/overlays/` |
| App frame: side rail and top bar | `src/views/` |
| State and behaviour | `src/logic/PulseLogic.js` |
| Agents, settings, notifications and record seeds | `src/logic/data.js`, `src/logic/orgData.js` |
| Operational records | `src/ops/fixtures.ts` |
| Agent avatar | `src/components/AgentFace.tsx` |
| Theme tokens and animations | `src/styles/pulse.css` |

## How it fits together

- **`PulseLogic`** holds all state. Its `renderVals()` returns one flat object `v`.
- **Views** are plain React components that render from `v`.
- **`LogicHost`** (`src/runtime/logic.tsx`) mounts the logic and re-renders on `setState`.
- **Customising for a client:** read `CLAUDE.md` first. It lists the layout rules every copy keeps.

## Do not re-import the design

`npm run import-design` overwrites `src/views/`, `src/styles/pulse.css`, `src/styles/interactions.css` and `src/logic/`, which would remove this re-skin and the layout guards. Do not run it on this copy.
