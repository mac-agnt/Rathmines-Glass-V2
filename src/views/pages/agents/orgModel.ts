import { AGENT_DEFS, FACE_TINTS, SRC_ABBR, SRC_TINT } from "../../../logic/data";
import * as RAW from "../../../logic/orgData";

/* Typed view of the org chart seed (logic/orgData.js) plus the lookups and wire
   geometry the chart needs. Nothing here holds state. */

export type Status = "live" | "idle" | "approval" | "planned";
export type Kind = "orch" | "head" | "sub";
export type OrgAgent = {
  id: string;
  dept: string | null;
  kind: Kind;
  name: string;
  role: string;
  status: Status;
  summary: string;
  triggers: string[];
  tools: string[];
  outputs: string;
  handoffs: string[];
  gate: string;
  shape: string;
  tint: string;
  ask?: string;
};
export type Dept = { id: string; short: string; name: string; color: string; tint: string; lead?: string };
export type Scenario = { id: string; name: string; steps: [string, string][]; done?: string };
export type Module = { name: string; tables: [string, string[]][] };

export const DEPTS = RAW.DEPTS as unknown as Dept[];
export const ORCH = RAW.ORCH as unknown as OrgAgent;
export const AGENTS = RAW.AGENTS as unknown as OrgAgent[];
export const ALL: OrgAgent[] = [ORCH, ...AGENTS];
export const EX = RAW.EX as unknown as Record<string, string[]>;
export const ACT = RAW.ACT as unknown as Record<string, string[]>;
export const SCENARIOS = RAW.SCENARIOS as unknown as Scenario[];
export const DATA = RAW.DATA as unknown as Record<string, Module>;
export const DB = RAW.DB as unknown as { name: string; blurb: string; syncs: string[] };
export type Connector = {
  id: string; name: string; status: "simulated" | "proposed" | "replaced"; last: string; brings: string; note?: string;
  holds: [string, string][]; feeds: string[]; by: string; how: string;
};
export const CONNECTORS = RAW.CONNECTORS as unknown as Connector[];
export const TABLE_ROWS = RAW.TABLE_ROWS as unknown as Record<string, [string, string]>;
export const DUTIES = RAW.DUTIES as unknown as [string, string][];
export const STATUS = RAW.STATUS as unknown as Record<Status, string>;

export const BY_ID: Record<string, OrgAgent> = Object.fromEntries(ALL.map((a) => [a.id, a]));
export const DEPT_BY_ID: Record<string, Dept> = Object.fromEntries(DEPTS.map((d) => [d.id, d]));

export const leadOf = (d: Dept): OrgAgent => BY_ID[d.lead || d.id];
export const subsOf = (dept: string) => AGENTS.filter((a) => a.dept === dept && a.kind === "sub");
export const parentOf = (id: string): string | null => {
  const a = BY_ID[id];
  if (!a || a.kind === "orch" || !a.dept) return null;
  return a.kind === "head" ? ORCH.id : leadOf(DEPT_BY_ID[a.dept]).id;
};
export const childrenOf = (id: string): string[] => {
  const a = BY_ID[id];
  if (!a) return [];
  if (a.kind === "orch") return DEPTS.map((d) => leadOf(d).id);
  if (a.kind === "head" && a.dept) return subsOf(a.dept).map((s) => s.id);
  return [];
};
export const incomingOf = (id: string) => AGENTS.filter((a) => a.handoffs.includes(id)).map((a) => a.id);
export const tablesOf = (id: string) =>
  DEPTS.flatMap((d) => (DATA[d.id]?.tables || []).filter((t) => t[1].includes(id)).map((t) => ({ dept: d, name: t[0] })));

/* Colours: a team is its agents' tint, an agent is its own shell. Both come from FACE_TINTS. */
const SHELL = new Map<string, string>(FACE_TINTS.map((t: string[]) => [t[0].toLowerCase(), t[2]]));
export const shellOf = (tint: string) => SHELL.get(tint.toLowerCase()) || "var(--accent)";
export const colorOf = (a: OrgAgent) => (a.dept ? DEPT_BY_ID[a.dept].color : shellOf(a.tint));
export const teamOf = (a: OrgAgent) => (a.dept ? DEPT_BY_ID[a.dept].name : "Orchestration layer");
export const tierOf = (a: OrgAgent) => (a.kind === "orch" ? "Orchestrator" : a.kind === "head" ? "Team lead" : "Member");

/* A node maps to a real Pulse agent when it carries an AGENT_DEFS id. */
export const realOf = (id: string) => (AGENT_DEFS as any[]).find((a) => a.id === id) as { id: string; name: string; shape: string; tint: string } | undefined;

