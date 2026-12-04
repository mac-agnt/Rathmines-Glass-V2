# Agent presence: how every agent in Pulse looks and behaves

Date: 2026-12-01. Status: in build. Owner: the "Localhost opening issue" session.

## What the owner asked for

Everything to do with agents, across the whole app, should look, move and respond like five reference
videos (a bot mascot that lives in a Mac notch, an iPhone widget and a Lock Screen card). We take the
design language, the states and the interactions. We draw our own character with Pulse's tokens and
agent colours; no reference assets, names or branding are used.

## What the references do

One character carries everything: **a sphere with two pill eyes**. Nothing else on it. It reads at 20px
and at 200px. Around it sit a small set of repeating parts.

1. **The orb.** A white to pale grey sphere, lit from the top. Two black vertical pills for eyes. In
   multi-agent views each agent is a flat circle in its own colour with dark eyes, sitting in a dark
   round well with a thin ring in the same colour.
2. **State is colour plus eyes plus a badge.** Never a text label alone.

   | State | Orb | Eyes | Badge (top-left) | Card wash |
   |---|---|---|---|---|
   | Idle | white | pills, slow glances, blinks | none | none |
   | Working | lower half tints blue, soft blue halo | scan left and right, blink | blue disc, three moving dots | blue glow rising from the bottom edge |
   | Thinking | as working | look up | blue disc, dots | blue |
   | Needs you / waiting | white | look straight at you, slow blink | amber or violet dot | faint |
   | Error | pale pink | flat dashes | red dot | red and orange from the bottom |
   | Done | white | tilted, looking up and right; a squint-smile blink | green dot | green |
   | Recovering / asleep | white, dimmer | lowered or shut | none | pink to violet, with a spinner |
   | Annoyed (poked) | brighter, violet halo | half-moon glare | none | violet |
   | Uploading | morphs into a rounded box with a slot | pills on the box | none | green, with a progress bar whose head glows |

3. **The eyes are alive.** They follow the pointer when it is near, glance around on their own, blink,
   and roll across the sphere as if the ball turned. They also turn into other glyphs: three dots
   (typing), bars (listening), dashes (error).
4. **It reacts to touch.** Poke it and it flinches; keep poking and it gets dizzy, then annoyed. On
   first appearance it greets you: a ring of particles opens, two small hands pop out and wave.
5. **The work card.** Dark panel, large radius. Left: the orb. Middle: a three-row step ticker: the
   step before (small, dim), the current step (large, white, a shimmer sweeping through the letters, an
   icon), the step after (dim). Rows roll upward as work advances. Right: a two-by-two grid of
   **sub-agent chips**: a pill with a tinted outline, a mini face in that colour and a short label
   ("Asking research…", "Pinging travel").
6. **Compact and expanded are the same object.** A tiny orb plus a cluster of four coloured dots (the
   other agents) grows into the full card and shrinks back. Nothing cross-fades; it morphs.
7. **Many, one, list.** A grid of agents in wells; tap one and it grows into the hero orb with its
   name above and its steps below; or the grid becomes a list of chips. The orbs travel between layouts.
8. **Error is calm and useful.** Title in white, reason in red, one round retry button.
9. **Prompting.** The card becomes a composer: plus, text, microphone, a white send pill.

## The Pulse orb (`src/components/AgentFace.tsx`)

One component draws every agent. Props stay `shape`, `state`, `tint`, `size`, `hostStyle`; new and
optional: `look`, `greet`, `still`.

- **Body.** Always a circle. `shape` no longer changes the outline; it picks the agent's eye style
  (its personality), so saved agents keep their identity.
- **Two looks.**
  - `flat` (default): the agent's own bright colour, eyes in its deep tone, a faint top sheen. Use it
    wherever several agents show together: lists, rows, chips, the org chart, stacks.
  - `hero`: the white sphere, lit from the top; the lower half takes the state colour and a soft halo
    sits behind it. Use it where one agent is in focus: a conversation header, the details card, the
    inspector, the studio, Helios.
- **Eyes.** `agentGaze.ts` keeps one shared animation loop: pointer follow, glances per state, blinks.
  State overrides the eye shape: `attention` is flat dashes, `complete` is the tilted happy pair.
- **Badge.** Top-left, cut out of the body so it sits on any background. `working` and `thinking`: a
  disc with three moving dots (a plain dot below 28px). `waiting`, `complete`, `attention`: a dot in the
  state colour. `idle`: none. The disc keeps `data-agent-light`, so pages can recolour it.
- **Reactions.** A press makes it flinch; three presses in two seconds make it dizzy. Clicks still
  reach the button underneath. A hero orb greets once when it appears: ring, hands, a small hop.
- **State change.** Colours ease over 0.4s and the body gives one small pop.
- **Reduced motion.** No loops, no greeting, no reactions. Eyes rest; state still shows through
  colour, eye shape and badge.

State colours stay the ones in `AgentFace.tsx` (`STATES`), so labels elsewhere keep matching.

## The parts around it (`src/components/agent.tsx`, `src/styles/agent.css`)

| Part | What it is | Where |
|---|---|---|
| `AgentSteps` | The three-row step ticker with the shimmer on the current row | Any place an agent is mid-task |
| `AgentChip` | Outlined pill, mini flat face, label | Hand-offs, sub-agents, "works with" |
| `AgentWash` | A wrapper that lights a card from its bottom edge in the state colour | Work cards, the conversation header, the inspector hero |
| `AgentNote` | Error or recovering strip: title, reason, one round action | Failed runs, expired tokens |
| `AgentProgress` | Thin bar with a glowing head | Uploads, long runs |

Rules for all of them: theme tokens only, both `harbour` and `light` must read, transform and opacity
only, loops stop under reduced motion, and every motion says something (state, progress or feedback).

## Where it lands

| Surface | File | Change |
|---|---|---|
| Every face | `AgentFace.tsx` | The orb. All pages update at once. |
| Agents › Team | `pages/Agents.tsx`, `agents.css` | Hero orb in the conversation header and details card; a live work card (orb, steps, hand-off chips) while the agent works; error strip with retry on failed runs; the head strip keeps flat faces in wells |
| Org chart | `pages/agents/*` | Flat faces in wells (already there); Helios and the inspector use the hero orb |
| Helios dock and Home | `overlays/HeliosMini.tsx`, `pages/Home*.tsx` | Helios is a hero orb that listens while you type and works while it answers; Home centre stays clean (locked rule 3) |
| Agent Studio | `overlays/AgentStudio*.tsx` | Hero orb preview; the picker shows eye styles |
| Approvals, Brief, Activity | their pages | Flat faces; chips for hand-offs; no new sections |
| Top bar island | `topbar/Island.tsx` | Later: the working agent's orb in the pill |

## Stages

1. The orb: looks, expressions, badge, halo, reactions, greeting. (This changes every screen.)
2. The parts, and the Agents › Team work card.
3. Helios dock, Home, Studio, org chart hero spots.
4. Flourishes: grid to focus morph, file-drop upload, the island.

## Checks

- `npm run typecheck` passes.
- Agents › Team, Org chart, Briefing, Activity, Approvals and the studio in `harbour` and `light`.
- 1440px and phone width; no horizontal scroll.
- Reduced motion: nothing loops; states still read.
