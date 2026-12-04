import {OPS_AREAS} from "../ops/modules";
import {registerRouter, subscribe, sweepDeadlines, getState, setUi, openJob, openCustomer, goModule} from "../ops/store";
import {approvals, openTasks, liveJobs, byUrgency, customerOf, dayAppts, plural, STAGE_LABEL} from "../ops/selectors";
import {TODAY} from "../ops/clock";
import {PERSON} from "../ops/fixtures";
import React from "react";
import { DCLogic } from "../runtime/logic";
import { uiScale } from "../runtime/uiScale";
import {
  INK,
  BODY,
  DIM,
  LIME,
  GREEN,
  AMBER,
  RED,
  MONO,
  ICONS,
  REC_SECTIONS as REC_SECTIONS_RAW,
  FILE_TREE,
  ONTO_NODES,
  ONTO_EDGES,
  REC_TEMPLATES,
  REC_TEMPLATE_CATS,
  PEOPLE,
  ROLE_LEVELS,
  PERM_KEYS,
  GRANT_DEFS,
  ROLE_SCOPES,
  DEFAULT_PERMS,
  BG_DEFS,
  THEMES,
  ADMIN_ICONS,
  ADMIN_CARDS,
  ADMIN_GROUPS,
  NAV as NAV_RAW,
  pickAnswer,
  AGENT_DEFS,
  ASPECT_DEFS,
  WORK_SECTIONS,
  WORKFLOWS,
  SCHEDULES,
  WIDGET_DEFS,
  PERSONALITIES,
  ANSWER_STYLES,
  SKILL_DEFS,
  TRAIN_PHASES,
  BRIEF_QUESTIONS,
  STATE_LABELS,
  FACE_SHAPES,
  FACE_TINTS,
  CLUSTERS,
  mulberry,
  hexRGB,
  buildGraph
} from "./data";
import { BRIEF } from "./briefData";

/* ── Locked layout ──────────────────────────────────────────────────────────
   These two rules hold for every client build, whatever data.js says:
   1. Records always opens on Ontology, and Ontology is always the first tab.
      If a customisation drops or renames it, the stock Ontology tab is put back.
   2. The side rail order is fixed: Home, Metrics, Activity, then the
      Dashboards group (Briefing, Agents, Approvals, Records, Work). Records and
      Work nest their tabs. Labels and icons come from data.js; a missing item
      is put back, and any extra client pages join the end of the group.
   Re-theme and re-label freely; don't remove these guards. */
const ONTOLOGY_SECTION = {id:"ontology", label:"Ontology", blurb:"How every record connects: entities, predicates and the paths between them."};
const REC_SECTIONS = [REC_SECTIONS_RAW.find(s => s.id === "ontology") || ONTOLOGY_SECTION]
  .concat(REC_SECTIONS_RAW.filter(s => s.id !== "ontology"));
const NAV = (() => {
  // Home and Briefing on top. Dashboards: Overview, then one row per area (ASPECT_DEFS) and any
  // added with Add dashboard. Workspace: Agents, Approvals, Records, Work, Activity, then client pages.
  const TOP = [["Home","Home","helios"], ["Brief","Briefing","brief"]];
  const BOARD = ["Dashboard","Overview","navDash"];
  const WORK = [["Agents","Agents","navAgents"], ["Approvals","Approvals","approvals"],
    ["Records","Records","navRecords"], ["Work","Work","navWork"], ["Activity","Activity","pulseLine"]];
  const pick = (d) => Object.assign({page:d[0], label:d[1], icon:d[2]}, NAV_RAW.find(n => n.page === d[0]) || {});
  const locked = TOP.concat([BOARD], WORK).map(d => d[0]);
  const titles = NAV_RAW.filter(n => n.section).map(n => n.section);
  const top = TOP.map(pick), board = pick(BOARD);
  const work = WORK.map(pick).concat(NAV_RAW.filter(n => n.page && locked.indexOf(n.page) < 0));
  return {top, board, work, section: titles[0] || "Dashboards", workTitle: titles[1] || "Workspace",
    flat: top.concat([board], work)};
})();

/* All state and behaviour for Pulse. renderVals() returns the flat object the views render from. */
export default class PulseLogic extends DCLogic {
  state = { w: typeof window === "undefined" ? 1440 : window.innerWidth, theme:"light", darkTheme:"harbour", page:"Home", draft:"", query:"", thread:[], typed:0, paletteOpen:false, showNotifs:false, palScope:"All", palSel:0, palRecent:["Emma Murphy","Cedar Lane Dental"],
            done:{}, resolved:{}, approved:{}, open:null,
            hovered:null, hoverLabel:"", hoverHint:"", hoverTop:0,
            workSection:"tasks", workViews:{}, agentsTab:"agents", signWaiting:2, scheduleOff:{},
            adminOpen:null, adminFlags:{}, adminGroup:null,
            recSection:"ontology", treeOpen:true, treeExpanded:{}, treeFile:"fl-1", treeQuery:"",
            ontoNode:"Job", ontoHover:null,
            newRecOpen:false, newRecName:"", newRecTemplate:"Field sheet", newRecCat:"All", addedRecords:[],
            opsOpen:null,
            railOpen:true, barOpen:true, chatRailPinned:false, widgetEdit:false, widgets:["brief","inbox","work","activity"],
            aspect:"overview", filterMenuOpen:false, customFilter:"", extraFilters:[],
            miniOpen:false, miniThread:[], miniDraft:"", miniTab:"chat", miniWorkOpen:"tasks",
            agents:AGENT_DEFS, agentId:"enquiry", groupNames:{}, agentQuery:"", agentDraft:"", agentExtra:{},
            builderOpen:false, builderMode:"new", trained:false, training:false, trainPhase:0,
            briefThread:[], briefDraft:"", briefPicks:{},
            briefingDone:{}, briefingAutoplay:false,
            agentSpec:{name:"", shape:"crown-pebble", tint:"#191c1f", persona:"", personality:"Straight-talking",
                   answer:"Short answers", context:["Customers","Jobs"], skills:["Search records","Summarise activity"], tasks:[]} };

  /* Several shortest-path searches run at once, each with its own hue. The
     settling order and parent tree are solved up front; the animation only
     reveals them, so every spark follows a route the graph really has. */
  QUERY_HUES(){ return ["#c8f04b", "#6ad0f0", "#9d8cf5", "#f0c04b", "#f07a9d", "#5fe0a8"]; }

  /* Keyword search: match the query against cluster names, then trace a real
     path between two matches (or around one, if only a single cluster hits)
     using the same Dijkstra the ambient sparks use — so the result is an
     actual route through the graph, not a fake highlight. */
  matchClusters(q){
    const words = q.toLowerCase().split(/[^a-z]+/).filter(Boolean);
    if (!words.length) return [];
    const hit = [];
    CLUSTERS.forEach((c, i) => {
      const name = c[0].toLowerCase();
      if (words.some(w => name.includes(w) || w.includes(name.split(" ")[0]))) hit.push(i);
    });
    return hit;
  }

  runOntoQuery(){
    const q = (this.state.ontoQuery || "").trim();
    if (!q || !this.graph) { this.setState({ontoResult:null}); return; }
    const g = this.graph, hits = this.matchClusters(q);
    if (!hits.length){ this.setState({ontoResult:{empty:true, query:q}}); return; }

    const hubOf = (ci) => g.hubs.filter(h => g.nodes[h].cluster === ci);
    const hues = this.QUERY_HUES();

    if (hits.length > 1){
      const source = hubOf(hits[0])[Math.floor(Math.random() * hubOf(hits[0]).length)];
      const pool = hubOf(hits[1]);
      const target = pool[Math.floor(Math.random() * pool.length)];
      const search = this.makeTargetedSearch(source, target, 0, hues[0]);
      search.pinned = true;
      this.searches = [search];
      this.setState({ontoResult:{
        empty:false, query:q, mode:"path",
        from: CLUSTERS[g.nodes[source].cluster][0], to: CLUSTERS[g.nodes[target].cluster][0],
        hops: search.path.length ? search.path.length - 1 : null,
        found: search.path.length > 0
      }});
      return;
    }

    // A single match fans out several routes at once — everything the graph
    // has connected to that topic, not just one path to one other record.
    const hub = hubOf(hits[0]);
    const fanCount = Math.min(5, Math.max(3, hub.length));
    const touched = new Set();
    const runs = [];
    for (let i = 0; i < fanCount; i++){
      const source = this.rimNode();
      const target = this.centreNode();
      const search = this.makeTargetedSearch(source, target, i, hues[i % hues.length]);
      search.pinned = true;
      if (search.path.length){ touched.add(CLUSTERS[g.nodes[target].cluster][0]); }
      runs.push(search);
    }
    this.searches = runs;
    touched.delete(CLUSTERS[hits[0]][0]);
    this.setState({ontoResult:{
      empty:false, query:q, mode:"fan",
      from: CLUSTERS[hits[0]][0],
      connected: Array.from(touched),
      found: runs.some(s => s.path.length > 0)
    }});
  }