/* Status: one token each, and the state the face moves with. */
export const STATUS_VAR: Record<Status, string> = { live: "var(--ok)", idle: "var(--dim)", approval: "var(--warn)", planned: "var(--faint)" };
export const faceState = (s: Status, busy?: boolean) => (busy || s === "live" ? "working" : s === "approval" ? "waiting" : "idle");
export const activityOf = (a: OrgAgent, i = 0) => {
  const lines = ACT[a.id];
  if (lines && lines.length) return lines[i % lines.length];
  return a.status === "planned" ? "Not built yet" : a.status === "approval" ? "Waiting for your yes" : a.role;
};
export const cycles = (a: OrgAgent) => a.status === "live" && (ACT[a.id]?.length || 0) > 1;

/* Tools are text chips; the ones Pulse already syncs carry their source badge. */
const ABBR = SRC_ABBR as Record<string, string>;
const STINT = SRC_TINT as Record<string, string>;
export const sourceOf = (tool: string) => (ABBR[tool] ? { abbr: ABBR[tool], tint: STINT[tool] } : null);

export const COUNTS = ALL.reduce((m, a) => ({ ...m, [a.status]: (m[a.status] || 0) + 1 }), {} as Record<Status, number>);

/* ── geometry: boxes in world units, measured from the DOM ─────────────── */

export type Box = { x: number; y: number; w: number; h: number };
export type Geo = {
  w: number;
  h: number;
  nodes: Record<string, Box>;
  wells: Record<string, Box>;
  teams: Record<string, Box>;
  rows: Record<string, Box>;
  dmods: Record<string, Box>;
  db: Box | null;
  orgBottom: number;
};