  makeTargetedSearch(source, target, slot, hue){
    const g = this.graph, n = g.nodes.length;
    const dist = new Float64Array(n).fill(Infinity);
    const parent = new Int32Array(n).fill(-1), pEdge = new Int32Array(n).fill(-1);
    const done = new Uint8Array(n), order = [];
    dist[source] = 0;
    const heap = [[0, source]];
    const push = (d, v) => { heap.push([d, v]); let i = heap.length - 1;
      while (i > 0){ const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break;
        const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop();
      if (heap.length){ heap[0] = last; let i = 0;
        for(;;){ const l = 2 * i + 1, r = l + 1; let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break; const t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m; } }
      return top; };
    while (heap.length){
      const [d, v] = pop();
      if (done[v]) continue;
      done[v] = 1;
      order.push({v, edge: pEdge[v]});
      if (v === target) break;
      for (const [w, cost, id] of g.adj[v]){
        const nd = d + cost;
        if (nd < dist[w]){ dist[w] = nd; parent[w] = v; pEdge[w] = id; push(nd, w); }
      }
    }
    const path = [];
    if (done[target]){ let v = target; while (v !== -1){ path.push(v); v = parent[v]; } path.reverse(); }
    return {slot, hue, source, target, order, path,
      reveal: 0, cursor: 0, speed: 0.14,
      phase: "sweep", pathReveal: 0, hold: 0, fade: 0,
      delay: 0, sparks: [], traces: []};
  }

  clearOntoQuery(){ this.setState({ontoQuery:"", ontoResult:null}); this.planSearch(); }

  /* The node closest to the origin — every inbound trace converges here. */
  centreNode(){
    if (this._centre !== undefined) return this._centre;
    const nodes = this.graph.nodes;
    let best = 0, bd = Infinity;
    const pool = this.graph.coreIds && this.graph.coreIds.length ? this.graph.coreIds : nodes.map((_, i) => i);
    for (const i of pool){
      const nd = nodes[i];
      const d = nd.x * nd.x + nd.y * nd.y + nd.z * nd.z;
      if (d < bd){ bd = d; best = i; }
    }
    return (this._centre = best);
  }
  /* A leaf out on the rim, biased to the far edge of the structure. */
  rimNode(){
    const nodes = this.graph.nodes;
    let best = 0, bd = -1;
    for (let k = 0; k < 40; k++){
      const i = Math.floor(Math.random() * nodes.length);
      const nd = nodes[i];
      if (nd.kind === "core") continue;
      const d = nd.x * nd.x + nd.y * nd.y + nd.z * nd.z;
      if (d > bd){ bd = d; best = i; }
    }
    return best;
  }
  makeSearch(slot){
    const g = this.graph, n = g.nodes.length, rnd = Math.random;
    // Fire inward: out on the rim, home to the nucleus.
    const source = this.rimNode();
    const target = this.centreNode();

    const dist = new Float64Array(n).fill(Infinity);
    const parent = new Int32Array(n).fill(-1), pEdge = new Int32Array(n).fill(-1);
    const done = new Uint8Array(n), order = [];
    dist[source] = 0;
    const heap = [[0, source]];
    const push = (d, v) => { heap.push([d, v]); let i = heap.length - 1;
      while (i > 0){ const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break;
        const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop();
      if (heap.length){ heap[0] = last; let i = 0;
        for(;;){ const l = 2 * i + 1, r = l + 1; let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break; const t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m; } }
      return top; };
    while (heap.length){
      const [d, v] = pop();
      if (done[v]) continue;
      done[v] = 1;
      order.push({v, edge: pEdge[v]});
      if (v === target) break;
      for (const [w, cost, id] of g.adj[v]){
        const nd = d + cost;
        if (nd < dist[w]){ dist[w] = nd; parent[w] = v; pEdge[w] = id; push(nd, w); }
      }
    }
    const path = [];
    if (done[target]){ let v = target; while (v !== -1){ path.push(v); v = parent[v]; } path.reverse(); }

    return {slot, hue: this.QUERY_HUES()[slot % 6], source, target, order, path,
      reveal: 0, cursor: 0, speed: 0.34 + Math.random() * 0.16,
      phase: "sweep", pathReveal: 0, hold: 0, fade: 0,
      delay: 2400 + Math.random() * 2600, sparks: [], traces: []};
  }

  /* One throwaway Dijkstra to find a record a short hop-count away. */

  planSearch(){
    if (!this.graph) return;
    this.searches = [this.makeSearch(0)];
    this.clock = 0;
  }

  advance(dt){
    if (!this.searches) return;
    this.clock = (this.clock || 0) + dt;
    for (let i = 0; i < this.searches.length; i++){
      const s = this.searches[i];
      if (s.delay > 0){ s.delay -= dt; continue; }

      if (s.phase === "sweep"){
        s.reveal += dt * s.speed;
        // Each newly settled edge throws a spark that runs its length.
        while (s.cursor < Math.min(s.order.length, Math.floor(s.reveal))){
          const step = s.order[s.cursor++];
          if (step.edge >= 0){
            if ((s.cursor & 3) === 0 && s.sparks.length < 90)
              s.sparks.push({e: step.edge, t: 0, life: 420 + Math.random() * 300});
            if (s.traces.length < 700) s.traces.push({e: step.edge, age: 0});
          }
        }
        if (s.reveal >= s.order.length){ s.phase = "path"; s.pathReveal = 0; }
      } else if (s.phase === "path"){
        s.pathReveal += dt * 0.020;
        if (s.pathReveal >= s.path.length + 1){ s.phase = "hold"; s.hold = 0; }
      } else if (s.phase === "hold"){
        s.hold += dt;
        if (s.hold > 900 + s.slot * 260) s.phase = "fade";
      } else if (s.phase === "fade"){
        if (s.pinned){ s.fade = Math.min(1, s.fade + dt * 0.0016); continue; }
        s.fade += dt * 0.0016;
        if (s.fade >= 1) this.searches[i] = this.makeSearch(s.slot);
      }

      for (let k = s.sparks.length - 1; k >= 0; k--){
        const sp = s.sparks[k];
        sp.t += dt / sp.life;
        if (sp.t >= 1) s.sparks.splice(k, 1);
      }
      for (let k = s.traces.length - 1; k >= 0; k--){
        s.traces[k].age += dt;
        if (s.traces[k].age > 1000) s.traces.splice(k, 1);
      }
    }
  }

  // A cached radial sprite per colour. shadowBlur is the most expensive call
  // in a per-node loop; a pre-rendered gradient drawn with drawImage is free.
  glowSprite(hex, dark){
    const cache = this._sprites || (this._sprites = {});
    const key = hex + (dark === false ? "-l" : "-d");
    if (cache[key]) return cache[key];
    const S = 64, cv = document.createElement("canvas");
    cv.width = S; cv.height = S;
    const c = cv.getContext("2d");
    let rgb = hexRGB(hex);
    const gr = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    if (dark === false){
      // On paper the same light has to read as ink: darken the hue and drop the
      // white core, so a source-over stamp deepens the ground instead of washing it.
      rgb = [Math.round(rgb[0] * 0.52), Math.round(rgb[1] * 0.52), Math.round(rgb[2] * 0.52)];
      gr.addColorStop(0, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",.62)");
      gr.addColorStop(0.3, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",.3)");
      gr.addColorStop(1, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",0)");
    } else {
      gr.addColorStop(0, "rgba(255,255,255,.95)");
      gr.addColorStop(0.18, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",.9)");
      gr.addColorStop(0.5, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",.26)");
      gr.addColorStop(1, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",0)");
    }
    c.fillStyle = gr; c.fillRect(0, 0, S, S);
    cache[key] = cv;
    return cv;
  }
  // A bead: a bright core in a soft halo of its colour, cached per colour like the glow above.
  // On paper the core is the colour itself, a step deeper, with a soft edge.
  dotSprite(hex, dark){
    const cache = this._dots || (this._dots = {});
    const key = hex + (dark === false ? "-l" : "-d");
    if (cache[key]) return cache[key];
    const S = 48, cv = document.createElement("canvas");
    cv.width = S; cv.height = S;
    const c = cv.getContext("2d");
    const rgb = hexRGB(hex);
    const col = (m, a) => "rgba(" + Math.round(rgb[0] * m) + "," + Math.round(rgb[1] * m) + "," + Math.round(rgb[2] * m) + "," + a + ")";
    const lift = (k, a) => "rgba(" + Math.round(rgb[0] + (255 - rgb[0]) * k) + "," + Math.round(rgb[1] + (255 - rgb[1]) * k) + "," + Math.round(rgb[2] + (255 - rgb[2]) * k) + "," + a + ")";
    const gr = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    if (dark === false){
      gr.addColorStop(0, col(0.62, 1));
      gr.addColorStop(0.3, col(0.7, 0.95));
      gr.addColorStop(0.46, col(0.7, 0.28));
      gr.addColorStop(1, col(0.7, 0));
    } else {
      gr.addColorStop(0, lift(0.9, 1));
      gr.addColorStop(0.14, lift(0.55, 1));
      gr.addColorStop(0.3, col(1, 0.95));
      gr.addColorStop(0.44, col(1, 0.34));
      gr.addColorStop(0.72, col(1, 0.09));
      gr.addColorStop(1, col(1, 0));
    }
    c.fillStyle = gr; c.fillRect(0, 0, S, S);
    cache[key] = cv;
    return cv;
  }
  // Low-res bloom bed: everything bright is stamped here, then scaled up
  // additively over the scene.
  bloomBuffer(w, h, dark, pageCtx){
    if (dark === false) return {light:true, ctx:pageCtx, k:1};
    const q = 0.3;
    const bw = Math.max(8, Math.round(w * q)), bh = Math.max(8, Math.round(h * q));
    const b = this._bloom || (this._bloom = {cv: document.createElement("canvas")});
    if (b.cv.width !== bw || b.cv.height !== bh){ b.cv.width = bw; b.cv.height = bh; }
    b.ctx = b.cv.getContext("2d");
    b.k = q;
    b.ctx.setTransform(1, 0, 0, 1, 0, 0);
    b.ctx.clearRect(0, 0, bw, bh);
    b.ctx.globalCompositeOperation = "lighter";
    return b;
  }
  stamp(b, sprite, x, y, r, alpha){
    if (alpha <= 0.012 || r <= 0) return;
    const c = b.ctx, d = r * 2 * b.k;
    if (b.light){
      const prev = c.globalCompositeOperation, pa = c.globalAlpha;
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = Math.min(1, alpha * 0.85);
      c.drawImage(sprite, x - r, y - r, r * 2, r * 2);
      c.globalCompositeOperation = prev; c.globalAlpha = pa;
      return;
    }
    c.globalAlpha = Math.min(1, alpha);
    c.drawImage(sprite, x * b.k - d / 2, y * b.k - d / 2, d, d);
  }

  drawGraph(){
    const cv = this.canvas, g = this.graph;
    if (!cv || !g || !this.searches) return;
    const dpr = Math.min(1.5 * uiScale(), window.devicePixelRatio || 1);
    const box = cv.getBoundingClientRect();
    if (!box.width || !box.height) return;
    if (cv.width !== Math.round(box.width * dpr) || cv.height !== Math.round(box.height * dpr)){
      cv.width = Math.round(box.width * dpr); cv.height = Math.round(box.height * dpr);
    }
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, box.width, box.height);

    const now = this.clock || 0;
    if (!this._css || now - this._cssAt > 600){
      const cs = getComputedStyle(cv);
      const dk = cs.getPropertyValue("--ink").trim() !== "#16181c";
      this._css = {dark:dk, pathInk: dk ? "#ffffff" : "#16181c",
        matchInk: cs.getPropertyValue("--accent").trim() || "#c8f04b"};
      this._cssAt = now;
    }
    const dark = this._css.dark, pathInk = this._css.pathInk, matchInk = this._css.matchInk;

    // Adaptive quality: a rolling frame cost sheds the expensive layers before
    // the frame rate drops rather than after.
    const tStart = performance.now();
    if (this._cost === undefined) this._cost = 8;
    const heavy = this._cost < 13, mid = this._cost < 22;
    const bloom = this.bloomBuffer(box.width, box.height, dark, ctx);

    /* ---- camera: slow yaw, fixed tilt, perspective projection ----
       Everything downstream reads from the cached projection, so nodes,
       edges, sparks and rings all share one depth model. */
    const bd = g.bounds;
    const cam = this.cam || (this.cam = {yaw:0, pitch:0.42, zoom:1, vy:0, vp:0, drag:false, spin:0});
    if (!cam.drag){
      cam.yaw += cam.vy; cam.pitch += cam.vp;
      cam.vy *= 0.94; cam.vp *= 0.94;
      if (Math.abs(cam.vy) < 0.0004) cam.spin += 0.00013;   // idle drift resumes
    }
    cam.pitch = Math.max(-1.35, Math.min(1.35, cam.pitch));
    const yaw = cam.yaw + cam.spin;
    const pitch = cam.pitch;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    const FOV = 1.62, R = bd.reach || bd.radius || 1;
    const pad = 30;
    const scale = cam.zoom * Math.min((box.width - pad * 2), (box.height - pad * 2)) / (R * 2.02);
    const cx = box.width / 2, cy = box.height / 2;

    const n = g.nodes.length;
    if (!this._px || this._px.length !== n){
      this._px = new Float32Array(n); this._py = new Float32Array(n);
      this._pd = new Float32Array(n); this._pz = new Float32Array(n);
    }
    const px = this._px, py = this._py, pd = this._pd, pz = this._pz;
    for (let i = 0; i < n; i++){
      const nd = g.nodes[i];
      const x0 = nd.x, y0 = nd.y, z0 = nd.z;
      const x1 = x0 * cosY + z0 * sinY;
      const z1 = z0 * cosY - x0 * sinY;
      const y2 = y0 * cosP - z1 * sinP;
      const z2 = z1 * cosP + y0 * sinP;
      const depth = FOV * R / (FOV * R + z2);      // >1 near, <1 far
      px[i] = cx + x1 * scale * depth;
      py[i] = cy + y2 * scale * depth;
      pd[i] = depth;
      pz[i] = z2;
    }
    // fog: 0 at the back of the cloud, 1 at the front
    const fog = (i) => {
      const t = (pz[i] + R) / (2 * R);
      return 0.16 + 0.84 * Math.max(0, Math.min(1, t));
    };

    // project any point in the same camera, for the sphere's guide circles
    const project = (x0, y0, z0) => {
      const x1 = x0 * cosY + z0 * sinY;
      const z1 = z0 * cosY - x0 * sinY;
      const y2 = y0 * cosP - z1 * sinP;
      const z2 = z1 * cosP + y0 * sinP;
      const depth = FOV * R / (FOV * R + z2);
      return [cx + x1 * scale * depth, cy + y2 * scale * depth, z2];
    };
    /* ---- volumetric cluster nebulae: each cluster's hub centroid carries a
       big additive bloom in its own hue, so the cloud reads as lit gas rather
       than flat dots. Depth drives both size and alpha. ---- */
    ctx.globalCompositeOperation = "lighter";
    for (let ci = 0; ci < CLUSTERS.length; ci++){
      const hubs = g.hubs.filter(h => g.nodes[h].cluster === ci);
      if (!hubs.length) continue;
      let sx = 0, sy = 0, sz = 0, sd = 0;
      for (const h of hubs){ sx += px[h]; sy += py[h]; sz += pz[h]; sd += pd[h]; }
      const mx = sx / hubs.length, my = sy / hubs.length;
      const depth = sd / hubs.length, front = ((sz / hubs.length) + R) / (2 * R);
      const rad = Math.max(30, R * scale * 0.22 * depth);
      const a = (dark ? 0.17 : 0.1) * (0.35 + front * 0.65);
      this.stamp(bloom, this.glowSprite(CLUSTERS[ci][1], dark), mx, my, rad, a);
    }
    ctx.globalCompositeOperation = "source-over";

    /* ---- starfield: a fixed dust shell outside the graph, projected in the
       same camera so orbiting the cloud parallaxes it. ---- */
    if (!this._dust){
      const rnd = mulberry(77712);
      const d = [];
      for (let i = 0; i < 220; i++){
        const u = rnd() * 2 - 1, th = rnd() * 6.2832, rr = R * (1.18 + rnd() * 0.55);
        const sq = Math.sqrt(1 - u * u);
        d.push([sq * Math.cos(th) * rr, u * rr, sq * Math.sin(th) * rr, 0.3 + rnd() * 0.7, rnd() * 6.28]);
      }
      this._dust = d;
    }
    ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
    const dustStep = heavy ? 1 : mid ? 2 : 3;
    let dustI = 0;
    for (const p of this._dust){
      if (dustI++ % dustStep) continue;
      const q = project(p[0], p[1], p[2]);
      const front = (q[2] + R * 1.8) / (R * 3.6);
      const tw = 0.55 + 0.45 * Math.sin(now / 900 + p[4]);
      const a = (dark ? 0.5 : 0.22) * p[3] * tw * (0.25 + front * 0.75);
      if (a <= 0.01) continue;
      ctx.fillStyle = dark ? "rgba(214,238,255," + a.toFixed(3) + ")" : "rgba(40,60,90," + a.toFixed(3) + ")";
      const rr = p[3] * (front > 0.55 ? 1.25 : 0.8);
      ctx.fillRect(q[0] - rr / 2, q[1] - rr / 2, rr, rr);
    }
    ctx.globalCompositeOperation = "source-over";

    /* ---- resting field, drawn back to front in depth bands ----
       This is the most expensive layer (10.7k segments). The camera drifts a
       fraction of a degree per frame, so it renders into its own layer on
       alternate frames and is blitted on the others. */
    let edgeCtx = ctx, blitOnly = false;
    {
      const ew = Math.round(box.width * dpr), eh = Math.round(box.height * dpr);
      let L = this._edgeLayer;
      if (!L || L.cv.width !== ew || L.cv.height !== eh){
        const c2 = document.createElement("canvas");
        c2.width = ew; c2.height = eh;
        L = this._edgeLayer = {cv:c2, ctx:c2.getContext("2d"), frame:-1};
      }
      this._frameNo = (this._frameNo || 0) + 1;
      if (this._frameNo % 2 === 0 && L.frame >= 0) blitOnly = true;
      else {
        L.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        L.ctx.clearRect(0, 0, box.width, box.height);
        edgeCtx = L.ctx;
        L.frame = this._frameNo;
      }
    }
    /* Connections take the colour of the cluster they belong to: a link inside a cluster glows
       in that cluster's hue, a link between clusters is a faint cool thread. On dark they are
       drawn additively, so where many meet the light adds up instead of turning to grey. */
    const BANDS = 7, KINDS = CLUSTERS.length + 1;        // the extra kind: between clusters
    if (!this._bands || this._bands.length !== BANDS * KINDS || this._edgeKind.length !== g.edges.length){
      this._bands = [];
      for (let b = 0; b < BANDS * KINDS; b++) this._bands.push(new Int32Array(g.edges.length));
      this._bandN = new Int32Array(BANDS * KINDS);
      const kind = this._edgeKind = new Int8Array(g.edges.length);
      for (let e = 0; e < g.edges.length; e++){
        const A = g.nodes[g.edges[e].a], B = g.nodes[g.edges[e].b];
        const same = A.kind !== "core" && B.kind !== "core" && A.cluster === B.cluster && A.cluster >= 0 && A.cluster < CLUSTERS.length;
        kind[e] = same ? A.cluster : CLUSTERS.length;
      }
    }
    const bands = this._bands, bandN = this._bandN, edgeKind = this._edgeKind;
    bandN.fill(0);
    const W = box.width, H = box.height, MARGIN = 80;
    for (let e = 0; !blitOnly && e < g.edges.length; e++){
      const ed = g.edges[e];
      const ax = px[ed.a], ay = py[ed.a], bx = px[ed.b], by = py[ed.b];
      // cheap screen-space cull: skip anything wholly outside the viewport
      if ((ax < -MARGIN && bx < -MARGIN) || (ax > W + MARGIN && bx > W + MARGIN)
       || (ay < -MARGIN && by < -MARGIN) || (ay > H + MARGIN && by > H + MARGIN)) continue;
      const t = ((pz[ed.a] + pz[ed.b]) / 2 + R) / (2 * R);
      const bi = Math.max(0, Math.min(BANDS - 1, Math.floor(t * BANDS))) * KINDS + edgeKind[e];
      bands[bi][bandN[bi]++] = e;
    }
    if (!blitOnly){
      edgeCtx.globalCompositeOperation = dark ? "lighter" : "source-over";
      for (let b = 0; b < BANDS; b++){
        const t = (b + 0.5) / BANDS;
        for (let k = 0; k < KINDS; k++){
          const arr = bands[b * KINDS + k], cnt = bandN[b * KINDS + k];
          if (!cnt) continue;
          if (k === CLUSTERS.length){
            edgeCtx.strokeStyle = dark ? "rgba(150,178,210," + (0.016 + t * 0.05).toFixed(3) + ")"
                                       : "rgba(40,52,74," + (0.02 + t * 0.07).toFixed(3) + ")";
            edgeCtx.lineWidth = 0.3 + t * 0.3;
          } else {
            const cc = hexRGB(CLUSTERS[k][1]), m = dark ? 1 : 0.6;
            edgeCtx.strokeStyle = "rgba(" + Math.round(cc[0] * m) + "," + Math.round(cc[1] * m) + "," + Math.round(cc[2] * m) + ","
              + (dark ? (0.03 + t * 0.15) : (0.08 + t * 0.26)).toFixed(3) + ")";
            edgeCtx.lineWidth = 0.35 + t * 0.55;
          }
          edgeCtx.beginPath();
          for (let q = 0; q < cnt; q++){
            const ed = g.edges[arr[q]];
            edgeCtx.moveTo(px[ed.a], py[ed.a]); edgeCtx.lineTo(px[ed.b], py[ed.b]);
          }
          edgeCtx.stroke();
        }
      }
      edgeCtx.globalCompositeOperation = "source-over";
    }
    if (this._edgeLayer){
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this._edgeLayer.cv, 0, 0);
      ctx.restore();
    }

    // node order: far first, so near nodes occlude
    // Bucketed depth order: O(n) per frame instead of an n log n sort.
    const OB = 24;
    if (!this._buckets){
      this._buckets = [];
      for (let b = 0; b < OB; b++) this._buckets.push([]);
      this._order = new Array(n);
    }
    const bk = this._buckets;
    for (let b = 0; b < OB; b++) bk[b].length = 0;
    for (let i = 0; i < n; i++){
      const t = (pz[i] + R) / (2 * R);
      bk[Math.max(0, Math.min(OB - 1, OB - 1 - Math.floor(t * OB)))].push(i);
    }
    const order = this._order;
    let oi = 0;
    for (let b = 0; b < OB; b++){ const arr = bk[b]; for (let k = 0; k < arr.length; k++) order[oi++] = arr[k]; }
    if (order.length !== oi) order.length = oi;

    /* Nodes are filled in batches rather than one draw call each: within a depth
       bucket the fog value barely varies, so every node of a cluster can share
       one colour and one path. ~5,400 style changes per frame become ~200. */
    if (!this._colCache) this._colCache = {};
    const colCache = this._colCache;
    const nodeColour = (cluster, fwQ) => {
      const key = cluster + "|" + fwQ + "|" + (dark ? 1 : 0);
      let v = colCache[key];
      if (v) return v;
      const fw = fwQ / 16;
      if (cluster < 0){
        v = dark ? "rgba(198,233,255," + (fw * 0.74).toFixed(3) + ")"
                 : "rgba(24,48,90," + (fw * 0.56).toFixed(3) + ")";
      } else {
        const c = hexRGB(CLUSTERS[cluster][1]);
        const mix = Math.max(0, (fw - 0.62) / 0.38);
        v = dark
          ? "rgba(" + Math.round(c[0] + (255 - c[0]) * mix * 0.55) + ","
            + Math.round(c[1] + (255 - c[1]) * mix * 0.55) + ","
            + Math.round(c[2] + (255 - c[2]) * mix * 0.55) + "," + (fw * 0.78).toFixed(3) + ")"
          : "rgba(" + Math.round(c[0] * 0.7) + "," + Math.round(c[1] * 0.7) + ","
            + Math.round(c[2] * 0.7) + "," + (fw * 0.6).toFixed(3) + ")";
      }
      colCache[key] = v;
      return v;
    };
    const zoomK = 0.72 + cam.zoom * 0.28;
    const speculars = [];
    if (!this._batch) this._batch = new Map();
    const batch = this._batch;
    for (let b = 0; b < OB; b++){
      const arr = bk[b];
      if (!arr.length) continue;
      batch.clear();
      for (let k = 0; k < arr.length; k++){
        const i = arr[k];
        const nd = g.nodes[i];
        if (nd.kind === "hub" || nd.kind === "sub") continue;
        const x = px[i], y = py[i];
        if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
        const fw = fog(i);
        if (fw < 0.02) continue;
        const key = (nd.kind === "core" ? -1 : nd.cluster) * 32 + Math.round(fw * 16);
        let list = batch.get(key);
        if (!list){ list = []; batch.set(key, list); }
        list.push(i);
      }
      /* A dot far away is a crisp point of its cluster's colour. A dot with any size is a lit
         bead: a bright core in a soft halo of the same colour (one cached sprite per cluster). */
      batch.forEach((list, key) => {
        const fwQ = ((key % 32) + 32) % 32;
        const cluster = Math.round((key - fwQ) / 32);
        ctx.globalAlpha = 1;
        ctx.fillStyle = nodeColour(cluster, fwQ);
        ctx.beginPath();
        let points = false;
        for (let k = 0; k < list.length; k++){
          const i = list[k];
          const r = Math.max(0.3, g.nodes[i].r * 0.56 * Math.pow(pd[i], 1.55) * zoomK);
          if (r < 1.15){ ctx.rect(px[i] - r, py[i] - r, r * 2, r * 2); points = true; }
        }
        if (points) ctx.fill();
        const bead = this.dotSprite(cluster < 0 ? (dark ? "#c6e9ff" : "#18305a") : CLUSTERS[cluster][1], dark);
        ctx.globalAlpha = Math.min(1, (dark ? 0.2 : 0.42) + (fwQ / 16) * (dark ? 0.85 : 0.62));
        for (let k = 0; k < list.length; k++){
          const i = list[k];
          const r = Math.max(0.3, g.nodes[i].r * 0.56 * Math.pow(pd[i], 1.55) * zoomK);
          if (r < 1.15) continue;
          const d = r * 4.2;
          ctx.drawImage(bead, px[i] - d / 2, py[i] - d / 2, d, d);
        }
      });
      ctx.globalAlpha = 1;
    }
    // the nearest nodes catch a specular cap, drawn once as a group
    if (speculars.length){
      ctx.fillStyle = dark ? "rgba(255,255,255,.26)" : "rgba(255,255,255,.7)";
      ctx.beginPath();
      for (const i of speculars){
        const r = Math.max(0.3, g.nodes[i].r * 0.56 * Math.pow(pd[i], 1.55) * zoomK);
        ctx.moveTo(px[i] - r * 0.28 + r * 0.42, py[i] - r * 0.3);
        ctx.arc(px[i] - r * 0.28, py[i] - r * 0.3, r * 0.42, 0, 6.2832);
      }
      ctx.fill();
    }

    ctx.lineCap = "round";
    for (const s of this.searches){
      if (s.delay > 0) continue;
      const alive = 1 - s.fade;

      for (const tr of s.traces){
        const e = g.edges[tr.e];
        const fw = (fog(e.a) + fog(e.b)) / 2;
        ctx.globalAlpha = alive * fw * Math.max(0, 0.20 * (1 - tr.age / 1500));
        ctx.strokeStyle = s.hue; ctx.lineWidth = 0.5 + fw * 0.5;
        ctx.beginPath(); ctx.moveTo(px[e.a], py[e.a]); ctx.lineTo(px[e.b], py[e.b]); ctx.stroke();
      }

      ctx.shadowColor = s.hue;
      for (const sp of s.sparks){
        const e = g.edges[sp.e];
        const fw = (fog(e.a) + fog(e.b)) / 2;
        const dep = (pd[e.a] + pd[e.b]) / 2;
        const ease = sp.t < 0.5 ? 2 * sp.t * sp.t : 1 - Math.pow(-2 * sp.t + 2, 2) / 2;
        const tail = Math.max(0, ease - 0.46);
        const ax = px[e.a], ay = py[e.a], bx = px[e.b], by = py[e.b];
        const hx = ax + (bx - ax) * ease, hy = ay + (by - ay) * ease;
        const tx = ax + (bx - ax) * tail, ty = ay + (by - ay) * tail;
        const fadeIn = Math.min(1, sp.t * 6), fadeOut = 1 - Math.max(0, (sp.t - 0.7) / 0.3);
        const vis = alive * Math.min(fadeIn, fadeOut) * fw;
        ctx.globalAlpha = vis * 0.95;
        ctx.strokeStyle = s.hue; ctx.lineWidth = (0.9 + fw * 1.1) * dep; ctx.shadowBlur = 9 * dep;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.globalAlpha = vis;
        ctx.fillStyle = dark ? "#ffffff" : s.hue; ctx.shadowBlur = 12 * dep;
        ctx.beginPath(); ctx.arc(hx, hy, 1.4 * dep, 0, 6.2832); ctx.fill();
      }
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;

      if (s.phase !== "sweep"){
        const lit = Math.min(s.path.length, Math.floor(s.pathReveal));
        for (let i = 1; i < lit; i++){
          const a = s.path[i - 1], b = s.path[i];
          const fw = (fog(a) + fog(b)) / 2, dep = (pd[a] + pd[b]) / 2;
          ctx.strokeStyle = pathInk;
          ctx.globalAlpha = alive * fw * (dark ? 0.9 : 1);
          ctx.lineWidth = (dark ? 1.5 : 2.0) * dep;
          ctx.shadowColor = s.hue; ctx.shadowBlur = 11 * dep;
          ctx.beginPath(); ctx.moveTo(px[a], py[a]); ctx.lineTo(px[b], py[b]); ctx.stroke();
        }
        ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        if (lit > 0 && lit < s.path.length){
          const h = s.path[lit - 1];
          ctx.fillStyle = pathInk; ctx.shadowColor = s.hue; ctx.shadowBlur = 16;
          ctx.globalAlpha = alive * fog(h);
          ctx.beginPath(); ctx.arc(px[h], py[h], 2.6 * pd[h], 0, 6.2832); ctx.fill();
          ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        }
      }

      const ring = (idx, col, r) => {
        ctx.globalAlpha = alive * 0.9 * fog(idx);
        ctx.strokeStyle = col; ctx.lineWidth = 1.2 * pd[idx];
        ctx.shadowColor = col; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(px[idx], py[idx], r * pd[idx], 0, 6.2832); ctx.stroke();
        ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      };
      ring(s.source, s.hue, 7 + Math.sin((this.clock + s.slot * 400) / 240) * 1.5);
      if (s.phase !== "sweep") ring(s.target, matchInk, 8.5);
    }

    /* ---- scan plane: a slow sweep through the volume that ignites what it
       passes, so the cloud reads as something being read ---- */
    const scanZ = Math.sin(now / 5200) * R * 0.95;

    /* ---- hubs and sub-hubs as lit spheres, far to near ---- */
    for (const i of order){
      const nd = g.nodes[i];
      if (nd.kind === "leaf" || nd.kind === "core") continue;
      const col = CLUSTERS[nd.cluster][1];
      const fw = fog(i), dep = pd[i];
      const r = Math.max(0.85, nd.r * (nd.kind === "hub" ? 0.42 : 0.37) * Math.pow(dep, 1.4));
      if (nd.kind === "hub"){
        // Only the nearest hubs carry any halo at all, and it is a soft
        // brightening of the surrounding field rather than a lamp.
        if (fw > 0.82) this.stamp(bloom, this.glowSprite(col, dark), px[i], py[i], r * 2.4, (fw - 0.82) * 0.28);
        const flash = Math.max(0, 1 - Math.abs(pz[i] - scanZ) / (R * 0.08));
        if (flash > 0.02) this.stamp(bloom, this.glowSprite(col, dark), px[i], py[i], r * 3.2, flash * 0.1);
        ctx.globalAlpha = 0.3 + fw * 0.6;
        ctx.drawImage(this.dotSprite(col, dark), px[i] - r * 2.7, py[i] - r * 2.7, r * 5.4, r * 5.4);
        ctx.globalAlpha = 0.45 + fw * 0.45;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(px[i], py[i], r, 0, 6.2832); ctx.fill();
        if (fw > 0.86){
          ctx.globalAlpha = (fw - 0.86) * 2;
          ctx.fillStyle = "rgba(255,255,255,.4)";
          ctx.beginPath(); ctx.arc(px[i] - r * 0.26, py[i] - r * 0.28, r * 0.38, 0, 6.2832); ctx.fill();
        }
      } else {
        // A sub-hub is a bead too, a size up from the dots around it.
        ctx.globalAlpha = 0.25 + fw * 0.7;
        ctx.drawImage(this.dotSprite(col, dark), px[i] - r * 2.3, py[i] - r * 2.3, r * 4.6, r * 4.6);
      }
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;

    /* ---- leader-line labels on the front hub of each cluster ---- */
    ctx.globalCompositeOperation = "source-over";
    ctx.font = "500 10px 'IBM Plex Mono', ui-monospace, monospace";
    ctx.textBaseline = "middle";
    for (let ci = 0; ci < CLUSTERS.length; ci++){
      const hubs = g.hubs.filter(h => g.nodes[h].cluster === ci);
      if (!hubs.length) continue;
      let i = hubs[0];
      for (const h of hubs) if (pz[h] > pz[i]) i = h;
      const f = fog(i);
      if (f < 0.66) continue;
      const col = CLUSTERS[ci][1], a = Math.min(1, (f - 0.66) / 0.26);
      const right = px[i] < cx;
      const lx = px[i] + (right ? 15 : -15), ly = py[i] - 13;
      ctx.globalAlpha = a * 0.45;
      ctx.strokeStyle = col; ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(px[i], py[i]); ctx.lineTo(lx, ly); ctx.lineTo(lx + (right ? 24 : -24), ly);
      ctx.stroke();
      ctx.globalAlpha = a * 0.92;
      ctx.textAlign = right ? "left" : "right";
      ctx.fillStyle = dark ? "rgba(238,247,255,.94)" : "rgba(20,22,28,.92)";
      ctx.fillText(CLUSTERS[ci][0].toUpperCase(), lx + (right ? 29 : -29), ly);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "left";

    // the bloom bed, scaled back over the scene (dark themes only — on paper the
    // stamps already landed source-over)
    if (!bloom.light){
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.34;
      ctx.drawImage(bloom.cv, 0, 0, box.width, box.height);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
    this._cost = this._cost * 0.88 + (performance.now() - tStart) * 0.12;

    // vignette: pulls the eye to the centre of the cloud the way a long lens would
    const vig = ctx.createRadialGradient(cx, cy, Math.min(box.width, box.height) * 0.28,
                                         cx, cy, Math.max(box.width, box.height) * 0.78);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, dark ? "rgba(0,0,0,.5)" : "rgba(24,28,34,.16)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, box.width, box.height);
  }

  /* Orbit and zoom. Pointer state lives on the instance, not in React state,
     so dragging never triggers a re-render. */
  bindGraphInput(cv){
    if (cv._pulseBound) return;
    cv._pulseBound = true;
    const cam = this.cam || (this.cam = {yaw:0, pitch:0.42, zoom:1, vy:0, vp:0, drag:false, spin:0});
    let lx = 0, ly = 0, id = null;
    cv.style.cursor = "grab";
    cv.style.touchAction = "none";
    cv.addEventListener("pointerdown", (e) => {
      id = e.pointerId; cam.drag = true; lx = e.clientX; ly = e.clientY;
      cam.vy = 0; cam.vp = 0;
      cv.style.cursor = "grabbing";
      try { cv.setPointerCapture(id); } catch (err) {}
    });
    cv.addEventListener("pointermove", (e) => {
      if (!cam.drag || e.pointerId !== id) return;
      const dx = e.clientX - lx, dy = e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      cam.yaw += dx * 0.006;
      cam.pitch += dy * 0.006;
      cam.vy = dx * 0.0016; cam.vp = dy * 0.0016;
    });
    const release = (e) => {
      if (id !== null && e && e.pointerId !== id) return;
      cam.drag = false; id = null; cv.style.cursor = "grab";
    };
    cv.addEventListener("pointerup", release);
    cv.addEventListener("pointercancel", release);
    cv.addEventListener("wheel", (e) => {
      e.preventDefault();
      const k = Math.pow(0.9988, e.deltaY);
      cam.zoom = Math.max(0.45, Math.min(6, cam.zoom * k));
    }, {passive:false});
    cv.addEventListener("dblclick", () => {
      cam.yaw = 0; cam.pitch = 0.42; cam.zoom = 1; cam.vy = 0; cam.vp = 0; cam.spin = 0;
    });
  }

  refreshStats(){
    if (!this.searches) return;
    const now = Math.floor((this.clock || 0) / 1000);
    if (now === this._lastStat) return;
    this._lastStat = now;
    try { this.setState({gTick: now}); } catch (e) {}
  }

  /* The brief is a two-question interview: you say the job, it asks what to
     cover and when it should land, then turns the answers into tasks. */
  sendBrief(){
    const text = (this.state.briefDraft || "").trim();
    if (!text) return;
    this.setState(prev => {
      const thread = (prev.briefThread || []).slice();
      const asked = thread.filter(m => m.kind === "card").length;
      if (!thread.length) thread.push({kind:"msg", role:"agent", text:"Good to meet you. What is the main thing you want help with?"});
      thread.push({kind:"msg", role:"you", text});
      if (asked < BRIEF_QUESTIONS.length){
        thread.push({kind:"msg", role:"agent",
          text: asked === 0
            ? "\u201c" + text + "\u201d. I can do that. First, what should it cover?"
            : "Noted. One more: when should it land?"});
        thread.push({kind:"card", q:asked, done:false});
      } else {
        thread.push({kind:"msg", role:"agent", text:"Added. Train me and I will draft my own instructions from the demo records."});
      }
      return {briefThread:thread, briefDraft:""};
    });
  }
  pickBrief(qi, label){
    this.setState(prev => {
      const picks = Object.assign({}, prev.briefPicks || {});
      const list = (picks[qi] || []).slice();
      const at = list.indexOf(label);
      if (at > -1) list.splice(at, 1); else list.push(label);
      picks[qi] = list;
      return {briefPicks:picks};
    });
  }
  confirmBrief(qi){
    this.setState(prev => {
      const picks = (prev.briefPicks || {})[qi] || [];
      const thread = prev.briefThread.map(m => m.kind === "card" && m.q === qi ? Object.assign({}, m, {done:true}) : m);
      const spec = Object.assign({}, prev.agentSpec);
      const tasks = (spec.tasks || []).slice();
      if (qi === 0 && picks.length) tasks.push({title:"What it covers", meta:"Covers " + picks.join(", ").toLowerCase()});
      if (qi === 1 && picks.length){
        if (tasks.length) tasks[tasks.length - 1] = Object.assign({}, tasks[tasks.length - 1], {meta: tasks[tasks.length - 1].meta + " · " + picks[0].toLowerCase()});
        else tasks.push({title:"Scheduled run", meta:picks[0].toLowerCase()});
      }
      spec.tasks = tasks;
      if (qi + 1 < BRIEF_QUESTIONS.length){
        thread.push({kind:"msg", role:"agent", text:"Got it. When should it land?"});
        thread.push({kind:"card", q:qi + 1, done:false});
      } else {
        thread.push({kind:"msg", role:"agent", text:"That is enough to work from. Train me and I will draft my own instructions from the demo records."});
      }
      return {briefThread:thread, agentSpec:spec};
    });
  }
  /* Tuning by prompt: the change is described in words and lands on the pinned
     prompt, so the agent's behaviour and its prompt never drift apart. */
  /* Shared by the picker, drag-and-drop and paste — the file dialog can be
     blocked in an embedded frame, so there is always another way in. */
  readBgFile(f){
    if (!f || !/^image\//.test(f.type || "")) return;
    const fr = new FileReader();
    fr.onload = () => this.setState(p => {
      const list = (p.bgUploads || []).concat([fr.result]);
      return {bgUploads:list, bgCat:"Your photos", bgGalleryOpen:true,
        homeBg:"up" + (list.length - 1),
        homeBgCss:"background:url(" + fr.result + ") center/cover"};
    });
    fr.readAsDataURL(f);
  }
  systemPrompt(st){
    const s = st || this.state;
    if (s.sysPrompt !== undefined && s.sysPrompt !== null) return s.sysPrompt;
    return "You are " + (s.agentSpec.name || "this agent") + " in the Rathmines Glass workspace.\n"
      + "Voice: " + s.agentSpec.personality.toLowerCase() + ". " + s.agentSpec.answer.toLowerCase() + ".\n"
      + "You read customers, enquiries, jobs, visits, quotations and orders from the demo records.\n"
      + "This business says customer, job and measure-up. Money is in euro.\n"
      + "Propose anything with an effect and wait for a yes. Nothing is sent or dispatched without approval.";
  }
  sendTune(){
    const text = (this.state.tuneDraft || "").trim();
    if (!text) return;
    this.setState(prev => ({
      tuneDraft:"",
      tuneThread: (prev.tuneThread || []).concat([
        {role:"you", text},
        {role:"agent", text:"Added to my instructions. This demo keeps it for the session."}
      ]),
      sysPrompt: this.systemPrompt(prev) + "\n" + text
    }));
  }

  startTraining(){
    clearInterval(this._trainTimer);
    this.setState({training:true, trained:false, trainPhase:0});
    this._trainTimer = setInterval(() => {
      this.setState(prev => {
        const next = (prev.trainPhase || 0) + 1;
        if (next >= TRAIN_PHASES.length){
          clearInterval(this._trainTimer);
          return {trainPhase:TRAIN_PHASES.length, training:false, trained:true};
        }
        return {trainPhase:next};
      });
    }, 1150);
  }

  openPalette(){
    this._palOpenedAt = Date.now();
    this.setState({paletteOpen:true, showNotifs:false, query:"", palSel:0, palScope:"All"});
  }

  componentDidMount(){
    registerRouter((page, extra) => this.go(page, extra));
    sweepDeadlines();
    this._unsub = subscribe(() => this.forceUpdate());
    // Keeps Home's greeting right as the day moves on.
    this._clockTimer = setInterval(() => { if (this.state.page === "Home") this.forceUpdate(); }, 60000);
    // One frame source, fed by rAF where it runs and by a timer where it does not
    // Warm the graph up in idle time: by the time the Ontology tab is opened the
    // nodes, edges and adjacency already exist, so the first frame paints.
    const warm = () => { if (!this.graph){ this.graph = buildGraph(); this.planSearch(); } };
    if (typeof requestIdleCallback === "function") requestIdleCallback(warm, {timeout:2500});
    else this._warmTimer = setTimeout(warm, 1200);

    // (throttled or hidden frames), so the graph is never left unpainted.
    let last = performance.now();
    this._frame = () => this.graphFrame();
    const loop = () => {
      const onGraph = this.state.page === "Records" && this.state.recSection === "ontology";
      if (onGraph){ this._raf = requestAnimationFrame(loop); this._frame(); }
      else { this._raf = null; this.canvas = null; }
    };
    this._startLoop = (force) => {
      if (force) { cancelAnimationFrame(this._raf); this._raf = null; }
      if (!this._raf) this._raf = requestAnimationFrame(loop);
    };
    // A watchdog, not just a poll: a stale _raf handle from a previous mount
    // used to leave the loop permanently unscheduled, so restart when the
    // ontology is open and no frame has landed for a while.
    this._fallback = setInterval(() => {
      if (this.state.page !== "Records" || this.state.recSection !== "ontology") return;
      const stale = !this._beat || performance.now() - this._beat > 600;
      this._startLoop(stale);
    }, 250);
    this._startLoop(true);
    this._resize = () => this.setState({w: window.innerWidth});
    window.addEventListener("resize", this._resize);
    this._key = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"){
        e.preventDefault();
        if (this.state.paletteOpen) this.setState({paletteOpen:false, query:"", palSel:0}); else this.openPalette();
      }
      if (e.key === "Escape") this.setState({paletteOpen:false, showNotifs:false});
    };
    window.addEventListener("keydown", this._key);
    this._paste = (e) => {
      if (!this.state.bgGalleryOpen) return;
      const items = (e.clipboardData && e.clipboardData.items) || [];
      for (let i = 0; i < items.length; i++){
        if (items[i].type && items[i].type.indexOf("image") === 0){ this.readBgFile(items[i].getAsFile()); break; }
      }
    };
    window.addEventListener("paste", this._paste);
  }
  componentWillUnmount(){ if (this._unsub) this._unsub(); window.removeEventListener("paste", this._paste); window.removeEventListener("resize", this._resize); window.removeEventListener("keydown", this._key); clearInterval(this._t); clearInterval(this._clockTimer); cancelAnimationFrame(this._raf); clearInterval(this._fallback); }

  ask(q){
    const a = pickAnswer(q);
    const words = a.text.split(" ").length;
    const thread = this.state.thread.concat([
      {role:"user", text:q},
      {role:"helios", full:a.text, words, tool:a.tool, effect:a.effect, cols:a.cols, rows:a.rows, actions:a.actions}
    ]);
    this.setState({thread, draft:"", query:"", paletteOpen:false, page:"Home", open:null});
  }

  hover(key, label, hint, e){
    const r = e && e.currentTarget ? e.currentTarget.getBoundingClientRect() : null;
    this.setState(prev => ({hovered:key, hoverLabel:label, hoverHint:hint,
      hoverTop: r ? Math.round(r.top + r.height / 2) : prev.hoverTop}));
  }
  unhover(key){ this.setState(prev => (prev.hovered === key ? {hovered:null} : null)); }

  /* Approvals is a rail item of its own but lives on the Agents page, so it
     routes as Agents with the approvals tab open. extra is merged into the
     same update (a Records or Work tab, say). */
  go(page, extra){
    const st = this.state;
    const route = (p, tab) => p === "Agents" && tab === "approvals" ? "Approvals" : p;
    const order = NAV.flat.map(n => n.page).concat(["Settings"]);
    const from = order.indexOf(route(st.page, st.agentsTab)), to = order.indexOf(page);
    if (from > -1 && to > -1 && from !== to) this.setState(p => ({navDir: to > from ? 1 : -1, navSeq:(p.navSeq || 0) + 1}));
    const tab = page === "Approvals" ? {agentsTab:"approvals"} : page === "Agents" ? {agentsTab:"agents"} : {};
    // Home pressed while a chat is open on Home starts a new chat. Coming back from another page keeps the chat.
    const fresh = page === "Home" && st.page === "Home" && st.thread.length ? {thread:[], typed:0, draft:""} : {};
    if (fresh.thread) clearInterval(this._t);
    this.setState(Object.assign({page: page === "Approvals" ? "Agents" : page, open:null, showNotifs:false, filterMenuOpen:false}, tab, fresh, extra || {}));
  }
  toggleIn(key, value){
    this.setState(prev => {
      const list = prev[key].slice(), i = list.indexOf(value);
      if (i > -1) list.splice(i, 1); else list.push(value);
      return {[key]: list};
    });
  }
  setSpec(patch){ this.setState(prev => ({agentSpec: Object.assign({}, prev.agentSpec, patch)})); }
  toggleSpecList(key, value){
    this.setState(prev => {
      const list = prev.agentSpec[key].slice(), i = list.indexOf(value);
      if (i > -1) list.splice(i, 1); else list.push(value);
      return {agentSpec: Object.assign({}, prev.agentSpec, {[key]: list})};
    });
  }
  askMini(q){
    const a = pickAnswer(q);
    this.setState(prev => ({
      miniThread: prev.miniThread.concat([{role:"user", text:q}, {role:"helios", text:a.text, answer:a}]),
      miniDraft: ""
    }));
  }
  addCustom(){
    this.setState(prev => {
      const name = prev.customFilter.trim();
      if (!name) return {customFilter:""};
      // A name that already exists opens that dashboard instead of making a twin.
      const low = name.toLowerCase();
      const known = ASPECT_DEFS.find(a => a.id === low || a.label.toLowerCase() === low);
      if (known || low === "overview") return {customFilter:"", aspect: known ? known.id : "overview", filterMenuOpen:false};
      const had = prev.extraFilters.find(x => x.toLowerCase() === low);
      if (had) return {customFilter:"", aspect:had, filterMenuOpen:false};
      return {extraFilters: prev.extraFilters.concat([name]), customFilter:"", aspect:name, filterMenuOpen:false};
    });
  }
  /* Agents answer from the live records and only ever propose. */
  sendToAgent(q){
    const id = this.state.agentId;
    const a = pickAnswer(q);
    this.setState(prev => {
      const extra = (prev.agentExtra[id] || []).concat([
        {kind:"user", text:q},
        {kind:"agent", text:a.text + " Nothing changes a record or reaches a customer without your approval."}
      ]);
      return {agentExtra: Object.assign({}, prev.agentExtra, {[id]: extra}), agentDraft:""};
    });
  }

  /* One graph frame. Safe to call from anywhere: it no-ops unless the ontology
     is on screen, and it builds the graph on first need. */
  graphFrame(){
    if (document.hidden) return;
    const t = performance.now();
    const dt = Math.min(48, t - (this._lastFrame || t - 16));
    if (dt < 8) return;
    this._lastFrame = t;
    // The canvas mounts and unmounts with the tab, and a ref on a plain element
    // is not wired by the template compiler, so resolve it from the DOM. Its
    // presence — not component state — is what says the ontology is on screen.
    if (!this.canvas || !this.canvas.isConnected){
      this.canvas = document.querySelector("canvas[data-onto-graph]");
    }
    if (!this.canvas || !this.canvas.isConnected){ this.canvas = null; return; }
    if (!this.graph) this.graph = buildGraph();
    if (!this.searches){
      try { this.planSearch(); } catch (e) { this.searches = []; }
    }
    this.bindGraphInput(this.canvas);
    this.advance(dt);
    this.drawGraph();
    this.refreshStats();
    this._beat = performance.now();
  }

  renderVals(){
    /* The graph is driven per instance from render, not from a closure created
       in componentDidMount: the runtime can render an instance that never ran
       mount, and a rAF scheduled from that realm never fires. A timer owned by
       whichever instance is actually showing the ontology always does. */
    if (!this._gTimer){
      const tick = () => {
        const t0 = performance.now();
        try { this.graphFrame(); } catch (e) { /* one bad frame must not stop the rest */ }
        const cost = performance.now() - t0;
        this._gTimer = setTimeout(tick, Math.max(16, Math.min(60, cost * 1.2)));
      };
      this._gTimer = setTimeout(tick, 16);
      setTimeout(() => {
        if (!this.graph){ try { this.graph = buildGraph(); } catch (e) {} }
        if (this.graph && !this._legendCounts){
          const c = new Array(CLUSTERS.length).fill(0);
          for (const nd of this.graph.nodes) if (nd.kind !== "core" && nd.cluster >= 0) c[nd.cluster]++;
          this._legendCounts = c;
        }
      }, 450);
    }
    const st = this.state, page = st.page;
    // Morning brief: an item is handled in the brief, or through the inbox item or approval it is tied to.
    const briefOpen = BRIEF.needs.filter(n => !(st.briefingDone[n.id] || (n.sync
      && ((n.sync.inbox && st.resolved[n.sync.inbox]) || (n.sync.approval && st.approved[n.sync.approval]))))).length;

    // Equal grid columns (width:max-content + 1fr) let a single thumb glide by
    // translateX(index * 100%) — no measurement, and identical motion everywhere.
    const railStyle = (active) => "position:relative;width:" + (st.railOpen ? "100%" : "44px") + ";height:42px;flex:none;display:flex;align-items:center;"
      + (st.railOpen ? "gap:13px;justify-content:flex-start;padding:0 14px;font-size:14px;" : "gap:0;justify-content:center;")
      + "border:0;border-radius:14px;cursor:pointer;overflow:visible;"
      + "transition:background .42s var(--ease),color .35s var(--ease),box-shadow .42s var(--ease),transform .3s cubic-bezier(.16,1.4,.3,1);"
      + (active ? "background:none;color:var(--rail-active-ink,var(--accent))"
                : "background:none;color:var(--mid)");
    // Hover: the icon springs up to 1.3× with a small lift.
    const glyphStyle = (active, hovered) => "position:relative;z-index:1;flex:none;overflow:visible;"
      + "transition:transform .6s cubic-bezier(.2,1.6,.35,1),opacity .22s var(--ease);"
      + "transform:" + (hovered && !active ? "scale(1.3)" : active ? "scale(1.08)" : "none");
    const labelStyle = (shown, top) => "position:fixed;left:46px;top:" + top + "px;z-index:90;display:flex;align-items:center;gap:9px;padding:9px 15px;border-radius:var(--r-sm,10px);"
      + "background:var(--tooltip);border:1px solid var(--border);box-shadow:0 16px 38px rgba(0,0,0,.4);"
      + "font-size:13px;font-weight:500;color:var(--tooltip-ink);white-space:nowrap;pointer-events:none;"
      + "transform-origin:left center;opacity:1;transform:translate(0,-50%) scale(1);"
      + "transition:opacity .2s ease,transform .38s cubic-bezier(.16,1.5,.3,1),visibility .2s;"
      + (shown ? "visibility:visible" : "visibility:hidden;opacity:0;transform:translate(-12px,-50%) scale(.92)")

    // Open rail shows labels inline; collapsed rail shows them as the hover pill — never both.
    // Narrow windows (phones, split screens) get the slim rail so pages keep their width.
    const railOpen = st.railOpen && st.w >= 820;
    // Collapsed: the label leaves the flex row entirely — otherwise its gap decentres the icon.
    const inlineStyle = (hov, act) => railOpen
      ? "flex:1;min-width:0;font-size:13px;text-align:left;white-space:nowrap;overflow:hidden;opacity:1;"
        + "font-weight:" + (act ? "600" : "500") + ";"
        + "transform:translateX(" + (hov && !act ? "3px" : "0") + ");"
        + "transition:transform .5s cubic-bezier(.22,1.2,.36,1),font-weight .2s var(--ease)"
      : "display:none";

    const workSec = WORK_SECTIONS.find(s => s.id === st.workSection) || WORK_SECTIONS[0];
    const workView = st.workViews[workSec.id] || workSec.views[0];
    const data = getState().data;
    const waiting = approvals(data);
    const openTaskList = openTasks(data);
    const openEnquiries = data.enquiries.filter(e => e.status === "new" || e.status === "callback");

    /* ---- records: contacts, files, ontology ---- */
    const recAdded = st.addedRecords.find(r => r.id === st.recSection) || null;
    const recSec = REC_SECTIONS.find(s => s.id === st.recSection) || recAdded || REC_SECTIONS[0];
    const treeOpen = st.treeOpen;
    const expanded = st.treeExpanded;
    const activeFile = FILE_TREE.find(r => r.id === st.treeFile) || FILE_TREE.find(r => r.type === "file");
    const fileQ = st.treeQuery.trim().toLowerCase();
    const fileHits = fileQ
      ? FILE_TREE.filter(r => r.type === "file" && (r.name + " " + (r.body || []).join(" ")).toLowerCase().indexOf(fileQ) > -1).length
      : 0;
    const treeRows = FILE_TREE.filter(r => r.type === "folder" || expanded[r.parent] !== false).map(r => {
      if (r.type === "folder"){
        return {isFolder:true, isFile:false, name:r.name, pad:"9px",
          count: String(FILE_TREE.filter(x => x.parent === r.id).length),
          rot: expanded[r.id] === false ? "0deg" : "90deg",
          toggle: () => this.setState(prev => ({treeExpanded: Object.assign({}, prev.treeExpanded,
            {[r.id]: prev.treeExpanded[r.id] === false})}))};
      }
      const on = activeFile && r.id === activeFile.id;
      const dim = fileQ && (r.name + " " + (r.body || []).join(" ")).toLowerCase().indexOf(fileQ) < 0;
      return {isFolder:false, isFile:true, name:r.name, indexed:r.indexed,
        fileStyle: "width:100%;display:flex;align-items:center;gap:8px;padding:7px 9px 7px 26px;border:0;border-radius:8px;"
          + "cursor:pointer;font-size:12px;text-align:left;transition:background .18s var(--ease),color .18s var(--ease);"
          + (on ? "background:var(--accent-faint);color:var(--ink)"
                : dim ? "background:none;color:var(--faint)" : "background:none;color:var(--body)"),
        pick: () => this.setState({treeFile:r.id})};
    });

    const ontoKind = {entity:["var(--accent)", INK], ledger:["var(--neutral)", BODY],
      module:["#9fd6f0", INK], predicate:["transparent", DIM]};
    const ontoSel = ONTO_NODES.find(n => n[0] === st.ontoNode) || ONTO_NODES[0];

    const fileCount = FILE_TREE.filter(r => r.type === "file").length;
    const recModel = {
      isContacts: page === "Records" && recSec.id === "contacts",
      isFiles: page === "Records" && recSec.id === "files",
      isOntology: page === "Records" && recSec.id === "ontology",
      isData: page === "Records" && recSec.id === "data",
      isCustom: page === "Records" && !!recAdded,
      custom: recAdded,
      removeCustom: () => this.setState(prev => ({recSection:"ontology", addedRecords: prev.addedRecords.filter(r => r.id !== prev.recSection)})),
      openNew: () => this.setState({newRecOpen:true, newRecName:"", newRecTemplate:"Field sheet"}),
      // On Files the hero field is the in-file search, so there is only one search box on the page.
      askPlaceholder: "Search inside every document",
      ask: st.treeQuery,
      asking: fileQ.length > 0,
      setAsk: (e) => this.setState({treeQuery:e.target.value}),
      clearAsk: () => this.setState({treeQuery:""}),
      askAnswer: fileHits ? fileHits + " of " + fileCount + " documents contain that" : "No document contains that",
      askSuggestions: ["RG-1042","survey","deposit","certificate"].map(s => ({label:s, use: () => this.setState({treeQuery:s})}))
    };

    const treeModel = {
      open: treeOpen, closed: !treeOpen, rows: treeRows,
      toggle: () => this.setState(prev => ({treeOpen: !prev.treeOpen})),
      query: st.treeQuery,
      setQuery: (e) => this.setState({treeQuery:e.target.value}),
      searching: fileQ.length > 0,
      hits: fileQ ? fileHits + " MATCHING" : "",
      meta: activeFile ? (activeFile.indexed ? "INDEXED" : "NOT INDEXED") : "",
      path: activeFile ? activeFile.path : "",
      fileTitle: activeFile ? activeFile.title : "",
      facts: activeFile ? activeFile.facts.map(k => ({k:k[0], v:k[1]})) : [],
      body: activeFile ? activeFile.body : []
    };

    /* ---- admin ---- */
    const adminCard = ADMIN_CARDS.find(c => c.id === st.adminOpen) || ADMIN_CARDS[0];
    const badgeTint = (kind) => kind === "bad" ? "background:var(--bad-soft);color:" + RED
      : kind === "warn" ? "background:var(--warn-soft);color:" + AMBER
      : "background:var(--chip);color:" + BODY;
    const adminRows = (card) => (card.rows || []).map((r, i) => {
      const key = card.id + ":" + i;
      const isToggle = r.length > 2;
      const on = st.adminFlags[key] !== undefined ? st.adminFlags[key] : r[2] === true;
      return {label:r[0], note:r[1] || "", hasNote: !!r[1] && isToggle,
        isValue: !isToggle && !!r[1], value:r[1] || "",
        isToggle,
        trackBg: on ? "var(--accent)" : "var(--track)",
        knobLeft: on ? "19px" : "3px",
        knobBg: on ? "var(--on-accent)" : DIM,
        toggle: () => this.setState(p => ({adminFlags: Object.assign({}, p.adminFlags, {[key]: !on})}))};
    });

    const roster = PEOPLE.concat(st.peopleExtra || []);
    const statusTint = {active:[GREEN,"var(--ok-soft)"], external:["#f0c04b","var(--warn-soft)"], inactive:[DIM,"var(--track)"], suspended:[RED,"var(--bad-soft)"]};
    const peopleModel = {
      total: roster.length,
      active: roster.filter(p => p[4] === "active").length,
      external: roster.filter(p => p[4] === "external").length,
      suspended: roster.filter((p, i) => (st.peopleSuspended || {})[p[2]]).length,
      addOpen: !!st.peopleAddOpen,
      toggleAdd: () => this.setState(p => ({peopleAddOpen: !p.peopleAddOpen, peopleForm: {name:"", email:"", role:"Standard"}})),
      form: st.peopleForm || {name:"", email:"", role:"Standard"},
      setName: (e) => this.setState(p => ({peopleForm: Object.assign({}, p.peopleForm, {name:e.target.value})})),
      setEmail: (e) => this.setState(p => ({peopleForm: Object.assign({}, p.peopleForm, {email:e.target.value})})),
      /* Custom account types live alongside the four built-ins. */
      roleChoices: ROLE_LEVELS.concat((st.customRoles || []).map(r => r.name)).map(r => ({label:r,
        style: "height:28px;padding:0 12px;border-radius:var(--r-ctl,9px);font-size:11.5px;cursor:pointer;border:1px solid var(--border);"
          + ((st.peopleForm || {}).role === r ? "background:var(--pill-bg);color:var(--pill-ink);box-shadow:0 2px 5px rgba(0,0,0,.34),0 6px 16px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.5);" : "background:var(--surface-2);color:var(--body)"),
        pick: () => this.setState(p => ({peopleForm: Object.assign({}, p.peopleForm, {role:r})}))})),
      newRoleOpen: !!st.roleBuilderOpen,
      openNewRole: () => this.setState({roleBuilderOpen:true,
        roleDraft:{name:"", scope:"All records", grants:{view:true}}}),
      closeNewRole: () => this.setState({roleBuilderOpen:false}),
      roleDraft: st.roleDraft || {name:"", scope:"All records", grants:{view:true}},
      setRoleName: (e) => this.setState(p => ({roleDraft: Object.assign({}, p.roleDraft, {name:e.target.value})})),
      roleScopes: ROLE_SCOPES.map(sc => ({label:sc,
        style: "height:28px;padding:0 12px;border-radius:var(--r-ctl,9px);font-size:11.5px;cursor:pointer;border:1px solid var(--border);"
          + (((st.roleDraft || {}).scope || "All records") === sc
              ? "background:var(--accent);border-color:var(--accent);color:var(--on-accent)"
              : "background:var(--surface-2);color:var(--body)"),
        pick: () => this.setState(p => ({roleDraft: Object.assign({}, p.roleDraft, {scope:sc})}))})),
      roleGrants: GRANT_DEFS.map(g => {
        const on = !!(((st.roleDraft || {}).grants) || {})[g[0]];
        return {label:g[1], meta:g[2],
          style: "display:flex;align-items:center;gap:10px;width:100%;padding:9px 11px;border-radius:var(--r-md,12px);cursor:pointer;text-align:left;"
            + "transition:background .18s var(--ease),border-color .18s var(--ease);"
            + (on ? "background:var(--accent-faint);border:1px solid var(--accent-line)"
                  : "background:var(--surface-2);border:1px solid var(--border)"),
          boxStyle: "width:16px;height:16px;flex:none;border-radius:5px;display:flex;align-items:center;justify-content:center;"
            + (on ? "background:var(--accent-fill,var(--accent));color:var(--on-accent);box-shadow:var(--accent-glow,none)" : "background:var(--track);color:transparent"),
          on,
          toggle: () => this.setState(p => {
            const gr = Object.assign({}, (p.roleDraft || {}).grants);
            if (gr[g[0]]) delete gr[g[0]]; else gr[g[0]] = true;
            return {roleDraft: Object.assign({}, p.roleDraft, {grants:gr})};
          })};
      }),
      grantCount: String(Object.keys(((st.roleDraft || {}).grants) || {}).length) + " of " + GRANT_DEFS.length + " granted",
      canSaveRole: !!(((st.roleDraft || {}).name) || "").trim(),
      saveRole: () => {
        const d = st.roleDraft || {};
        if (!(d.name || "").trim()) return;
        this.setState(p => ({
          customRoles: (p.customRoles || []).concat([{name:d.name.trim(), scope:d.scope, grants:d.grants || {}}]),
          roleBuilderOpen:false,
          peopleForm: Object.assign({}, p.peopleForm, {role:d.name.trim()})
        }));
      },
      customRoles: (st.customRoles || []).map((r, i) => ({
        name:r.name, scope:r.scope,
        grants: Object.keys(r.grants || {}).length + " grants",
        remove: () => this.setState(p => ({customRoles: (p.customRoles || []).filter((_, k) => k !== i)}))
      })),
      hasCustomRoles: (st.customRoles || []).length > 0,
      canAdd: !!((st.peopleForm || {}).name || "").trim() && !!((st.peopleForm || {}).email || "").trim(),
      addAccount: () => {
        const f = st.peopleForm || {};
        if (!f.name || !f.email) return;
        const entry = [f.name, "Added this session", f.email, "Not set", "active", f.role || "Standard", "Not signed in"];
        this.setState(p => ({peopleExtra: (p.peopleExtra || []).concat([entry]), peopleAddOpen:false, peopleForm:{name:"",email:"",role:"Standard"}}));
      },
      rows: roster.map((p, i) => {
        const key = p[2], suspended = !!(st.peopleSuspended || {})[key];
        const status = suspended ? "suspended" : p[4];
        const t = statusTint[status] || statusTint.active;
        const role = (st.peopleRole || {})[key] || p[5];
        const perms = Object.assign({}, DEFAULT_PERMS[role], (st.peoplePerm || {})[key]);
        const expanded = st.peopleExpanded === key;
        const initials = p[0].split(" ").map(w => w[0]).slice(0,2).join("").toUpperCase();
        return {
          key, name:p[0], jobTitle:p[1], email:p[2], location:p[3], lastActive:p[6], initials,
          statusLabel: suspended ? "Suspended" : status.charAt(0).toUpperCase() + status.slice(1),
          statusStyle: "flex:none;padding:3px 9px;border-radius:var(--chip-r,6px);font-size:10.5px;font-weight:500;background:" + t[1] + ";color:" + t[0],
          role,
          cycleRole: () => {
            const idx = ROLE_LEVELS.indexOf(role);
            const next = ROLE_LEVELS[(idx + 1) % ROLE_LEVELS.length];
            this.setState(p2 => ({peopleRole: Object.assign({}, p2.peopleRole, {[key]:next}),
              peoplePerm: Object.assign({}, p2.peoplePerm, {[key]: DEFAULT_PERMS[next]})}));
          },
          expanded, chevronStyle: "transition:transform .2s var(--ease);transform:rotate(" + (expanded ? "180deg" : "0deg") + ")",
          toggleExpand: () => this.setState(p2 => ({peopleExpanded: p2.peopleExpanded === key ? null : key})),
          perms: PERM_KEYS.map(pk => ({label:pk[1], on: !!perms[pk[0]],
            trackBg: perms[pk[0]] ? "var(--accent)" : "var(--track)", knobLeft: perms[pk[0]] ? "18px" : "3px", knobBg: perms[pk[0]] ? "var(--on-accent)" : "var(--dim)",
            toggle: () => this.setState(p2 => ({peoplePerm: Object.assign({}, p2.peoplePerm,
              {[key]: Object.assign({}, perms, {[pk[0]]: !perms[pk[0]]})})}))})),
          suspendLabel: suspended ? "Restore access" : "Suspend",
          toggleSuspend: () => this.setState(p2 => ({peopleSuspended: Object.assign({}, p2.peopleSuspended, {[key]: !suspended})}))
        };
      })
    };

    const appearanceModel = {
      groups: ["Dark","Light"].map(g => ({
        label: g,
        cards: THEMES.filter(t => t.group === g).map(t => {
          const on = st.theme === t.id;
          return {label:t.label, on,
            cardStyle: "text-align:left;padding:12px;border-radius:var(--card-r,18px);cursor:pointer;background:var(--chip);"
              + "transition:border-color .2s var(--ease),transform .18s var(--ease);"
              + "border:1.5px solid " + (on ? "var(--accent)" : "var(--chip-border)"),
            mockStyle: "position:relative;height:74px;border-radius:var(--r-md,14px);overflow:hidden;background:" + t.bg + ";border:1px solid rgba(127,127,127,.18)",
            barStyle: "position:absolute;left:0;top:0;bottom:0;width:20%;background:" + t.surface,
            cardMockStyle: "position:absolute;left:26%;top:14%;right:8%;height:34%;border-radius:var(--r-sm,9px);background:" + t.surface,
            dotStyle: "position:absolute;left:31%;top:60%;width:9px;height:9px;border-radius:2px;background:" + t.accent,
            lineStyle: "position:absolute;left:45%;top:62%;right:12%;height:5px;border-radius:2px;background:" + t.ink + ";opacity:.16",
            pick: () => this.setState({theme:t.id})};
        })
      }))
    };

    const adminModel = {
      company: "Rathmines Glass",
      urgent: [],
      panelAnim: "animation:" + ((st.adminTick || 0) ? "panelSwapB" : "panelSwapA")
        + " .46s cubic-bezier(.16,1,.28,1) both",
      groups: ADMIN_GROUPS.filter(grp => !st.adminGroup || grp[0] === st.adminGroup).map(grp => ({
        label: grp[0], cols: grp[1], count: String(ADMIN_CARDS.filter(c => c.group === grp[0]).length),
        thumbStyle: (() => {
          const list = ADMIN_CARDS.filter(c => c.group === grp[0]);
          const at = list.findIndex(c => c.id === adminCard.id);
          const y = at < 0 ? 0 : at * 43;
          return "position:absolute;left:0;right:0;top:0;height:40px;border-radius:var(--r-md,14px);pointer-events:none;"
            + "background:var(--accent-faint);box-shadow:inset 3px 0 0 var(--accent),inset 0 0 0 1px var(--accent-line);"
            + "transform:translateY(" + y + "px);opacity:" + (at < 0 ? "0" : "1")
            + ";transition:transform .42s cubic-bezier(.22,.9,.16,1),opacity .24s var(--ease)";
        })(),
        cards: ADMIN_CARDS.filter(c => c.group === grp[0]).map((c, ci) => {
          const on = c.id === adminCard.id;
          return {
          delay: (ci * 60) + "ms",
          title:c.title, blurb:c.blurb, icon:ADMIN_ICONS[c.icon], tint:c.tint, tags:c.tags,
          hasBadge: !!c.badge, badge: c.badge || "",
          badgeStyle: "flex:none;padding:3px 9px;border-radius:var(--chip-r,6px);font-size:10.5px;font-weight:500;white-space:nowrap;" + badgeTint(c.badgeKind),
          navStyle: "position:relative;z-index:1;display:flex;align-items:center;gap:10px;width:100%;height:40px;padding:0 12px 0 " + (on ? "14px" : "12px")
            + ";border:0;border-radius:var(--r-md,14px);cursor:pointer;font-size:13px;text-align:left;background:none;"
            + "transition:color .22s var(--ease),padding-left .38s cubic-bezier(.22,.9,.16,1);"
            + (on ? "color:var(--ink);font-weight:600" : "color:var(--dim)"),
          navIconWrap: "flex:none;width:26px;height:26px;border-radius:var(--r-sm,9px);display:flex;align-items:center;justify-content:center;color:" + (on ? c.tint : "var(--faint)"),
          navBadgeStyle: "flex:none;padding:2px 7px;border-radius:var(--chip-r,6px);font-size:9.5px;font-weight:500;white-space:nowrap;" + badgeTint(c.badgeKind),
          hasFooter: !!c.footer, footer: c.footer || "", action: c.action || "",
          open: () => this.setState(p => ({adminOpen:c.id, adminTick:((p.adminTick || 0) + 1) % 2}))
        };})
      })),
      panelOpen: !!adminCard,
      close: () => this.setState({adminOpen:null}),
      panel: adminCard ? {
        group: adminCard.group, title: adminCard.title,
        icon: ADMIN_ICONS[adminCard.icon], tint: adminCard.tint, blurb: adminCard.blurb,
        hasHero: !!adminCard.heroText, heroLabel: adminCard.heroLabel || "",
        heroText: adminCard.heroText || "", heroAction: adminCard.heroAction || "",
        listLabel: adminCard.listLabel || "SETTINGS",
        rows: adminRows(adminCard),
        audit: "Changes here are listed under Audit log for this session",
        isPeople: adminCard.id === "people", isIntegrations: adminCard.id === "integrations",
        isAppearance: adminCard.id === "appearance", isVat: adminCard.id === "vat", isReset: adminCard.id === "datamgmt",
        showGenericRows: ["people","integrations","appearance","vat","datamgmt"].indexOf(adminCard.id) < 0 && adminRows(adminCard).length > 0,
        people: adminCard.id === "people" ? peopleModel : null,
        appearance: adminCard.id === "appearance" ? appearanceModel : null
      } : {rows:[]}
    };

    const g = this.graph, live = this.searches || [];
    const PHASE_WORD = {sweep:"expanding", path:"tracing", hold:"matched", fade:"clearing"};
    const graphModel = {
      nodeCount: g ? g.nodes.length.toLocaleString("en-IE") : "0",
      edgeCount: g ? g.edges.length.toLocaleString("en-IE") : "0",
      running: live.filter(s => s.delay <= 0).length + " OF " + live.length,
      queries: live.map((s, i) => {
        const settled = Math.min(s.order.length, Math.floor(s.reveal));
        const pct = s.phase === "sweep"
          ? Math.round(100 * settled / Math.max(1, s.order.length))
          : 100;
        return {hue: s.hue,
          label: "Query " + (i + 1) + " · " + (g ? CLUSTERS[g.nodes[s.source].cluster][0] : ""),
          detail: s.delay > 0 ? "queued"
            : s.phase === "sweep" ? settled + " settled"
            : PHASE_WORD[s.phase] + " · " + Math.max(0, s.path.length - 1) + " hops",
          progress: (s.delay > 0 ? 0 : pct) + "%"};
      }),
      run: () => { if ((st.ontoQuery || "").trim()) this.runOntoQuery(); else this.planSearch(); try { this.setState({gTick: Math.random()}); } catch (e) {} },
      legend: CLUSTERS.map((c, i) => ({label:c[0], bg:c[1],
        count: g ? String((this._legendCounts || (this._legendCounts = (() => {
          const c = new Array(CLUSTERS.length).fill(0);
          for (const nd of g.nodes) if (nd.kind !== "core" && nd.cluster >= 0) c[nd.cluster]++;
          return c; })()))[i]) : "0"}))
    };

    const oq = st.ontoQuery || "", ontoSearchRes = st.ontoResult;
    const ontoSearch = {
      query: oq, hasQuery: oq.length > 0,
      setQuery: (e) => this.setState({ontoQuery:e.target.value}),
      onKey: (e) => { if (e.key === "Enter") this.runOntoQuery(); },
      clear: () => this.clearOntoQuery(),
      hasResult: !!ontoSearchRes, resultEmpty: !!(ontoSearchRes && ontoSearchRes.empty),
      resultFound: !!(ontoSearchRes && !ontoSearchRes.empty && ontoSearchRes.mode === "path" && ontoSearchRes.found),
      resultNoPath: !!(ontoSearchRes && !ontoSearchRes.empty && ontoSearchRes.mode === "path" && !ontoSearchRes.found),
      resultFan: !!(ontoSearchRes && !ontoSearchRes.empty && ontoSearchRes.mode === "fan"),
      fromLabel: ontoSearchRes ? ontoSearchRes.from : "", toLabel: ontoSearchRes ? ontoSearchRes.to : "",
      hopsLabel: ontoSearchRes && ontoSearchRes.hops != null ? ontoSearchRes.hops + " hop" + (ontoSearchRes.hops === 1 ? "" : "s") + " between records" : "",
      connectedLabel: ontoSearchRes && ontoSearchRes.connected
        ? (ontoSearchRes.connected.length ? "Also connected to " + ontoSearchRes.connected.join(", ") : "No other clusters reached this time. Try again.")
        : ""
    };

    const ontoModel = {
      edges: ONTO_EDGES.map(e => {
        const near = ontoSel && (Math.abs(e[0] - ontoSel[2]) < 2 && Math.abs(e[1] - ontoSel[3]) < 2)
          || (Math.abs(e[2] - ontoSel[2]) < 2 && Math.abs(e[3] - ontoSel[3]) < 2);
        return {x1:e[0], y1:e[1], x2:e[2], y2:e[3],
          stroke: near ? "var(--accent-line)" : "var(--border)", width: near ? 1.6 : 1};
      }),
      // Predicates are edge labels, so they render inside the viewBox and scale
      // with the geometry instead of competing with the fixed-width node pills.
      labels: ONTO_NODES.filter(n => n[1] === "predicate").map(n => {
        const w = Math.round(n[0].length * 12.2 + 34);
        return {label:n[0], rx:n[2] - w / 2, ry:n[3] - 18, rw:w,
          stroke: st.ontoNode === n[0] ? "var(--accent-line)" : "var(--border)"};
      }),
      nodes: ONTO_NODES.filter(n => n[1] !== "predicate").map(n => {
        const [label, kind, x, y, big] = n;
        const tint = ontoKind[kind];
        const on = st.ontoNode === label, hot = st.ontoHover === label;
        const isPred = kind === "predicate";
        return {label, fontSize: isPred ? "10.5px" : big ? "13.5px" : "12.5px",
          ink: isPred ? DIM : tint[1],
          dotStyle: isPred ? "display:none"
            : "width:" + (big ? "10px" : "8px") + ";height:" + (big ? "10px" : "8px") + ";border-radius:var(--r-sm,9px);background:" + tint[0],
          style: "position:absolute;left:" + (7 + x * 0.086) + "%;top:" + (8 + y * 0.142) + "%;transform:translate(-50%,-50%)"
            + (hot || on ? " scale(1.06)" : "") + ";display:flex;align-items:center;gap:8px;cursor:pointer;"
            + "padding:" + (isPred ? "3px 9px" : "8px 14px") + ";border-radius:var(--r-sm,9px);white-space:nowrap;"
            + "transition:transform .24s var(--ease),border-color .2s var(--ease),background .2s var(--ease);"
            + (isPred
              ? "background:var(--surface-2);border:1px dashed " + (on ? "var(--accent-line)" : "var(--border)")
              : on ? "background:var(--surface-2);border:1px solid var(--accent);box-shadow:0 6px 20px var(--accent-faint)"
                   : "background:var(--overlay);border:1px solid var(--border);backdrop-filter:blur(20px)"),
          pick: () => this.setState({ontoNode:label}),
          enter: () => this.setState({ontoHover:label}),
          leave: () => this.setState(prev => (prev.ontoHover === label ? {ontoHover:null} : null))};
      }),
      selectedLabel: ontoSel[0],
      selectedNote: ontoSel[5],
      legend: [["Core record","var(--accent)", ONTO_NODES.filter(n => n[1] === "entity").length],
        ["Money, read from Xero or Square (simulated)","var(--neutral)", ONTO_NODES.filter(n => n[1] === "ledger").length],
        ["Operational record","#9fd6f0", ONTO_NODES.filter(n => n[1] === "module").length],
        ["Predicate","var(--track)", ONTO_NODES.filter(n => n[1] === "predicate").length]]
        .map(l => ({label:l[0], bg:l[1], count:String(l[2])})),
      layouts: [],
      ...ontoSearch
    };

    const newRecModel = {
      open: st.newRecOpen, name: st.newRecName,
      footer: st.newRecName.trim() ? "Goes under Records in the side rail" : "Name it and it goes under Records in the side rail",
      setName: (e) => this.setState({newRecName:e.target.value}),
      close: () => this.setState({newRecOpen:false}),
      // A named record joins Records in the rail and opens; with no name the dialog just closes.
      save: () => this.setState(prev => {
        const label = prev.newRecName.trim();
        if (!label) return {newRecOpen:false};
        const id = "x-" + label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        return {newRecOpen:false, page:"Records", recSection:id,
          addedRecords: prev.addedRecords.some(r => r.id === id) ? prev.addedRecords
            : prev.addedRecords.concat([{id, label, template: prev.newRecTemplate, blurb:""}])};
      }),
      cats: REC_TEMPLATE_CATS.map(c => {
        const on = (st.newRecCat || "All") === c;
        return {label:c,
          style: "height:28px;padding:0 13px;border:0;border-radius:var(--r-ctl,9px);cursor:pointer;font-size:12px;white-space:nowrap;"
            + "transition:background .16s var(--ease),color .16s var(--ease);"
            + (on ? "background:var(--pill-bg);color:var(--pill-ink);font-weight:600;box-shadow:0 2px 5px rgba(0,0,0,.34),0 6px 16px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.5);" : "background:none;color:" + DIM),
          pick: () => this.setState({newRecCat:c})};
      }),
      templates: REC_TEMPLATES.filter(t => (st.newRecCat || "All") === "All" || t[1] === st.newRecCat).map(t => {
        const on = st.newRecTemplate === t[0];
        const ink = on ? "var(--accent)" : "var(--dim)";
        return {label:t[0], note:t[2], icon:t[3], kind:t[4], picked:on,
          iconColor: ink,
          thumbStyle: "position:relative;height:80px;border-radius:var(--r-md,14px);display:flex;align-items:center;justify-content:center;padding:10px;"
            + "transition:background .16s var(--ease);"
            + (on ? "background:var(--accent-faint)" : "background:var(--chip)"),
          isGrid: t[4] === "grid", isCard: t[4] === "card", isRows: t[4] === "rows", isTimeline: t[4] === "timeline",
          isKanban: t[4] === "kanban", isChecklist: t[4] === "checklist", isLedger: t[4] === "ledger",
          isInvoice: t[4] === "invoice", isDocument: t[4] === "document", isGallery: t[4] === "gallery",
          isMap: t[4] === "map", isSchedule: t[4] === "schedule",
          rows3: [1,2,3].map(() => ({})),
          style: "padding:10px;border-radius:var(--card-r,18px);cursor:pointer;text-align:left;display:flex;flex-direction:column;"
            + "transition:border-color .16s var(--ease),background .16s var(--ease),transform .16s var(--ease);"
            + (on ? "background:var(--chip);border:1.5px solid var(--accent)"
                  : "background:var(--records-card);border:1px solid var(--chip-border)"),
          pick: () => this.setState({newRecTemplate:t[0]})};
      })
    };

    const areaDef = ASPECT_DEFS.find(x => x.id === st.aspect);
    const opsArea = OPS_AREAS.find(x => x.id === st.aspect);
    const areaLabel = st.aspect === "overview" ? NAV.board.label : opsArea ? opsArea.label : areaDef ? areaDef.label : st.aspect;
    const chip = (on) => "height:31px;padding:0 14px;border-radius:var(--r-ctl,9px);cursor:pointer;font-size:12.5px;white-space:nowrap;"
      + "transition:background .2s var(--ease),border-color .2s var(--ease),color .2s var(--ease),transform .18s var(--ease);"
      + (on ? "background:var(--accent-faint);border:1px solid var(--accent-line);color:var(--ink)"
            : "background:var(--surface);border:1px solid var(--border);color:var(--dim)");
    const aq = st.agentQuery.trim().toLowerCase();
    const agentMatches = st.agents.filter(a => !aq || (a.name + " " + a.role + " " + a.preview).toLowerCase().indexOf(aq) > -1);
    const activeAgent = st.agents.find(a => a.id === st.agentId) || st.agents[0];
    const activeThread = activeAgent.thread.concat(st.agentExtra[activeAgent.id] || []);

    // active/inactive are booleans the template branches on — a changed style string
    // on a keyless reused node does not reliably commit.
    const seg = (label, active, go, count) => ({label, go, count: count || "",
      active: !!active, inactive: !active});


    const WORK_COUNTS = {tasks: openTaskList.length, canvas:"", signatures: st.signWaiting || "", schedules:""};

    const q = st.query.trim();
    const ql = q.toLowerCase();
    const scope = st.palScope || "All";
    const GLYPH = {
      agent: "M12 4a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2 M4.8 20a7.2 7.2 0 0 1 14.4 0",
      task: "M4 6h16 M4 12h16 M4 18h9",
      person: "M12 4a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2 M4.8 20a7.2 7.2 0 0 1 14.4 0",
      org: "M4 20V7.5L12 4l8 3.5V20 M9.5 20v-5.5h5V20",
      page: "M6.5 3.5h8l4 4v13h-12z M14.5 3.5v4h4",
      action: "M13 3 4.5 14H10l-1 7 9-11h-5.5z",
      recent: "M12 7v5l3.4 2 M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9"
    };
    const recents = st.palRecent || [];
    const themeAction = st.theme !== "light" ? "Switch to light appearance" : "Switch to dark appearance";
    // Closes the palette, then does the thing.
    const shut = (run) => () => { clearInterval(this._t); this.setState({paletteOpen:false, query:"", palSel:0}); run(); };
    const jobsByUrgency = liveJobs(data).slice().sort(byUrgency(data));
    const jobTitle = (j) => j.id + " " + customerOf(data, j).name;
    const SEARCH = [
      recents.length ? {group:"Recent", scope:"All", items:recents.slice(0, 3).map(r => ({title:r, meta:"Recent search", hint:"AGAIN", glyph:"recent",
        go: () => this.setState({paletteOpen:true, query:r, palSel:0})}))} : null,
      {group:"Actions", scope:"Actions", items:[
        {title:"Record an enquiry", meta:"Customer Desk", hint:"ACTION", glyph:"action", go: () => setUi({enquiryForm:true})},
        {title:"Review approvals waiting on you", meta:plural(waiting.length, "decision") + " waiting", hint:"ACTION", glyph:"action", go: () => this.go("Approvals")},
        {title:"Schedule a measure-up", meta:"Scheduling", hint:"ACTION", glyph:"action", go: () => goModule("schedule")},
        {title:"Start a new Helios conversation", meta:"Clears the current thread", hint:"ACTION", glyph:"action",
          go: () => this.setState({page:"Home", thread:[], typed:0, draft:""})},
        {title:themeAction, meta:"Appearance", hint:"ACTION", glyph:"action",
          go: () => this.setState(p => p.theme === "light" ? {theme: p.darkTheme || this.props.theme || "harbour"} : {theme:"light", darkTheme:p.theme})},
        {title:"Reset demo records", meta:"Settings, asks you to confirm", hint:"ACTION", glyph:"action", go: () => this.go("Settings", {adminOpen:"datamgmt", adminGroup:null})}
      ]},
      {group:"Jobs", scope:"Jobs", items:jobsByUrgency.map(j => ({title:jobTitle(j), meta:STAGE_LABEL[j.stage] + " · " + j.title, hint:"JOB", glyph:"task",
        go: () => openJob(j.id)}))},
      {group:"Customers", scope:"Customers", items:data.customers.map(c => ({title:c.name, meta:c.type + " · " + c.contact + " · " + c.phone, hint:"CUSTOMER", glyph:"person",
        go: () => openCustomer(c.id)}))},
      {group:"Agents", scope:"Agents", items:st.agents.map(a => ({title:a.name, meta:a.role, hint:"AGENT", glyph:"agent",
        go: () => this.go("Agents", {agentId:a.id})}))},
      {group:"Tasks", scope:"Tasks", items:openTaskList.map(t => ({title:t.title, meta:PERSON[t.ownerId].name + (t.jobId ? " · " + t.jobId : ""), hint:"TASK", glyph:"task",
        go: () => t.jobId ? openJob(t.jobId) : this.go("Work", {workSection:"tasks"})}))},
      {group:"Pages", scope:"Pages", items:OPS_AREAS.map(a => ({title:a.label, meta:"Dashboard", hint:"PAGE", glyph:"page", go: () => goModule(a.id)}))
        .concat([
          {title:"Customers", meta:"Records", hint:"PAGE", glyph:"page", go: () => this.go("Records", {recSection:"contacts"})},
          {title:"Integrations", meta:"Settings", hint:"PAGE", glyph:"page", go: () => this.go("Settings", {adminOpen:"integrations", adminGroup:null})},
          {title:"People and access", meta:"Settings", hint:"PAGE", glyph:"page", go: () => this.go("Settings", {adminOpen:"people", adminGroup:null})}
        ])}
    ].filter(Boolean);

    const match = g => g.items.filter(i => !ql || (i.title + " " + i.meta).toLowerCase().includes(ql));
    const scopeCounts = {All:0};
    SEARCH.forEach(g => { const n = match(g).length; scopeCounts.All += n; if (g.scope !== "All") scopeCounts[g.scope] = (scopeCounts[g.scope] || 0) + n; });
    const palScopes = ["All","Actions","Jobs","Customers","Agents","Tasks","Pages"].map(name => {
      const on = scope === name;
      return {label:name, count:scopeCounts[name] || 0,
        style:"flex:none;display:flex;align-items:center;gap:6px;height:26px;padding:0 11px;border-radius:var(--r-ctl,9px);cursor:pointer;font-size:12px;transition:background .2s var(--ease),color .2s var(--ease),border-color .2s var(--ease);"
          + (on ? "background:var(--pill-bg);border:1px solid var(--accent-line);color:var(--pill-ink);box-shadow:0 2px 5px rgba(0,0,0,.34),0 6px 16px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.5);" : "background:none;border:1px solid var(--border);color:var(--dim)"),
        countStyle:"font-family:var(--mono);font-size:9.5px;" + (on ? "color:var(--pill-ink);opacity:.75" : "color:var(--faint)"),
        pick: () => this.setState({palScope:name, palSel:0})};
    });

    const groups = SEARCH.filter(g => scope === "All" || g.scope === scope || g.group === "Recent")
      .map(g => ({group:g.group, items:match(g).slice(0, 6)})).filter(g => g.items.length);
    const base = q ? 1 : 0;
    const total = base + groups.reduce((n, g) => n + g.items.length, 0);
    const sel = total ? Math.max(0, Math.min(st.palSel || 0, total - 1)) : 0;
    const fresh = Date.now() - (this._palOpenedAt || 0) < 420;
    const rowBase = "display:flex;align-items:center;gap:12px;padding:9px 20px;cursor:pointer;transition:background .16s var(--ease),box-shadow .16s var(--ease)";
    const flat = [];
    const remember = (title, go) => () => {
      const list = [title].concat((st.palRecent || []).filter(r => r !== title)).slice(0, 4);
      this.setState({paletteOpen:false, query:"", palSel:0, palRecent:list});
      go();
    };
    let n = base;
    const results = groups.map((g, gi) => ({
      group:g.group, count:g.items.length,
      anim: fresh ? "animation:rowIn .34s var(--ease) " + (70 + gi * 40) + "ms both" : "",
      items:g.items.map(i => {
        const idx = n++;
        const active = idx === sel;
        const open = remember(i.title, i.go);
        flat[idx] = open;
        const at = ql ? i.title.toLowerCase().indexOf(ql) : -1;
        return {
          pre: at < 0 ? i.title : i.title.slice(0, at),
          match: at < 0 ? "" : i.title.slice(at, at + ql.length),
          post: at < 0 ? "" : i.title.slice(at + ql.length),
          meta:i.meta, hint:i.hint, icon:GLYPH[i.glyph] || GLYPH.page,
          rowStyle: rowBase + (active ? ";background:var(--surface);box-shadow:inset 2px 0 0 var(--accent)" : ""),
          iconStyle: "flex:none;width:26px;height:26px;border-radius:var(--r-sm,9px);display:flex;align-items:center;justify-content:center;border:1px solid var(--border);transition:color .16s var(--ease),border-color .16s var(--ease);"
            + (active ? "background:var(--pill-bg);border-color:var(--accent-line);color:var(--accent)" : "background:var(--surface-2);color:var(--dim)"),
          enterStyle: "flex:none;font-family:var(--mono);font-size:9px;letter-spacing:.08em;color:var(--accent);"
            + (active ? "opacity:1" : "opacity:0"),
          open, hover: () => { if (st.palSel !== idx) this.setState({palSel:idx}); }
        };
      })
    }));
    const askActive = base === 1 && sel === 0;
    /* launcher rows extend the same flat index; see below */
    if (base === 1) flat[0] = () => this.ask(q);

    /* ---- launcher (no query): page kit, live counts, recents, jump-to ---- */
    const jump = (p, extra) => shut(() => this.go(p, extra));
    const mod = (id, focus) => shut(() => goModule(id, focus));
    const KITS = {
      Home: [
        {title:"What needs attention today", meta:"Ask Helios", icon:ICONS.helios, go: shut(() => this.ask("What needs attention today?"))},
        {title:"Read this morning's brief", meta:briefOpen ? briefOpen + " need you" : "All clear", icon:ICONS.brief, go: jump("Brief")},
        {title:"Listen to the brief", meta:"Read aloud", icon:ICONS.brief, go: jump("Brief", {briefingAutoplay:true})},
        {title:"Record an enquiry", meta:"Customer Desk", icon:ICONS.inbox, go: shut(() => setUi({enquiryForm:true}))},
        {title:"Operational diary", meta:plural(dayAppts(data, TODAY).length, "visit") + " today", icon:ICONS.visits, go: mod("schedule")},
        {title:"Edit widgets", meta:"Rearrange the right rail", icon:ICONS.dash, go: jump("Home", {widgetEdit:true})}
      ],
      Work: [
        {title:"Tasks", meta:openTaskList.length + " open", icon:ICONS.work, go: jump("Work", {workSection:"tasks"})},
        {title:"Canvas", meta:"Pages, sheets and files", icon:ICONS.files, go: jump("Work", {workSection:"canvas"})},
        {title:"Signatures", meta:"Prepare a document for signing", icon:ICONS.approvals, go: jump("Work", {workSection:"signatures"})},
        {title:"Calendar", meta:"This week, with agent routines", icon:ICONS.visits, go: jump("Work", {workSection:"schedules"})}
      ],
      Records: [
        {title:"File tree", meta:"Browse demo documents", icon:ICONS.files, go: jump("Records", {recSection:"files"})},
        {title:"Customers", meta:plural(data.customers.length, "customer"), icon:ICONS.people, go: jump("Records", {recSection:"contacts"})},
        {title:"Ontology graph", meta:"How records relate", icon:ICONS.navRecords, go: jump("Records", {recSection:"ontology"})},
        {title:"New record", meta:"From a template", icon:ICONS.modules, go: shut(() => this.setState({page:"Records", newRecOpen:true, newRecName:"", newRecTemplate:"Field sheet"}))}
      ],
      Dashboard: [
        {title:"Control Centre", meta:"Stages and blockers", icon:ICONS.navDash, go: mod("control")},
        {title:"Scheduling", meta:"The operational diary", icon:ICONS.visits, go: mod("schedule")},
        {title:"Quotes and payments", meta:"Drafts, deposits and balances", icon:ICONS.insights, go: mod("quotes")},
        {title:"Performance", meta:"Turnaround and conversion", icon:ICONS.autos, go: mod("performance")}
      ],
      Agents: [
        {title:"Approvals awaiting you", meta:plural(waiting.length, "decision"), icon:ICONS.approvals, go: jump("Approvals")},
        {title:"Dispatch Agent", meta:"Proposes the day, never sends it", icon:ICONS.agents, go: jump("Agents", {agentId:"dispatch"})},
        {title:"Quotation Agent", meta:"Drafts quotations for review", icon:ICONS.agents, go: jump("Agents", {agentId:"quotation"})},
        {title:"Build an agent", meta:"Start from a blank brief", icon:ICONS.modules, go: shut(() => this.setState({page:"Agents", agentsTab:"agents", builderOpen:true, builderMode:"new"}))},
        {title:"People and access", meta:"Who can see and do what", icon:ICONS.navAdmin, go: jump("Settings", {adminOpen:"people", adminGroup:null})}
      ],
      Settings: [
        {title:"People and access", meta:"Roles and grants", icon:ICONS.navAdmin, go: jump("Settings", {adminOpen:"people", adminGroup:null})},
        {title:"Integrations", meta:"Simulated and proposed", icon:ICONS.modules, go: jump("Settings", {adminOpen:"integrations", adminGroup:null})},
        {title:"VAT rate", meta:"Used on new quotations", icon:ICONS.insights, go: jump("Settings", {adminOpen:"vat", adminGroup:null})},
        {title:"Demo data", meta:"Reset the demo records", icon:ICONS.health, go: jump("Settings", {adminOpen:"datamgmt", adminGroup:null})}
      ]
    };
    const palPageRaw = KITS[page] || [
      {title:"Ask Helios", meta:"What needs attention today", icon:ICONS.helios, go: shut(() => this.ask("What needs attention today?"))},
      {title:"Approvals", meta:plural(waiting.length, "decision") + " waiting", icon:ICONS.inbox, go: jump("Approvals")},
      {title:"Tasks", meta:openTaskList.length + " open", icon:ICONS.work, go: jump("Work", {workSection:"tasks"})},
      {title:"Records", meta:"Customers, files and data", icon:ICONS.navRecords, go: jump("Records")}
    ];
    const FREQ = [
      {title:"Approvals", count:String(waiting.length), icon:ICONS.approvals, go: jump("Approvals")},
      {title:"Enquiries to answer", count:String(openEnquiries.length), icon:ICONS.inbox, go: mod("desk")},
      {title:"Visits today", count:String(dayAppts(data, TODAY).length), icon:ICONS.visits, go: mod("schedule")},
      {title:"Open tasks", count:String(openTaskList.length), icon:ICONS.work, go: jump("Work", {workSection:"tasks"})},
      {title:"Live jobs", count:String(jobsByUrgency.length), icon:ICONS.navDash, go: mod("jobs")}
    ];
    const JUMPS = [
      {title:"Home", icon:ICONS.navHome, go: jump("Home")},
      {title:"Work", icon:ICONS.navWork, go: jump("Work")},
      {title:"Records", icon:ICONS.navRecords, go: jump("Records")},
      {title:"Overview", icon:ICONS.navDash, go: jump("Dashboard", {aspect:"overview"})},
      {title:"Agents", icon:ICONS.navAgents, go: jump("Agents")},
      {title:"Activity", icon:ICONS.navActivity, go: jump("Activity")},
      {title:"Settings", icon:ICONS.navAdmin, go: jump("Settings")}
    ];
    const RECENT_WHEN = ["recent", "recent", "recent", "recent"];
    const recentRaw = (st.palRecent || []).slice(0, 4);

    const homeCount = q ? 0 : palPageRaw.length + FREQ.length + recentRaw.length + JUMPS.length;
    const homeSel = q ? -1 : Math.max(0, Math.min(st.palSel || 0, Math.max(homeCount - 1, 0)));
    let hi = 0;
    const homeItem = (i, run) => {
      const idx = hi++;
      const active = !q && idx === homeSel;
      const open = () => { this.setState({paletteOpen:false, query:"", palSel:0}); run(); };
      if (!q) flat[idx] = open;
      return {active, open, hover: () => { if (!q && st.palSel !== idx) this.setState({palSel:idx}); }};
    };
    const tileBase = "display:flex;align-items:center;gap:10px;padding:11px 12px;border-radius:var(--r-sm,11px);cursor:pointer;text-align:left;transition:background .16s var(--ease),border-color .16s var(--ease),transform .18s var(--ease);";
    const chipBase = "display:flex;align-items:center;gap:7px;height:30px;padding:0 12px;border-radius:var(--r-ctl,11px);cursor:pointer;font-size:12px;transition:background .16s var(--ease),border-color .16s var(--ease),color .16s var(--ease);";
    const palPage = palPageRaw.map(p => {
      const h = homeItem(0, p.go);
      return {title:p.title, meta:p.meta, icon:p.icon, open:h.open, hover:h.hover,
        style: tileBase + (h.active
          ? "background:var(--surface);border:1px solid var(--accent-line);transform:translateY(-1px)"
          : "background:var(--surface-2);border:1px solid var(--border)"),
        iconStyle: "flex:none;width:26px;height:26px;border-radius:var(--r-sm,9px);display:flex;align-items:center;justify-content:center;border:1px solid var(--border);"
          + (h.active ? "background:var(--pill-bg);border-color:var(--accent-line);color:var(--accent)" : "background:var(--surface);color:var(--dim)")};
    });
    const palFrequent = FREQ.map(f => {
      const h = homeItem(0, f.go);
      return {title:f.title, count:f.count, icon:f.icon, open:h.open, hover:h.hover,
        style: chipBase + (h.active
          ? "background:var(--pill-bg);border:1px solid var(--accent-line);color:var(--pill-ink)"
          : "background:var(--surface-2);border:1px solid var(--border);color:var(--body)"),
        countStyle: "font-family:var(--mono);font-size:9.5px;" + (h.active ? "color:var(--pill-ink);opacity:.7" : "color:var(--faint)")};
    });
    const palRecentRows = recentRaw.map((r, i) => {
      const h = homeItem(0, () => this.setState({paletteOpen:false, query:r, palSel:0, palScope:"All"}));
      return {title:r, when:RECENT_WHEN[i] || "earlier", icon:GLYPH.recent, open:h.open, hover:h.hover,
        rowStyle: "display:flex;align-items:center;gap:11px;padding:9px 20px;cursor:pointer;transition:background .16s var(--ease),box-shadow .16s var(--ease);"
          + (h.active ? "background:var(--surface);box-shadow:inset 2px 0 0 var(--accent)" : ""),
        iconStyle: "flex:none;width:24px;height:24px;border-radius:8px;display:flex;align-items:center;justify-content:center;border:1px solid var(--border);"
          + (h.active ? "background:var(--pill-bg);border-color:var(--accent-line);color:var(--accent)" : "background:var(--surface-2);color:var(--dim)"),
        enterStyle: "flex:none;font-family:var(--mono);font-size:9px;color:var(--accent);" + (h.active ? "opacity:1" : "opacity:0")};
    });
    const palJump = JUMPS.map(j => {
      const h = homeItem(0, j.go);
      return {title:j.title, icon:j.icon, open:h.open, hover:h.hover,
        style: chipBase + (h.active
          ? "background:var(--pill-bg);border:1px solid var(--accent-line);color:var(--pill-ink)"
          : "background:none;border:1px solid var(--border);color:var(--dim)")};
    });

    /* ---- side rail: every page and tab the top bar used to carry ---- */
    const routeKey = page === "Agents" && st.agentsTab === "approvals" ? "Approvals" : page;
    const navLabel = (p) => (NAV.flat.find(n => n.page === p) || {label:p}).label;
    const railItem = (n) => {
      const kids = n.page === "Records"
        ? REC_SECTIONS.concat(st.addedRecords).map(s => ({key:"Records:" + s.id, label:s.label, count:"",
            active: page === "Records" && st.recSection === s.id,
            go: () => this.go("Records", {recSection:s.id})}))
        : n.page === "Work"
          ? WORK_SECTIONS.map(s => ({key:"Work:" + s.id, label:s.label,
              count: WORK_COUNTS[s.id] ? String(WORK_COUNTS[s.id]) : "",
              active: page === "Work" && st.workSection === s.id,
              go: () => this.go("Work", {workSection:s.id, opsOpen:null})}))
          : n.page === "Agents"
            ? [{key:"Agents:agents", label:"Team", count:"", active: page === "Agents" && st.agentsTab === "agents",
                go: () => this.go("Agents")},
               {key:"Agents:org", label:"Org chart", count:"", active: page === "Agents" && st.agentsTab === "org",
                go: () => this.go("Agents", {agentsTab:"org"})}]
            : null;
      const count = n.page === "Brief" ? (briefOpen ? String(briefOpen) : "")
        : n.page === "Approvals" ? (approvals(getState().data).length ? String(approvals(getState().data).length) : "") : "";
      // The Overview row is the Dashboard page on its overview; the other dashboards get their own rows below.
      const onBoard = n.page !== "Dashboard" || st.aspect === "overview";
      return {key:n.page, label:n.label, d: ICONS[n.icon] || ICONS.dash, count, live: !!n.live,
        active: !kids && routeKey === n.page && onBoard, within: !!kids && routeKey === n.page,
        children: kids,
        add: n.page === "Records" ? {label:"Add record", go: () => this.setState({newRecOpen:true, newRecName:"", newRecTemplate:"Field sheet"})} : null,
        go: () => this.go(n.page, n.page === "Dashboard" ? {aspect:"overview"} : undefined)};
    };
    // One rail row per dashboard: the registered areas, then any the owner added.
    const boardItem = (id, label, color) => ({key:"Dashboard:" + id, label, d: ICONS.navDash || ICONS.dash, swatch: color,
      count:"", live:false, active: page === "Dashboard" && st.aspect === id, within:false, children:null, add:null,
      go: () => this.go("Dashboard", {aspect:id})});
    const boards = [railItem(NAV.board)]
      .concat(OPS_AREAS.map(a => {
        const item = boardItem(a.id, a.label, a.color);
        if (a.id === "desk") { const n = getState().data.enquiries.filter(e => e.status === "new" || e.status === "callback").length; item.count = n ? String(n) : ""; }
        return item;
      }))
      .concat(st.extraFilters.map(name => boardItem(name, name, "var(--accent)")));
    const workItems = NAV.work.map(railItem);
    const side = {
      top: NAV.top.map(railItem), section: NAV.section,
      groups: [
        {key:"dashboards", title: NAV.section, items: boards,
          add: {label:"Add dashboard", go: () => this.go("Dashboard", {filterMenuOpen:true})}},
        {key:"workspace", title: NAV.workTitle, items: workItems, add:null}
      ],
      // Every grouped row in rail order; views that look a page up by key read this.
      dash: boards.concat(workItems),
      // Changes whenever the highlight must move, so SideNav re-measures.
      activeKey: routeKey + ":" + (page === "Records" ? st.recSection : page === "Work" ? st.workSection : page === "Agents" ? st.agentsTab : page === "Dashboard" ? st.aspect : ""),
      hover: (key, label, e) => this.hover(key, label, "", e),
      leave: (key) => this.unhover(key)
    };
    // Pages whose tabs now live in the rail show where you are instead of tabs.
    const crumbs = page === "Home" ? ["Workspace", navLabel("Home")]
      : page === "Dashboard" ? [NAV.section, areaLabel]
      : page === "Brief" ? ["Workspace", navLabel("Brief")]
      : page === "Agents" ? [NAV.workTitle, navLabel(routeKey)].concat(routeKey === "Agents" ? [st.agentsTab === "org" ? "Org chart" : "Team"] : [])
      : page === "Records" ? [NAV.workTitle, navLabel("Records"), recSec.label]
      : page === "Work" ? [NAV.workTitle, navLabel("Work"), workSec.label]
      : page === "Activity" ? [NAV.workTitle, navLabel("Activity")]
      : page === "Settings" ? ["Workspace", "Settings"]
      : null;

    // Only Settings still carries tabs in the top bar; everywhere else they live in the rail.
    // "All" keeps one option lit, so the control always reads as a slider.
    const contextNav = page !== "Settings" ? [] : [seg("All", !st.adminGroup, () => this.setState({adminGroup:null}), String(ADMIN_CARDS.length))]
      .concat(ADMIN_GROUPS.map(grp => seg(
        grp[0].charAt(0) + grp[0].slice(1).toLowerCase(),
        st.adminGroup === grp[0],
        () => this.setState({adminGroup: st.adminGroup === grp[0] ? null : grp[0]}),
        String(ADMIN_CARDS.filter(c => c.group === grp[0]).length))));
    const searchHint = page === "Settings" ? "Search settings" : page === "Agents" ? "Search agents" : "Search jobs and customers";

    return {
      side, crumbs, contextNav, searchHint,
      isRecords: page === "Records",
      isActivity: page === "Activity",
      admin: adminModel,
      rec: recModel, tree: treeModel, onto: ontoModel, newRec: newRecModel, graph: graphModel,

      /* rail */
      railOuter: "position:relative;z-index:2;width:" + (railOpen ? "252px" : "68px")
        + ";flex:none;display:flex;flex-direction:column;align-items:" + (railOpen ? "stretch" : "center")
        + ";gap:4px;padding:22px " + (railOpen ? "16px" : "0") + " 16px"
        + ";background:transparent;"
        + "overflow-y:auto;overflow-x:hidden;scrollbar-width:none;"
        + "transition:width .32s var(--ease),padding .32s var(--ease)",
      brandStyle: railOpen
        ? "flex:1;min-width:0;font-size:13px;font-weight:500;white-space:nowrap;overflow:hidden;opacity:1"
        : "display:none",
      railOpen,
      railRowStyle: "display:flex;align-items:center;gap:10px;"
        + (railOpen ? "width:100%;padding:0 10px;" : "justify-content:center;width:40px;"),
      railLabel: railOpen ? "Collapse sidebar" : "Expand sidebar",
      toggleRail: () => this.setState(prev => ({railOpen: !prev.railOpen, hovered:null})),
      settingsInlineStyle: inlineStyle(st.railHov === "settings", page === "Settings"),

      /* header zones */
      isAgents: page === "Agents",
      agentsApprovals: page === "Agents" && st.agentsTab === "approvals",
      agentsOrg: page === "Agents" && st.agentsTab === "org",
      goCanvas: () => this.setState({page:"Work", workSection:"canvas"}),
      goSignatures: () => this.setState({page:"Work", workSection:"signatures"}),
      setSignWaiting: (n) => { if (this.state.signWaiting !== n) this.setState({signWaiting:n}); },

      /* home widgets */
      widgetHint: st.widgetEdit ? "EDITING BOARD" : String(st.widgets.length) + " WIDGETS",
      widgetEdit: st.widgetEdit,
      toggleWidgetEdit: () => this.setState(prev => ({widgetEdit: !prev.widgetEdit})),
      widgetEditLabel: st.widgetEdit ? "Done" : "Edit",
      widgetChoices: WIDGET_DEFS.filter(w => st.widgets.indexOf(w[0]) < 0)
        .map(w => ({label:w[1], add: () => this.toggleIn("widgets", w[0])})),
      noWidgetChoices: WIDGET_DEFS.every(w => st.widgets.indexOf(w[0]) > -1),
      show: {
        inbox: st.widgets.indexOf("inbox") > -1, work: st.widgets.indexOf("work") > -1,
        activity: st.widgets.indexOf("activity") > -1, kpi: st.widgets.indexOf("kpi") > -1,
        visits: st.widgets.indexOf("visits") > -1, brief: st.widgets.indexOf("brief") > -1
      },
      removeBrief: () => this.toggleIn("widgets", "brief"),
      removeInbox: () => this.toggleIn("widgets", "inbox"),
      removeWork: () => this.toggleIn("widgets", "work"),
      removeActivity: () => this.toggleIn("widgets", "activity"),
      removeKpi: () => this.toggleIn("widgets", "kpi"),
      removeVisits: () => this.toggleIn("widgets", "visits"),

      /* dashboard */
      isDashboard: page === "Dashboard",
      metricsAspect: st.aspect,
      // One area at a time: the slider selects, it does not accumulate.
      aspects: [{id:"overview", label:NAV.board.label}].concat(OPS_AREAS, st.extraFilters.map(name => ({id:name, label:name, custom:true})))
        .map(a => ({id:a.id, label:a.label, color:a.color || "var(--accent)", custom:!!a.custom,
          active: st.aspect === a.id, inactive: st.aspect !== a.id,
          pick: () => this.setState({aspect:a.id})})),
      filterMenuOpen: st.filterMenuOpen,
      toggleFilterMenu: () => this.setState(prev => ({filterMenuOpen: !prev.filterMenuOpen})),
      customFilter: st.customFilter,
      setCustomFilter: (e) => this.setState({customFilter:e.target.value}),
      onCustomFilterKey: (e) => { if (e.key === "Enter") this.addCustom(); },
      addCustomFilter: () => this.addCustom(),
      addDashboard: (name) => this.setState(prev => ({aspect:name, filterMenuOpen:false, customFilter:"",
        extraFilters: prev.extraFilters.indexOf(name) > -1 ? prev.extraFilters : prev.extraFilters.concat([name])})),
      removeDashboard: () => this.setState(prev => ({aspect:"overview", extraFilters: prev.extraFilters.filter(x => x !== prev.aspect)})),

      /* work: tasks, approvals, workflows, schedules */
      work: (() => {
        const sec = WORK_SECTIONS.find(s => s.id === st.workSection) || WORK_SECTIONS[0];
        return {
          title:sec.label, blurb:sec.blurb,
          isTasks: sec.id === "tasks", isCanvas: sec.id === "canvas",
          isSignatures: sec.id === "signatures", isSchedules: sec.id === "schedules",
          views: sec.views.map(v => ({label:v, active: workView === v, inactive: workView !== v,
            pick: () => this.setState(prev => ({workViews: Object.assign({}, prev.workViews, {[sec.id]: v})}))}))
        };
      })(),
      /* Approvals sit under Agents: most of them are agent proposals waiting on a person. */
      _unusedWorkflows: WORKFLOWS.map(w => ({
        name:w.name, trigger:w.trigger, lastRun:w.lastRun, result:w.result, runSummary:w.runSummary,
        state:w.state,
        stateStyle: "padding:3px 10px;border-radius:var(--r-sm,9px);font-size:11px;"
          + (w.state === "live" ? "background:var(--ok-soft);color:" + GREEN : "background:var(--bad-soft);color:" + RED),
        resultColor: w.resultKind === "ok" ? GREEN : w.resultKind === "warn" ? AMBER : RED,
        actions: w.actions.map(a => ({label:a[0],
          style: "padding:5px 11px;border-radius:var(--r-sm,9px);background:var(--surface-2);font-family:" + MONO + ";font-size:10.5px;"
            + (a[1] === "external" ? "border:1px solid var(--bad-soft);color:" + RED
               : a[1] === "write" ? "border:1px solid var(--warn-soft);color:" + AMBER
               : "border:1px solid var(--border);color:" + BODY)})),
        runs: w.runs.map(r => ({label:r,
          bg: {ok:"var(--accent)", partial:"var(--warn)", failed:"var(--bad)", idle:"var(--track)"}[r]}))
      })),
      schedules: SCHEDULES.map(s => {
        const on = st.scheduleOff[s.id] === undefined ? s.on : !st.scheduleOff[s.id];
        return {name:s.name, cadence:s.cadence, owner:s.owner,
          next: on ? s.next : "Paused",
          tileBg: on ? "var(--accent-faint)" : "var(--track)",
          tileColor: on ? "var(--accent)" : DIM,
          trackBg: on ? "var(--accent)" : "var(--track)",
          knobLeft: on ? "19px" : "3px",
          knobBg: on ? "var(--on-accent)" : DIM,
          toggle: () => this.setState(prev => ({scheduleOff: Object.assign({}, prev.scheduleOff, {[s.id]: on})}))};
      }),

      /* home widget board */

      /* agents */
      agentQuery: st.agentQuery,
      agentQueryOn: (st.agentQuery || "").length > 0,
      clearAgentQuery: () => this.setState({agentQuery:""}),
      setAgentQuery: (e) => this.setState({agentQuery:e.target.value}),
      agentListHint: agentMatches.length + " AGENTS · " + st.agents.length + " INSTALLED",
      agentListEmpty: agentMatches.length === 0,
      groupName: st.groupNames[activeAgent.id] !== undefined ? st.groupNames[activeAgent.id] : activeAgent.name,
      setGroupName: (e) => { const v = e.target.value, id = activeAgent.id;
        this.setState(prev => ({groupNames: Object.assign({}, prev.groupNames, {[id]: v})})); },
      groupMembers: (activeAgent.members || []).map((mid, i) => {
        const m = AGENT_DEFS.find(a => a.id === mid) || {shape:"crown-pebble", tint:"#191c1f", state:"idle"};
        return {shape:m.shape, tint:m.tint, state:m.state,
          chipStyle: "display:block;flex:none;border-radius:var(--r-sm,9px);" + (i ? "margin-left:-6px" : "")};
      }),
      agentList: agentMatches.map(a => ({
        name: st.groupNames[a.id] !== undefined ? st.groupNames[a.id] : a.name,
        shape:a.shape, tint:a.tint, state:a.state, when:a.when, preview:a.preview,
        isGroup: a.group === true, isSolo: a.group !== true,
        // A fixed -6px overlap: each face keeps 18 of its 24px visible, so the
        // eyes of every member stay readable however many there are.
        stack: (a.members || []).slice(0, 3).map((mid, i) => {
          const m = AGENT_DEFS.find(x => x.id === mid) || {shape:"crown-pebble", tint:"#191c1f", state:"idle"};
          return {shape:m.shape, tint:m.tint, state:m.state,
            style: "display:block;flex:none;border-radius:var(--r-sm,9px);" + (i ? "margin-left:-6px" : "")};
        }),
        rowStyle: "position:relative;display:flex;align-items:flex-start;gap:13px;padding:13px 14px 13px 22px;border-radius:16px;cursor:pointer;"
          + "transition:background .2s var(--ease);"
          + (a.id === st.agentId ? "background:var(--surface-strong)" : "background:none"),
        unread: a.id !== st.agentId && /now|m$|min/.test(String(a.when || "")),
        open: () => this.setState({agentId:a.id})
      })),
      agent: {name: st.groupNames[activeAgent.id] !== undefined ? st.groupNames[activeAgent.id] : activeAgent.name,
              shape:activeAgent.shape, tint:activeAgent.tint, state:activeAgent.state, role:activeAgent.role,
              isGroup: activeAgent.group === true, isSolo: activeAgent.group !== true,
              statusLabel: activeAgent.group
                ? activeAgent.members.length + " agents · " + STATE_LABELS[activeAgent.state]
                : STATE_LABELS[activeAgent.state] || "idle"},
      agentPlaceholder: "Message " + activeAgent.name,
      agentHasDraft: (st.agentDraft || "").trim().length > 0,
      agentPrimary: () => { if ((st.agentDraft || "").trim()) this.sendToAgent(st.agentDraft.trim()); },
      agentThread: activeThread.map((m, i) => {
        const isUser = m.kind === "user";
        // In a group, attribute a run of messages to whichever agent is speaking.
        const from = m.from ? AGENT_DEFS.find(a => a.id === m.from) : null;
        const prevFrom = i > 0 ? activeThread[i-1].from : null;
        return {
          hasSender: !!from && m.from !== prevFrom,
          sender: from ? from.name : "",
          senderShape: from ? from.shape : "crown-pebble", senderTint: from ? from.tint : "#191c1f",
          senderState: from ? from.state : "idle",
          alignItems: isUser ? "flex-end" : "flex-start",
          isStamp: m.kind === "stamp", isRoutine: m.kind === "routine",
          isBubble: m.kind === "user" || m.kind === "agent",
          text:m.text, routine:m.routine || "", hasLines: !!m.lines, lines: m.lines || [],
          wrapStyle: "display:flex;margin-bottom:14px;" + (isUser ? "justify-content:flex-end" : "justify-content:flex-start"),
          bubbleStyle: "padding:10px 15px;font-size:14.5px;line-height:1.45;border-radius:"
            + (isUser ? "20px 20px 4px 20px" : "20px 20px 20px 4px") + ";"
            + (isUser ? "background:var(--accent);color:var(--on-accent)"
                      : "background:var(--surface-strong);color:var(--ink)")
        };
      }),
      agentDraft: st.agentDraft,
      setAgentDraft: (e) => this.setState({agentDraft:e.target.value}),
      onAgentKey: (e) => { if (e.key === "Enter" && st.agentDraft.trim()) this.sendToAgent(st.agentDraft.trim()); },
      sendAgent: () => { if (st.agentDraft.trim()) this.sendToAgent(st.agentDraft.trim()); },

      /* mini chat */
      showFab: page !== "Home" && page !== "Agents",
      fabTitle: st.miniOpen ? "Close Helios" : "Ask Helios",
      fabChatStyle: "position:absolute;inset:0;transition:transform .34s var(--ease),opacity .24s var(--ease);"
        + (st.miniOpen ? "transform:rotate(-90deg) scale(.7);opacity:0" : "transform:none;opacity:1"),
      fabCloseStyle: "position:absolute;inset:0;transition:transform .34s var(--ease),opacity .24s var(--ease);"
        + (st.miniOpen ? "transform:none;opacity:1" : "transform:rotate(90deg) scale(.7);opacity:0"),
      miniAttach: () => this.openPalette(),
      miniOpen: st.miniOpen,
      toggleMini: () => this.setState(prev => ({miniOpen: !prev.miniOpen})),
      miniContext: "SEES " + page.toUpperCase(),
      goHomeChat: () => this.setState({page:"Home", miniOpen:false}),
 miniIsWork: (st.miniTab || "chat") === "work",
      miniTabs: [["chat","Chat"],["work","Work"]].map(t => {
        const on = (st.miniTab || "chat") === t[0];
        return {label:t[1],
          style: "position:relative;z-index:1;flex:1;height:28px;padding:0;border:0;border-radius:var(--r-ctl,10px);background:none;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;transition:color .24s var(--ease);"
            + (on ? "color:var(--pill-ink)" : "color:var(--dim)"),
          pick: () => this.setState({miniTab:t[0]})};
      }),
      miniHasRecent: st.thread.length > 0,
      miniRecent: st.thread.length > 0 ? [{title: (st.thread.find(m => m.role === "user") || {}).text || "Recent conversation",
        date: new Date().toLocaleDateString("en-GB"), open: () => this.setState({page:"Home", miniOpen:false})}] : [],
      miniEmpty: st.miniThread.length === 0,
      miniGreeting: (() => { const h = new Date().getHours();
        const g = h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 22 ? "Good evening" : "Still going";
        return g + ", " + PERSON[getState().ui.persona].name; })(),
      miniSuggestions: [
        {label:"What changed today?", run:() => this.askMini("What changed today?")},
        {label:"What needs my decision?", run:() => this.askMini("What needs my decision?")},
        {label:"Which deposits are outstanding?", run:() => this.askMini("Which deposits are outstanding?")}
      ],
      miniWorkSections: (() => {
        const open = st.miniWorkOpen;
        const toggle = (key) => () => this.setState(prev => ({miniWorkOpen: prev.miniWorkOpen === key ? null : key}));
        const visits = dayAppts(data, TODAY);
        const tagStyle = "flex:none;padding:2px 9px;border-radius:var(--chip-r,6px);font-size:11px;background:var(--ok-soft);color:var(--ok)";
        const card = "background:var(--surface);border:1px solid var(--border);border-radius:var(--card-r,18px);overflow:hidden";
        const section = (key, num, title, icon, statusText, statusColor, rows, emptyText, linkLabel, linkGo) => ({
          num, title, icon, statusText, statusColor, open: open === key, toggle: toggle(key),
          isEmpty: rows.length === 0, emptyText, rows, hasLink:true, linkLabel, linkGo, wrapStyle: card});
        return [
          section("meetings", "01", "Today's visits", ICONS.visits, visits.length ? visits.length + " today" : "Clear", "var(--faint)",
            visits.slice(0, 5).map(a => { const j = data.jobs.find(x => x.id === a.jobId);
              return {isCheck:false, title: a.start + " " + (j ? customerOf(data, j).name : a.jobId), hasTag:false, go: () => openJob(a.jobId, "visits")}; }),
            "No visits today.", "Operational diary", () => { this.setState({miniOpen:false}); goModule("schedule"); }),
          section("tasks", "02", "Tasks", ICONS.work, openTaskList.length + " open", "var(--accent)",
            openTaskList.slice(0, 4).map(t => ({isCheck:true, title:t.title, hasTag:false, tag:"", tagStyle,
              go: t.jobId ? () => openJob(t.jobId) : () => this.setState({page:"Work", workSection:"tasks", miniOpen:false})})),
            "Nothing open.", "All tasks", () => this.setState({page:"Work", workSection:"tasks", miniOpen:false})),
          section("notifications", "03", "Approvals", ICONS.approvals, waiting.length + " waiting", waiting.length ? "var(--warn)" : "var(--faint)",
            waiting.slice(0, 4).map(a => ({isCheck:false, title:a.title, hasTag:false, go: a.jobId ? () => openJob(a.jobId) : () => { this.setState({miniOpen:false}); this.go("Approvals"); }})),
            "Nothing waiting for approval.", "Open approvals", () => { this.setState({miniOpen:false}); this.go("Approvals"); })
        ];
      })(),
      miniThread: st.miniThread.map(m => ({
        text:m.text, answer:m.answer,
        wrapStyle: "display:flex;margin-bottom:12px;" + (m.role === "user" ? "justify-content:flex-end" : "justify-content:flex-start"),
        bubbleStyle: "max-width:84%;padding:11px 14px;font-size:13px;line-height:1.6;border-radius:"
          + (m.role === "user" ? "16px 16px 5px 16px" : "16px 16px 16px 5px") + ";"
          + (m.role === "user" ? "background:var(--accent-fill,var(--accent));color:var(--on-accent);box-shadow:var(--accent-glow,none)"
                               : "background:var(--surface);border:1px solid var(--border);color:var(--body)")
      })),
      miniDraft: st.miniDraft,
      setMiniDraft: (e) => this.setState({miniDraft:e.target.value}),
      onMiniKey: (e) => { if (e.key === "Enter" && st.miniDraft.trim()) this.askMini(st.miniDraft.trim()); },
      sendMini: () => { if (st.miniDraft.trim()) this.askMini(st.miniDraft.trim()); },

      /* agent builder */
      builderOpen: st.builderOpen,
      closeBuilder: () => { clearInterval(this._trainTimer); this.setState({builderOpen:false, training:false}); },
      openBuilder: () => this.setState({page:"Agents", builderOpen:true, builderMode:"new", trained:false, training:false, trainPhase:0, briefThread:[], briefDraft:"", briefPicks:{}, tuneThread:[], tuneDraft:"", sysPrompt:undefined,
        agentSpec:{name:"", shape:"crown-pebble", tint:"#191c1f", persona:"", personality:"Straight-talking",
               answer:"Short answers", context:["Customers","Jobs"], skills:["Search records","Summarise activity"], tasks:[]}}),
      openBuilderForAgent: () => this.setState({builderOpen:true, builderMode:"tune", trained:true, training:false, trainPhase:0, briefThread:[], briefDraft:"", briefPicks:{}, tuneThread:[], tuneDraft:"", sysPrompt:undefined,
        agentSpec:{name:activeAgent.name, shape:activeAgent.shape || "crown-pebble", tint:activeAgent.tint || "#191c1f",
               persona:activeAgent.role, personality:"Straight-talking", answer:"Short answers",
               context:["Customers","Jobs","Quotations"], skills:["Search records","Summarise activity","Draft email"], tasks:[]}}),
      draftAgent: {name:st.agentSpec.name, persona:st.agentSpec.persona,
        shape:st.agentSpec.shape, tint:st.agentSpec.tint, state:"working",
        shapeLabel: (FACE_SHAPES.find(s => s[0] === st.agentSpec.shape) || FACE_SHAPES[0])[1]},
      builderHint: st.builderMode === "tune" ? "INSTRUCTIONS DRAFTED · DEMO" : "NEW AGENT · NOT SAVED YET",
      isNewAgent: st.builderMode !== "tune",
      syncStats: [
        {value:String(ONTO_NODES.filter(n => n[1] !== "predicate").length), label:"RECORD TYPES"},
        {value:String(data.customers.length + data.jobs.length + data.enquiries.length + data.appointments.length + data.quotes.length + data.invoices.length), label:"DEMO RECORDS"},
        {value:"Demo", label:"DATA SOURCE"}
      ],
      sysPrompt: this.systemPrompt(),
      setSysPrompt: (e) => this.setState({sysPrompt:e.target.value}),
      sysMeta: "DRAFTED IN THIS DEMO",
      sysTokens: String(Math.max(1, Math.round(this.systemPrompt().length / 4))).replace(/\B(?=(\d{3})+$)/g, ",") + " tokens",
      sysLines: this.systemPrompt().split("\n").length + " lines",
      sysEdited: st.sysPrompt !== undefined && st.sysPrompt !== null,
      sysClean: st.sysPrompt === undefined || st.sysPrompt === null,
      revertPrompt: () => this.setState({sysPrompt:null, tuneThread:[]}),
      retrain: () => this.startTraining(),
      tuneCountLabel: (st.tuneThread || []).filter(m => m.role === "you").length + " change"
        + ((st.tuneThread || []).filter(m => m.role === "you").length === 1 ? "" : "s"),
      /* Concrete starting points beat an instruction paragraph — one tap writes
         the line into the prompt the same way typing it would. */
      quickTunes: [
        "Always give the job number first",
        "Leave prices out of customer messages",
        "Flag anything overdue to Ali first",
        "Keep answers to three sentences"
      ].map(q => ({label:q, apply: () => { this.setState({tuneDraft:q}, () => this.sendTune()); }})),
      tuneDraft: st.tuneDraft || "",
      setTuneDraft: (e) => this.setState({tuneDraft:e.target.value}),
      onTuneKey: (e) => { if (e.key === "Enter" && !e.shiftKey){ e.preventDefault(); this.sendTune(); } },
      sendTune: () => this.sendTune(),
      hasTuneThread: (st.tuneThread || []).length > 0,
      tuneThread: (st.tuneThread || []).map(m => ({
        text:m.text,
        rowStyle: "display:flex;justify-content:" + (m.role === "you" ? "flex-end" : "flex-start") + ";animation:expandIn .3s var(--ease) both",
        bubbleStyle: "max-width:94%;padding:8px 11px;border-radius:var(--r-sm,9px);font-size:12px;line-height:1.45;"
          + (m.role === "you"
              ? "background:var(--surface-strong);border:1px solid var(--border);color:var(--ink);border-bottom-right-radius:5px"
              : "background:var(--accent-faint);border:1px solid var(--accent-line);color:var(--ink);border-bottom-left-radius:5px")
      })),
      setAgentName: (e) => this.setSpec({name:e.target.value}),
      setPersona: (e) => this.setSpec({persona:e.target.value}),
      faceChoices: FACE_SHAPES.map(sh => {
        const on = st.agentSpec.shape === sh[0];
        return {shape:sh[0], label:sh[1], state:"working", tint:st.agentSpec.tint,
          style: "display:flex;align-items:center;justify-content:center;padding:6px;border-radius:8px;cursor:pointer;"
            + "transition:background .2s var(--ease),border-color .2s var(--ease),transform .2s var(--ease);"
            + (on ? "background:var(--accent-faint);border:1px solid var(--accent);transform:translateY(-1px)"
                  : "background:var(--surface);border:1px solid var(--border)"),
          pick: () => this.setSpec({shape:sh[0]})};
      }),
      tintChoices: FACE_TINTS.map(t => {
        const on = st.agentSpec.tint === t[0];
        // The swatch is the shell colour the face wears in every theme.
        return {label:t[1],
          style: "width:32px;height:32px;border-radius:var(--r-ctl,11px);cursor:pointer;padding:0;"
            + "background:" + t[2] + ";"
            + "transition:transform .2s var(--ease),border-color .2s var(--ease);"
            + (on ? "border:2px solid var(--accent);transform:scale(1.08)" : "border:1px solid var(--border)"),
          pick: () => this.setSpec({tint:t[0]})};
      }),
      personalities: PERSONALITIES.map(p => ({label:p, style:chip(st.agentSpec.personality === p), pick: () => this.setSpec({personality:p})})),
      answerStyles: ANSWER_STYLES.map(a => ({label:a, style:chip(st.agentSpec.answer === a), pick: () => this.setSpec({answer:a})})),
      /* ---- skills: every registered tool in one list. Context is not a choice —
         an agent reads the whole ontology, and anything with an effect still
         waits for a yes, so grouping by effect earned nothing here. ---- */
      skills: SKILL_DEFS.map(d => {
        const on = st.agentSpec.skills.indexOf(d[0]) > -1;
        return {label:d[0], style: chip(on), toggle: () => this.toggleSpecList("skills", d[0])};
      }),
      skillCount: st.agentSpec.skills.length + " of " + SKILL_DEFS.length + " granted",
      grantAllSkills: () => this.setState(prev => ({agentSpec: Object.assign({}, prev.agentSpec,
        {skills: prev.agentSpec.skills.length === SKILL_DEFS.length ? [] : SKILL_DEFS.map(d => d[0])})})),
      grantAllSkillsLabel: st.agentSpec.skills.length === SKILL_DEFS.length ? "Clear all" : "Grant all",

      /* ---- the brief: you say the job, it asks the follow-ups ---- */
      briefDraft: st.briefDraft || "",
      briefPlaceholder: (st.briefThread || []).length ? "Answer, or add another job" : "What do you want this agent to do?",
      setBriefDraft: (e) => this.setState({briefDraft:e.target.value}),
      onBriefKey: (e) => { if (e.key === "Enter" && !e.shiftKey){ e.preventDefault(); this.sendBrief(); } },
      sendBrief: () => this.sendBrief(),
      briefEmpty: (st.briefThread || []).length === 0,
      briefThread: (st.briefThread || []).map((m, i) => {
        if (m.kind === "card"){
          const q = BRIEF_QUESTIONS[m.q];
          const picks = st.briefPicks[m.q] || [];
          return {isCard:true, isMsg:false, title:q.title, sub:q.sub,
            live: !m.done, answered: m.done === true,
            answerSummary: picks.length ? picks.join(", ") : "Skipped",
            rowStyle: "animation:expandIn .3s var(--ease) both",
            cardStyle: "width:100%;background:var(--surface-strong);border:1px solid var(--border);border-radius:var(--card-r,18px);overflow:hidden;"
              + (m.done ? "opacity:.72" : ""),
            confirmLabel: picks.length ? "Use these " + picks.length : "Skip",
            confirm: () => { if (!m.done) this.confirmBrief(m.q); },
            options: q.options.map((o, oi) => {
              const on = picks.indexOf(o[0]) > -1;
              return {key: String.fromCharCode(65 + oi), label:o[0], meta:o[1],
                style: "display:flex;align-items:center;gap:11px;width:100%;padding:10px 12px;border:0;"
                  + (oi ? "border-top:1px solid var(--border);" : "")
                  + "background:" + (on ? "var(--accent-faint)" : "none") + ";cursor:pointer;text-align:left;"
                  + "transition:background .16s var(--ease)",
                keyStyle: "flex:none;width:20px;height:20px;border-radius:7px;display:flex;align-items:center;justify-content:center;"
                  + "font-family:" + MONO + ";font-size:9.5px;"
                  + (on ? "background:var(--accent-fill,var(--accent));color:var(--on-accent);box-shadow:var(--accent-glow,none)" : "background:var(--surface-2);color:var(--faint)"),
                labelStyle: "display:block;font-size:13px;color:" + (on ? "var(--ink)" : "var(--body)"),
                pick: () => { if (!m.done) this.pickBrief(m.q, o[0]); }};
            })};
        }
        return {isCard:false, isMsg:true, text:m.text,
          rowStyle: "display:flex;justify-content:" + (m.role === "you" ? "flex-end" : "flex-start") + ";animation:expandIn .3s var(--ease) both",
          bubbleStyle: "max-width:82%;padding:10px 14px;border-radius:var(--card-r,18px);font-size:13px;line-height:1.5;"
            + (m.role === "you"
                ? "background:var(--surface-strong);border:1px solid var(--border);color:var(--ink);border-bottom-right-radius:6px"
                : "background:var(--accent-faint);border:1px solid var(--accent-line);color:var(--ink);border-bottom-left-radius:6px")};
      }),
      briefTasks: (st.agentSpec.tasks || []).map((t, i) => ({
        title:t.title, meta:t.meta,
        remove: () => this.setState(prev => ({agentSpec: Object.assign({}, prev.agentSpec,
          {tasks: prev.agentSpec.tasks.filter((_, k) => k !== i)})}))
      })),
      hasTasks: (st.agentSpec.tasks || []).length > 0,
      taskCount: (st.agentSpec.tasks || []).length + " job" + ((st.agentSpec.tasks || []).length === 1 ? "" : "s") + " briefed",

      /* ---- training run ---- */
      trainTitle: st.training ? "Training preview" : st.trained ? "Instructions drafted" : "Train from the demo records",
      trainBody: st.training
        ? TRAIN_PHASES[Math.min(st.trainPhase || 0, TRAIN_PHASES.length - 1)][0]
        : st.trained
          ? "It drafted its instructions from the demo records. This is a preview: no model is trained."
          : "It reads the demo records and drafts its own instructions. This is a preview: no model is trained.",
      trainLabel: st.training ? "Training…" : st.trained ? "Retrain" : "Train agent",
      trainBusy: st.training === true,
      trainIdle: st.training !== true,
      trainPct: Math.round(((st.trainPhase || 0) / TRAIN_PHASES.length) * 100) + "%",
      trainPhaseLabel: st.training
        ? "PHASE " + Math.min((st.trainPhase || 0) + 1, TRAIN_PHASES.length) + " OF " + TRAIN_PHASES.length
        : "READY",
      train: () => this.startTraining(),
      trainSteps: st.trained || st.training,
      trainLog: TRAIN_PHASES.slice(0, st.training ? (st.trainPhase || 0) : TRAIN_PHASES.length).map((p, i) => ({
        text:p[0], meta:p[1], dot:LIME,
        rowStyle: "display:flex;align-items:center;gap:10px;animation:expandIn .28s var(--ease) both"
      })),
      builderFooter: (() => {
        const jobs = (st.agentSpec.tasks || []).length;
        return "Demo records · selected skills · "
          + (jobs ? jobs + " job" + (jobs === 1 ? "" : "s") + " briefed" : "nothing briefed yet")
          + " · anything with an effect waits for approval";
      })(),
      saveLabel: st.builderMode === "tune" ? "Save changes" : "Create agent",
      saveAgent: () => this.setState(prev => {
        if (prev.builderMode === "tune") return {builderOpen:false};
        const name = prev.agentSpec.name.trim() || "New agent";
        const id = "a" + Date.now();
        return {builderOpen:false, agentId:id,
          agents: [{id, name, shape:prev.agentSpec.shape, tint:prev.agentSpec.tint, state:"idle", role:prev.agentSpec.persona || prev.agentSpec.personality + " · " + prev.agentSpec.answer.toLowerCase(),
            when:"now", preview:"ready when you are.",
            thread:[{kind:"stamp", text:"Just now"},
              {kind:"agent", text: prev.trained
                ? "Ready. I drafted my instructions from the demo records. What should I pick up first?"
                : "Created for this session. Train me from the demo records when you are ready."}]}].concat(prev.agents)};
      }),
      headerFieldStyle: "display:none",
      barOpen: st.barOpen,
      railShut: !railOpen,
      // One colour from App.tsx repaints the Records wash (and the New record
      // dialog). It is blended into the theme's own --bg, so the same colour
      // reads right in dark and light themes. Unset keeps the theme gradient.
      rootVars: this.props.recordsBackdrop ? (() => {
        const c = this.props.recordsBackdrop;
        const m = (pct) => "color-mix(in oklab, " + c + " " + pct + "%, var(--bg))";
        return {"--hero-grad": "linear-gradient(180deg," + m(10) + " 0%," + m(28) + " 20%," + m(55) + " 42%," + m(90) + " 62%," + m(48) + " 83%," + m(12) + " 100%)"};
      })() : undefined,
      pageDy: (st.navDir === -1 ? "-22px" : "22px"),
      pageSweepEl: React.createElement("span", {key:"sweep" + (st.navSeq || 0), style:{position:"absolute", left:0, right:0, top:0, height:1, zIndex:6, pointerEvents:"none",
        background:"linear-gradient(90deg,transparent,var(--accent) 40%,var(--accent) 60%,transparent)",
        animation:(st.navSeq ? "pageSweep .8s cubic-bezier(.4,0,.2,1) both" : "none"), opacity:(st.navSeq ? 1 : 0)}}),
      // Hover: the dot eases a few px right and deepens; the arrow slips out
      // through its right edge while a twin slides in from the left.
      setBtnIn: () => this.setState({setBtnHover:true}),
      setBtnOut: () => this.setState({setBtnHover:false}),
      // Hover: the dot un-rolls leftward into a darker capsule behind the label,
      // the mixer knobs slide to new levels, one sheen passes, the arrow swaps.
      setDotStyle: "position:absolute;z-index:1;right:5px;top:5px;bottom:5px;border-radius:999px;"
        + "background:var(--accent-soft);box-shadow:inset 0 0 0 1px var(--accent-line);"
        + "width:" + (st.setBtnHover ? "calc(100% - 10px)" : "36px") + ";"
        + "transition:width .62s cubic-bezier(.65,0,.15,1)",
      setSheen: "position:absolute;z-index:1;top:0;bottom:0;left:0;width:45%;pointer-events:none;"
        + "background:linear-gradient(100deg,transparent,rgba(255,255,255,.1),transparent);"
        + "transform:translateX(" + (st.setBtnHover ? "260%" : "-120%") + ") skewX(-18deg);"
        + "transition:" + (st.setBtnHover ? "transform .9s cubic-bezier(.3,0,.2,1) .1s" : "none"),
      setIconStyle: "position:relative;z-index:2;flex:none;overflow:visible;transition:color .4s var(--ease);color:" + (st.setBtnHover ? "var(--accent)" : "var(--dim)"),
      setKnobA: "transition:transform .55s cubic-bezier(.34,1.4,.5,1);transform:translateY(" + (st.setBtnHover ? "-6px" : "0") + ")",
      setKnobB: "transition:transform .55s cubic-bezier(.34,1.4,.5,1) .06s;transform:translateY(" + (st.setBtnHover ? "9px" : "0") + ")",
      setKnobC: "transition:transform .55s cubic-bezier(.34,1.4,.5,1) .12s;transform:translateY(" + (st.setBtnHover ? "-5px" : "0") + ")",
      setArrowA: "position:absolute;left:50%;top:50%;margin:-7.5px 0 0 -7.5px;"
        + "transform:translateX(" + (st.setBtnHover ? "22px" : "0") + ");opacity:" + (st.setBtnHover ? "0" : "1") + ";"
        + "transition:transform .45s cubic-bezier(.5,0,.2,1),opacity .3s var(--ease)",
      setArrowB: "position:absolute;left:50%;top:50%;margin:-7.5px 0 0 -7.5px;"
        + "transform:translateX(" + (st.setBtnHover ? "0" : "-22px") + ");opacity:" + (st.setBtnHover ? "1" : "0") + ";"
        + "transition:transform .45s cubic-bezier(.22,.9,.16,1) " + (st.setBtnHover ? ".08s" : "0s") + ",opacity .3s var(--ease) " + (st.setBtnHover ? ".08s" : "0s"),
      barLabel: st.barOpen ? "Collapse the bar" : "Expand the bar",
      barChevronStyle: "transition:transform .3s var(--ease);transform:rotate(" + (st.barOpen ? "0deg" : "180deg") + ")",
      toggleBar: () => this.setState(prev => ({barOpen: !prev.barOpen})),
      // Tabs size to their own labels; NavThumb measures, so equal tracks aren't needed.
      // Static look only. NavThumb measures the active tab and writes its own
      // width and offset, so long labels, counts or an overflowing group can't
      // push the pill off the tab it belongs to.
      // Light themes set --nav-thumb-* in pulse.css; the fallbacks are the dark look.
 results,
      settingsStyle: railStyle(page === "Settings") + ";animation:railIn .42s var(--ease) 300ms both",
      settingsGlyphStyle: glyphStyle(page === "Settings", st.hovered === "__settings"),
      // Live: renderVals reads the real clock every render, and a 1s ticker
      // (Home page only) is what makes a render happen when no one is typing.
      closeNotifs: () => this.setState({showNotifs:false}),
      homeSubline: "Here\u2019s what needs your attention across Rathmines Glass today.",
      approvalsPill: approvals(getState().data).length + " WAITING FOR YOUR APPROVAL",
      /* Home canvas: a decorative layer the user can switch, scoped to the
         empty chat view so it never competes with a live thread. */
      homeCanvasStyle: (() => {
        const bgs = {
          none: "",
          bloom: "background:radial-gradient(60% 48% at 50% 34%, var(--accent-faint), transparent 72%), radial-gradient(44% 38% at 16% 84%, rgba(255,255,255,.05), transparent 70%)",
          mist: "background:radial-gradient(52% 44% at 24% 22%, rgba(255,255,255,.07), transparent 70%), radial-gradient(56% 46% at 80% 76%, rgba(255,255,255,.05), transparent 72%)",
          grid: "background-image:linear-gradient(var(--border) 1px, transparent 1px),linear-gradient(90deg, var(--border) 1px, transparent 1px);background-size:56px 56px;mask-image:radial-gradient(62% 56% at 50% 46%, #000, transparent 78%);-webkit-mask-image:radial-gradient(62% 56% at 50% 46%, #000, transparent 78%)"
        };
        const key = st.homeBg || "bloom";
        const def = BG_DEFS.find(b => b.id === key);
        const css = def ? def.css : (st.homeBgCss || bgs[key] || "");
        return "position:absolute;top:-24px;bottom:-24px;left:-24px;right:-24px;z-index:0;pointer-events:none;overflow:hidden;opacity:"
          + (st.thread.length ? ".35" : "1") + ";transition:opacity .4s var(--ease);" + css;
      })(),
      toggleBgMenu: () => this.setState({bgGalleryOpen:true, bgSpot:null}),
      bgGallery: (() => {
        const cur = st.homeBg || "bloom";
        const ups = st.bgUploads || [];
        const cats = ["Signature","Gradient","Abstract","Your photos"];
        const active = st.bgCat || "Signature";
        const pickOf = (id, css) => () => this.setState({homeBg:id, homeBgCss: css === undefined ? null : css});
        let tiles;
        if (active === "Your photos"){
          tiles = ups.map((u, i) => ({
            id:"up" + i, name:"Photo " + (i + 1), isUpload:false,
            thumbStyle:"position:absolute;inset:0;background:url(" + u + ") center/cover",
            on: cur === "up" + i,
            pick: pickOf("up" + i, "background:url(" + u + ") center/cover")}));
        } else {
          tiles = BG_DEFS.filter(b => b.cat === active).map(b => ({
            id:b.id, name:b.name, isUpload:false,
            thumbStyle:"position:absolute;inset:0;" + b.thumb,
            on: cur === b.id,
            pick: pickOf(b.id, b.css)}));
        }
        const spot = st.bgSpot;
        return {
          open: !!st.bgGalleryOpen,
          close: () => this.setState({bgGalleryOpen:false, bgSpot:null}),
          cats: cats.map(c => ({label:c, count: c === "Your photos" ? String(ups.length) : String(BG_DEFS.filter(b => b.cat === c).length),
            style:"height:30px;padding:0 13px;border-radius:var(--r-ctl,10px);cursor:pointer;font-size:12.5px;white-space:nowrap;transition:background .2s var(--ease),color .2s var(--ease),border-color .2s var(--ease);"
              + (c === active ? "background:var(--accent);border:1px solid var(--accent);color:var(--on-accent);font-weight:500"
                              : "background:var(--surface-2);border:1px solid var(--border);color:var(--dim)"),
            pick: () => this.setState({bgCat:c})})),
          isPhotos: active === "Your photos",
          emptyPhotos: active === "Your photos" && ups.length === 0,
          tiles,
          currentName: (BG_DEFS.find(b => b.id === cur) || {}).name || (cur.indexOf("up") === 0 ? "Your photo" : "None"),
          heroStyle: "position:absolute;inset:0;" + ((BG_DEFS.find(b => b.id === cur) || {}).thumb || (st.homeBgCss || "background:var(--surface-2)")),
          /* the spotlight follows the pointer across the whole grid */
          onMove: (e) => {
            const r = e.currentTarget.getBoundingClientRect();
            this.setState({bgSpot:{x: Math.round(e.clientX - r.left), y: Math.round(e.clientY - r.top)}});
          },
          onLeave: () => this.setState({bgSpot:null}),
          spotStyle: "position:absolute;inset:0;z-index:2;pointer-events:none;transition:opacity .3s var(--ease);opacity:"
            + (spot ? "1" : "0") + ";background:radial-gradient(220px circle at "
            + (spot ? spot.x + "px " + spot.y + "px" : "50% 50%")
            + ", var(--accent-faint), transparent 72%)",
          onUpload: (e) => { this.readBgFile(e.target.files && e.target.files[0]); e.target.value = ""; },
          onDragOver: (e) => { e.preventDefault(); if (!st.bgDrag) this.setState({bgDrag:true}); },
          onDragLeave: (e) => { e.preventDefault(); this.setState({bgDrag:false}); },
          onDrop: (e) => {
            e.preventDefault();
            this.setState({bgDrag:false});
            const dt = e.dataTransfer;
            const f = dt && dt.files && dt.files[0];
            if (f) this.readBgFile(f);
          },
          dragging: !!st.bgDrag,
          dropHint: st.bgDrag ? "Drop to use this image" : "Click to choose, drop a file, or paste"
        };
      })(),
      greetingPrefix: (() => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; })(),
      greetingName: PERSON[getState().ui.persona].name,
      enterSettings: (e) => this.hover("__settings", "Settings", "", e),
      leaveSettings: () => this.unhover("__settings"),
      // Always mounted: the resting state is the visible one, so the reveal is a
      // transition off a real style rather than an animation supplying the end frame.
      hoverLabel: {
        label: st.hoverLabel, hint: st.hoverHint,
        style: labelStyle(st.hovered !== null, st.hoverTop)
      },
      isChat: page === "Home",
      isBrief: page === "Brief",
      /* Home › Brief. Acting on an item writes the inbox and approval it is tied to as well. */
      brief: {
        done: st.briefingDone, resolved: st.resolved, approved: st.approved, openCount: briefOpen,
        markDone: (id, label, sync) => this.setState(prev => ({
          briefingDone: Object.assign({}, prev.briefingDone, {[id]: label}),
          resolved: sync && sync.inbox ? Object.assign({}, prev.resolved, {[sync.inbox]: true}) : prev.resolved,
          approved: sync && sync.approval ? Object.assign({}, prev.approved, {[sync.approval]: true}) : prev.approved
        })),
        ask: (q) => this.ask(q),
        openApproval: () => this.go("Approvals"),
        show: () => this.go("Brief"),
        listen: () => { this.setState({briefingAutoplay:true}); this.go("Brief"); },
        autoplay: !!st.briefingAutoplay,
        clearAutoplay: () => this.setState({briefingAutoplay:false})
      },
      isWork: page === "Work",
      isSettings: page === "Settings",
      heliosEmpty: st.thread.length === 0,
      threadOpen: st.thread.length > 0,
      threadTitle: st.thread.length ? st.thread[0].text : "",
      thread: st.thread.map((m, idx) => {
        const isHelios = m.role === "helios";
        // The reveal is derived from a word counter in state, so a re-render or a
        // hot reload can never leave a message stuck mid-stream.
        const text = isHelios ? m.full : m.text;
        const done = isHelios;

    return {
          isUser: m.role === "user", isHelios, text, typing:false,
          hasTool: isHelios, tool:m.tool || "", toolEffect: m.effect ? "· " + m.effect : "",
          toolDot: m.effect === "write" ? AMBER : LIME,
          hasTable: done && !!m.cols,
          cols:m.cols || [], tableCols: m.cols ? "1.6fr 1fr .85fr .9fr" : "1fr",
          rows:(m.rows || []).map(r => ({cells:r.map((v,i) => ({v, color: i===0 ? INK : DIM, font: i===0 ? "inherit" : MONO}))})),
          hasActions: done && !!(m.actions && m.actions.length),
          // An action with its own handler does the thing; one without asks its label.
          actions:(m.actions || []).map(a => ({label:a[0], bg:a[1] ? LIME : "none", color:a[1] ? "var(--on-accent)" : "var(--ink)", border:a[1] ? LIME : "var(--border)", run:() => a[2] ? a[2]() : this.ask(a[0])}))
        };
      }),
      paletteOpen: st.paletteOpen, showNotifs: st.showNotifs, query: st.query, draft: st.draft,
      noResults: results.length === 0,
      palScopes, hasQuery: q.length > 0, askPreview: q ? '"' + q + '"' : "",
 palPage, palFrequent, palRecentRows, palJump,
      palPageLabel: page.toUpperCase(),
      palHasRecent: recentRaw.length > 0,
      palClearRecent: () => this.setState({palRecent:[], palSel:0}),
      palFooter: q ? total + (total === 1 ? " RESULT" : " RESULTS") : "TYPE TO SEARCH EVERYTHING",
      askRowStyle: rowBase + (askActive ? ";background:var(--surface);box-shadow:inset 2px 0 0 var(--accent)" : ""),
      hoverAsk: () => { if (st.palSel !== 0) this.setState({palSel:0}); },
      askHelios: () => this.ask(q),
      clearQuery: () => this.setState({query:"", palSel:0}),
      setDraft: (e) => this.setState({draft:e.target.value}),
      onDraftKey: (e) => { if (e.key === "Enter" && !e.shiftKey){ e.preventDefault(); if (st.draft.trim()) this.ask(st.draft.trim()); } },
      onQueryKey: (e) => {
        const n = q ? total : homeCount, cur = q ? sel : homeSel;
        if (e.key === "ArrowDown" || (e.key === "Tab" && !e.shiftKey)){ e.preventDefault(); this.setState({palSel: n ? (cur + 1) % n : 0}); return; }
        if (e.key === "ArrowUp" || (e.key === "Tab" && e.shiftKey)){ e.preventDefault(); this.setState({palSel: n ? (cur - 1 + n) % n : 0}); return; }
        if (e.key === "Enter"){
          e.preventDefault();
          if ((e.metaKey || e.ctrlKey) && q) { this.ask(q); return; }
          const target = flat[q ? sel : homeSel];
          if (target) target();
          else if (q) this.ask(q);
        }
      },
      send: () => { if (st.draft.trim()) this.ask(st.draft.trim()); },
      newThread: () => { clearInterval(this._t); this.setState({thread:[], typed:0, draft:""}); },
      setQuery: (e) => this.setState({query:e.target.value, palSel:0}),
      openPalette: () => this.openPalette(),
      closePalette: () => this.setState({paletteOpen:false, query:"", palSel:0}),
      stop: (e) => e.stopPropagation(),
      theme: st.theme,
      themeLabel: st.theme === "light" ? "Switch to dark" : "Switch to light",
      /* The two glyphs are stacked and swapped, so the control shows which way
         it is going rather than redrawing a thin outline. */
      sunStyle: "position:absolute;inset:0;transition:transform .42s cubic-bezier(.16,1,.3,1),opacity .26s var(--ease);"
        + (st.theme === "light" ? "transform:none;opacity:1;color:var(--accent)" : "transform:rotate(-80deg) scale(.55);opacity:0"),
      moonStyle: "position:absolute;inset:0;transition:transform .42s cubic-bezier(.16,1,.3,1),opacity .26s var(--ease);"
        + (st.theme === "light" ? "transform:rotate(80deg) scale(.55);opacity:0" : "transform:none;opacity:1"),
      // Back from light returns to whichever dark theme you were on, not the base "dark".
      toggleTheme: () => this.setState(p => p.theme === "light"
        ? {theme: p.darkTheme || this.props.theme || "harbour"}
        : {theme: "light", darkTheme: p.theme}),
      toggleNotifs: () => this.setState({showNotifs:!st.showNotifs}),
      /* The top-bar island acts on the same inbox and approvals as Home, Briefing
         and Agents › Approvals, so a decision made there shows everywhere. */
      notify: {
        resolved: st.resolved, approved: st.approved,
        resolve: (key, approval) => this.setState(prev => ({
          resolved: Object.assign({}, prev.resolved, {[key]: true}),
          approved: approval ? Object.assign({}, prev.approved, {[approval]: true}) : prev.approved
        })),
        reopen: (key, approval) => this.setState(prev => {
          const resolved = Object.assign({}, prev.resolved), approved = Object.assign({}, prev.approved);
          delete resolved[key];
          if (approval) delete approved[approval];
          return {resolved, approved};
        }),
        go: (page, extra) => this.go(page, extra),
        ask: (q) => { this.setState({showNotifs:false}); this.ask(q); },
        close: () => this.setState({showNotifs:false})
      },
      /* Home: the widget rail steps away once a conversation starts, so the
         thread gets the full width — brought back on demand, not automatically. */
      showRail: st.thread.length === 0 || st.chatRailPinned,
      toggleChatRail: () => this.setState(prev => ({chatRailPinned: !prev.chatRailPinned})),
      chatRailLabel: st.chatRailPinned ? "Hide widgets" : "Widgets",
      composerTools: [
        {label:"Record an enquiry", icon:ICONS.inbox, go: () => setUi({enquiryForm:true})},
        {label:"Schedule measure-up", icon:ICONS.visits, go: () => goModule("schedule")},
        {label:"Review urgent jobs", icon:ICONS.health, go: () => {
          const urgent = liveJobs(getState().data).filter(j => j.blocked || j.urgency === "emergency" || j.urgency === "urgent");
          goModule("control", {ids: urgent.map(j => j.id), label:"Urgent and blocked jobs"});
        }},
        {label:"Operational diary", icon:ICONS.dash, go: () => goModule("schedule", {id:TODAY})}
      ],
      goSettings: () => this.go("Settings")
    };
  }
}