/** Offsets add up to the world's own coordinates and ignore every transform. */
export function boxIn(el: HTMLElement, root: HTMLElement): Box {
  let x = 0;
  let y = 0;
  let n: HTMLElement | null = el;
  while (n && n !== root) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

export function measure(world: HTMLElement): Geo {
  const pick = (attr: string) => {
    const out: Record<string, Box> = {};
    world.querySelectorAll<HTMLElement>(`[${attr}]`).forEach((el) => {
      out[el.getAttribute(attr) || ""] = boxIn(el, world);
    });
    return out;
  };
  const teams = pick("data-team");
  const dbEl = world.querySelector<HTMLElement>("[data-db]");
  return {
    w: world.offsetWidth,
    h: world.offsetHeight,
    nodes: pick("data-node"),
    wells: pick("data-well"),
    teams,
    rows: pick("data-rows"),
    dmods: pick("data-dmod"),
    db: dbEl ? boxIn(dbEl, world) : null,
    orgBottom: Math.max(0, ...Object.values(teams).map((b) => b.y + b.h)),
  };
}

const cx = (b: Box) => b.x + b.w / 2;
const cy = (b: Box) => b.y + b.h / 2;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** A trunk down from one box, along a bus, and down into another. */
function bus(from: Box, to: Box, busY: number, r = 18) {
  const x0 = cx(from);
  const x1 = cx(to);
  const y0 = from.y + from.h;
  if (Math.abs(x1 - x0) < 1) return `M${r1(x0)},${r1(y0)} V${r1(to.y)}`;
  const dir = Math.sign(x1 - x0);
  const k = Math.min(r, Math.abs(x1 - x0) / 2);
  return `M${r1(x0)},${r1(y0)} V${r1(busY - k)} Q${r1(x0)},${r1(busY)} ${r1(x0 + dir * k)},${r1(busY)} H${r1(x1 - dir * k)} Q${r1(x1)},${r1(busY)} ${r1(x1)},${r1(busY + k)} V${r1(to.y)}`;
}

export type Wire = { id: string; d: string; color: string; kind: "org" | "tree" | "data" };

/** Every fixed wire: orchestrator to teams, leads to members, teams to data, data to the database. */
export function wiresFor(g: Geo): Wire[] {
  const out: Wire[] = [];
  const orch = g.nodes[ORCH.id];
  const teamBoxes = DEPTS.map((d) => g.teams[d.id]).filter(Boolean);
  if (orch && teamBoxes.length) {
    const busY = orch.y + orch.h + (Math.min(...teamBoxes.map((t) => t.y)) - orch.y - orch.h) / 2;
    DEPTS.forEach((d) => {
      const t = g.teams[d.id];
      if (t) out.push({ id: "e:" + d.id, d: bus(orch, t, busY), color: d.color, kind: "org" });
    });
  }
  DEPTS.forEach((d) => {
    const lead = leadOf(d);
    const lw = g.wells[lead.id];
    const lc = g.nodes[lead.id];
    const rows = g.rows[d.id];
    if (!lw || !lc || !rows) return;
    const gx = rows.x - 14;
    const y1 = lc.y + lc.h + 10;
    const wx = cx(lw);
    subsOf(d.id).forEach((s) => {
      const r = g.nodes[s.id];
      if (!r) return;
      const ry = cy(r);
      out.push({
        id: "m:" + s.id,
        color: d.color,
        kind: "tree",
        d: `M${r1(wx)},${r1(lw.y + lw.h)} V${r1(y1 - 9)} Q${r1(wx)},${r1(y1)} ${r1(wx - 9)},${r1(y1)} H${r1(gx + 9)} Q${r1(gx)},${r1(y1)} ${r1(gx)},${r1(y1 + 9)} V${r1(ry - 9)} Q${r1(gx)},${r1(ry)} ${r1(gx + 9)},${r1(ry)} H${r1(rows.x - 1)}`,
      });
    });
  });
  const mods = DEPTS.map((d) => g.dmods[d.id]).filter(Boolean);
  if (g.db && mods.length) {
    const busY = Math.max(...mods.map((m) => m.y + m.h)) + (g.db.y - Math.max(...mods.map((m) => m.y + m.h))) / 2;
    DEPTS.forEach((d) => {
      const t = g.teams[d.id];
      const m = g.dmods[d.id];
      if (t && m) out.push({ id: "d:" + d.id, d: `M${r1(cx(t))},${r1(t.y + t.h)} V${r1(m.y)}`, color: d.color, kind: "data" });
      if (m && g.db) out.push({ id: "db:" + d.id, d: bus(m, g.db, busY), color: d.color, kind: "data" });
    });
  }
  return out;
}

/** The tree wire that joins two adjacent agents, and which way to travel along it. */
export function treeLink(from: string, to: string): { id: string; reverse: boolean } | null {
  const down = (p: string, c: string) => parentOf(c) === p;
  const idOf = (child: string) => {
    const a = BY_ID[child];
    return a.kind === "head" ? "e:" + a.dept : "m:" + child;
  };
  if (down(from, to)) return { id: idOf(to), reverse: false };
  if (down(to, from)) return { id: idOf(from), reverse: true };
  return null;
}

/** A handoff arc between two agents that are not parent and child. */
export function arcPath(g: Geo, from: string, to: string): string | null {
  const a = g.nodes[from];
  const b = g.nodes[to];
  if (!a || !b) return null;
  const ab = a.y + a.h;
  const bb = b.y + b.h;
  if (b.y >= ab + 24) {
    const my = (ab + b.y) / 2;
    return `M${r1(cx(a))},${r1(ab)} C${r1(cx(a))},${r1(my)} ${r1(cx(b))},${r1(my)} ${r1(cx(b))},${r1(b.y)}`;
  }
  if (a.y >= bb + 24) {
    const my = (a.y + bb) / 2;
    return `M${r1(cx(a))},${r1(a.y)} C${r1(cx(a))},${r1(my)} ${r1(cx(b))},${r1(my)} ${r1(cx(b))},${r1(bb)}`;
  }
  if (Math.abs(cx(a) - cx(b)) < 60) {
    const ax = a.x + a.w;
    const bx = b.x + b.w;
    const k = 46 + Math.abs(cy(a) - cy(b)) * 0.22;
    return `M${r1(ax)},${r1(cy(a))} C${r1(ax + k)},${r1(cy(a))} ${r1(bx + k)},${r1(cy(b))} ${r1(bx)},${r1(cy(b))}`;
  }
  const top = Math.min(a.y, b.y) - 56 - Math.min(150, Math.abs(cx(a) - cx(b)) * 0.07);
  return `M${r1(cx(a))},${r1(a.y)} C${r1(cx(a))},${r1(top)} ${r1(cx(b))},${r1(top)} ${r1(cx(b))},${r1(b.y)}`;
}

/** Who lights up with an agent: itself, its parent, its children and its handoff partners both ways. */
export function circleOf(id: string) {
  const a = BY_ID[id];
  const ids = new Set<string>([id]);
  const wires = new Set<string>();
  const arcs: [string, string][] = [];
  if (!a) return { ids, wires, arcs };
  const p = parentOf(id);
  if (p) {
    ids.add(p);
    const link = treeLink(p, id);
    if (link) wires.add(link.id);
  }
  childrenOf(id).forEach((c) => {
    ids.add(c);
    const link = treeLink(id, c);
    if (link) wires.add(link.id);
  });
  a.handoffs.forEach((h) => {
    ids.add(h);
    if (!treeLink(id, h)) arcs.push([id, h]);
    else wires.add(treeLink(id, h)!.id);
  });
  incomingOf(id).forEach((h) => {
    ids.add(h);
    if (!treeLink(h, id)) {
      if (!arcs.some(([x, y]) => x === id && y === h)) arcs.push([h, id]);
    } else wires.add(treeLink(h, id)!.id);
  });
  return { ids, wires, arcs };
}
