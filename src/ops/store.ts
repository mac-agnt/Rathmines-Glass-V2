/* The one operating store. Every module and role view reads this copy of the
   records; every action writes back here, runs its automations and appends to
   Activity. Nothing leaves the browser: no email, payment or API call is made.
   State persists in localStorage until Reset demo. */
import { useSyncExternalStore } from "react";
import { addDays, addHours, addWorkdays, fmtDay, fromMs, ms, NOW, TODAY, type Iso } from "./clock";
import { BRANDS, DATA_VERSION, PERSON, qcChecks, seed, SUPPLIERS } from "./fixtures";
import {
  approvedSpec, conflictsFor, currentOrder, customerOf, depositPaid, findSlots, jobOf, jobValue, latestMeasurement, money, nextAppt,
  paidTotal, personName, priceLines, quoteOf, quoteTotals, stageIndex, STAGE_LABEL, suppliersOf, unitErrors, VISIT_LABEL, waitingSupplier,
} from "./selectors";
import type {
  Activity, Appointment, BrandId, Channel, GlassUnit, Job, Message, OpsData, PersonId, ProductionOrder, QuoteLine, Stage, Task, Urgency, VisitType,
} from "./types";

export type Role = "office" | "glazier" | "workshop";
export type Ref = { type: "job" | "customer" | "enquiry"; id: string };
export interface Toast { id: number; text: string; tone: "ok" | "warn" | "bad" }
export interface UiState {
  persona: PersonId;
  drawer: Ref | null;
  drawerTab: string;
  toasts: Toast[];
  /** set by a link so the destination page opens already filtered */
  focus: { page: string; ids?: string[]; label?: string; id?: string; seq: number } | null;
  enquiryForm: boolean;
}
export interface State { data: OpsData; ui: UiState }

const KEY = "rg-pulse-v2";
const freshUi = (persona: PersonId = "ali"): UiState => ({ persona, drawer: null, drawerTab: "overview", toasts: [], focus: null, enquiryForm: false });

function load(): State {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved?.data?.version === DATA_VERSION) return { data: saved.data, ui: freshUi(PERSON[saved.persona as PersonId] ? saved.persona : "ali") };
  } catch { /* storage blocked or corrupt: start fresh */ }
  return { data: seed(), ui: freshUi() };
}

let state = load();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const persist = () => {
  try { localStorage.setItem(KEY, JSON.stringify({ data: state.data, persona: state.ui.persona })); } catch { /* session only */ }
};
export const getState = () => state;
export const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const useOps = () => useSyncExternalStore(subscribe, getState, getState);

/* ── navigation bridge: PulseLogic registers the real router ──────────── */
type Router = (page: string, extra?: Record<string, unknown>) => void;
let router: Router = () => {};
export const registerRouter = (r: Router) => { router = r; };
/** Dashboards: control, desk, jobs, schedule, measure, quotes, workshop, supply, performance. */
export function goModule(id: string, focus?: { ids?: string[]; label?: string; id?: string }) {
  setUi({ drawer: null, focus: focus ? { page: id, ...focus, seq: Date.now() } : null });
  if (id === "customers") router("Records", { recSection: "contacts" });
  else router("Dashboard", { aspect: id });
}
export const goPage = (page: string, extra?: Record<string, unknown>) => { setUi({ drawer: null }); router(page, extra); };

export function setUi(patch: Partial<UiState>) {
  state = { ...state, ui: { ...state.ui, ...patch } };
  if (patch.persona) persist();
  emit();
}
export const openJob = (id: string, tab = "overview") => setUi({ drawer: { type: "job", id }, drawerTab: tab });
export const openCustomer = (id: string) => setUi({ drawer: { type: "customer", id }, drawerTab: "overview" });
export const closeDrawer = () => setUi({ drawer: null });
export const setPersona = (persona: PersonId) => setUi({ persona, drawer: null });
export const roleOf = (p: PersonId): Role => (PERSON[p].kind === "glazier" ? "glazier" : PERSON[p].kind === "workshop" ? "workshop" : "office");

let toastSeq = 0;
export function toast(text: string, tone: Toast["tone"] = "ok") {
  const id = ++toastSeq;
  setUi({ toasts: [...state.ui.toasts, { id, text, tone }].slice(-3) });
  setTimeout(() => setUi({ toasts: state.ui.toasts.filter((t) => t.id !== id) }), 4600);
}

/* ── internals ────────────────────────────────────────────────────────── */

type Ctx = { d: OpsData; at: Iso; id: (p: string) => string; log: (text: string, jobId?: string, kind?: Activity["kind"], actor?: string) => void; auto: (text: string, jobId?: string) => void };

/** Each action happens one demo minute after the last, so history stays ordered. */
function run(fn: (c: Ctx) => string | false | void): boolean {
  const d: OpsData = JSON.parse(JSON.stringify(state.data));
  d.clock += 1;
  const at = fromMs(ms(NOW) + d.clock * 60000);
  let failed = false;
  const ctx: Ctx = {
    d, at,
    id: (p) => `${p}-${++d.seq}`,
    log: (text, jobId, kind = "person", actor = personName(state.ui.persona)) => d.activity.push({ id: `AC-${++d.seq}`, at, actor, kind, text, jobId }),
    auto: (text, jobId) => d.activity.push({ id: `AC-${++d.seq}`, at, actor: "Pulse", kind: "automation", text, jobId }),
  };
  const res = fn(ctx);
  if (res === false) failed = true;
  if (failed) return false;
  state = { ...state, data: d };
  persist();
  emit();
  if (typeof res === "string") toast(res);
  return true;
}
const fail = (text: string) => { toast(text, "bad"); return false as const; };

function moveTo(c: Ctx, j: Job, stage: Stage, next: string, due: Iso, owner?: PersonId) {
  j.stage = stage;
  j.at[stage] = c.at;
  j.nextAction = next;
  j.nextDue = due;
  if (owner) j.ownerId = owner;
}
function setNext(j: Job, next: string, due: Iso) { j.nextAction = next; j.nextDue = due; }
const eod = (days: number): Iso => `${days ? addWorkdays(TODAY, days) : TODAY}T17:00`;
function task(c: Ctx, t: Omit<Task, "id" | "status">) { c.d.tasks.push({ ...t, id: c.id("T"), status: "open" }); }
function closeTasks(c: Ctx, match: (t: Task) => boolean) { c.d.tasks.forEach((t) => { if (t.status === "open" && match(t)) t.status = "done"; }); }
function draft(c: Ctx, j: Job, subject: string, body: string, channel: Message["channel"] = "email") {
  const cu = customerOf(c.d, j);
  const m: Message = { id: c.id("MSG"), jobId: j.id, customerId: cu.id, direction: "out", channel, to: channel === "sms" ? cu.phone : cu.email, subject, body, at: c.at, status: "draft", by: "Customer Communications Agent" };
  c.d.messages.push(m);
  return m;
}
const first = (name: string) => (/practice|owner|manager|pharmacist|household|residence|family/i.test(name) ? "there" : name.split(" ")[0]);
const sign = (j: Job) => `\n\nThanks,\n${personName(state.ui.persona)}\n${BRANDS[j.brand].name}`;
const spokenWhen = (date: string, start: string) => `${fmtDay(date).replace("Today", "today").replace("Tomorrow", "tomorrow")} at ${start}`;

function releaseOrder(c: Ctx, j: Job) {
  if (currentOrder(c.d, j.id)) return;
  const spec = approvedSpec(c.d, j.id);
  if (!spec) {
    c.auto("Work order held: no approved measurement revision", j.id);
    j.missing = [...new Set([...j.missing, "Approved measurements"])];
    return;
  }
  const po: ProductionOrder = {
    id: `WO-${j.id.slice(3)}${c.d.production.some((p) => p.jobId === j.id) ? "-" + c.id("R").slice(2) : ""}`, jobId: j.id, status: "queued", due: addWorkdays(TODAY, 5), specRev: spec.rev,
    units: spec.units.map((u) => ({ id: u.id, label: u.ref, size: `${u.width} x ${u.height}`, material: `${u.glass}, ${u.thickness}`, qty: u.qty, done: false })),
    checks: qcChecks(), materials: [...new Set(spec.units.map((u) => `${u.glass}, ${u.thickness}`))], releasedAt: c.at,
  };
  c.d.production.push(po);
  if (j.route === "supplier" && !suppliersOf(c.d, j.id).length) {
    const u = spec.units[0];
    c.d.supplierOrders.push({ id: c.id("SO"), jobId: j.id, supplier: SUPPLIERS[0], item: `${u.glass} component`, spec: `${u.width} x ${u.height}, ${u.thickness}`, qty: u.qty, cost: Math.round(jobValue(c.d, j) * 0.24), status: "to_order", requiredBy: addWorkdays(TODAY, 3), expected: addWorkdays(TODAY, 4) });
    c.auto("Supplier component identified: purchase order ready to raise", j.id);
  }
  c.auto(`Deposit rules met: work order ${po.id} released to the workshop`, j.id);
}

/* ── automations that run on a sweep ──────────────────────────────────── */

/** A job past its stage deadline raises one exception entry per stage. */
export function sweepDeadlines() {
  const late = state.data.jobs.filter((j) => !j.cancelled && j.stage !== "complete" && ms(j.nextDue) < ms(NOW) &&
    !state.data.activity.some((a) => a.jobId === j.id && a.text.startsWith(`Exception raised: ${STAGE_LABEL[j.stage]}`)));
  if (!late.length) return;
  run((c) => late.forEach((j) => c.auto(`Exception raised: ${STAGE_LABEL[j.stage]} deadline passed. ${j.nextAction}`, j.id)));
}

/* ── actions ──────────────────────────────────────────────────────────── */

export interface EnquiryForm {
  name: string; phone: string; email: string; location: string; service: string; brand: BrandId; urgency: Urgency;
  availability: string; body: string; channel: Channel;
}

const digits = (s: string) => s.replace(/\D/g, "");
/** An existing customer with the same phone, email or name, across all three brands. */
export function findDuplicate(d: OpsData, f: { name: string; phone: string; email: string }) {
  const p = digits(f.phone), e = f.email.trim().toLowerCase(), n = f.name.trim().toLowerCase();
  return d.customers.find((c) => (p.length > 6 && digits(c.phone) === p) || (e && c.email.toLowerCase() === e) || (n.length > 3 && c.name.toLowerCase() === n));
}

/** Only damage that leaves a property open or dangerous is an emergency. */
export function classify(text: string): { urgency: Urgency; service: string; why: string } {
  const t = text.toLowerCase();
  const open = /(smashed|shattered|broken in|break-?in|glass (is )?(gone|missing)|hole|can'?t (be )?lock|unsecured|open to the street|vandal)/.test(t);
  const minor = /(crack|chip|misted|fog|condensation|scratch)/.test(t);
  const service = /mirror/.test(t) ? "Mirrors" : /sash|heritage|victorian|slim/.test(t) ? "Heritage slim glazing" : /stain|leaded/.test(t) ? "Stained glass" : /balustrade/.test(t) ? "Balustrades" : /table/.test(t) ? "Tabletops" : /misted|double/.test(t) ? "Double glazing" : open ? "Emergency glazing" : "Repair";
  if (open) return { urgency: "emergency", service: "Emergency glazing", why: "Glass missing or the property cannot be secured." };
  if (minor) return { urgency: "standard", service, why: "Damaged but in place and secure. Not an emergency." };
  return { urgency: /(today|urgent|asap)/.test(t) ? "urgent" : "standard", service, why: "No sign of an open or unsafe property." };
}

function createJob(c: Ctx, e: OpsData["enquiries"][number]) {
  const dup = e.customerId ? c.d.customers.find((x) => x.id === e.customerId) : findDuplicate(c.d, e);
  const customer = dup || { id: c.id("C"), name: e.name, type: "Homeowner" as const, contact: e.name, phone: e.phone, email: e.email };
  if (!dup) c.d.customers.push(customer);
  let property = c.d.properties.find((p) => p.customerId === customer.id && (!e.location || `${p.address}, ${p.area}`.toLowerCase().includes(e.location.split(",")[0].toLowerCase())));
  if (!property) {
    property = { id: c.id("P"), customerId: customer.id, address: e.location.split(",")[0] || "Address to confirm", area: e.location.split(",").slice(1).join(",").trim() || "Dublin", access: "" };
    c.d.properties.push(property);
  }
  const top = Math.max(1062, ...c.d.jobs.map((j) => +j.id.slice(3)));
  const emergency = e.urgency === "emergency";
  const service = e.service;
  const j: Job = {
    id: `RG-${top + 1}`, brand: e.brand, customerId: customer.id, propertyId: property.id, title: e.subject, service, description: e.body, stage: "enquiry", urgency: e.urgency,
    ownerId: state.ui.persona, glaziers: [], nextAction: emergency ? "Approve a dispatch plan" : "Book the measure-up", nextDue: emergency ? addHours(c.at, 0.5) : eod(1), at: { enquiry: c.at },
    estimate: emergency ? 148000 : 60000, visitMins: emergency ? 120 : 60, crew: emergency ? 2 : 1,
    skills: emergency ? ["shopfront"] : /Heritage/.test(service) ? ["heritage"] : /Stained/.test(service) ? ["stained"] : ["survey"],
    equipment: emergency ? ["Board-up kit", "Glass rack van", "Suction lifters"] : ["Laser measure"], route: "in-house",
    art: /Mirror/.test(service) ? "mirror" : /Heritage/.test(service) ? "sash" : /Stained/.test(service) ? "stained" : emergency ? "shopfront" : /Balustrade/.test(service) ? "balustrade" : /Table/.test(service) ? "tabletop" : "dgu",
    missing: [!e.phone && "Phone number", !e.location && "Address", !e.availability && !emergency && "Preferred times"].filter(Boolean) as string[],
  };
  c.d.jobs.push(j);
  e.status = "converted";
  e.jobId = j.id;
  e.customerId = customer.id;
  c.d.messages.filter((m) => m.enquiryId === e.id).forEach((m) => { m.jobId = j.id; m.customerId = customer.id; });
  closeTasks(c, (t) => t.enquiryId === e.id);
  c.log(`${dup ? "Linked to existing customer " + customer.name : "New customer " + customer.name}. Job ${j.id} created`, j.id);
  if (emergency) proposePlan(c, j);
  return j;
}

/** The earliest emergency window for a qualified pair, and what it would displace. */
function proposePlan(c: Ctx, j: Job): boolean {
  c.d.plans.filter((p) => p.jobId === j.id && p.status === "proposed").forEach((p) => (p.status = "rejected"));
  const start = "09:45", date = TODAY;
  const crew: PersonId[] = ["phil", "sean"];
  if (crew.some((p) => c.d.absences.some((a) => a.personId === p && a.date === date))) return false;
  const clashes = conflictsFor(c.d, { date, start, mins: j.visitMins, crew }).map((x) => x.appt).filter(Boolean) as Appointment[];
  const unique = [...new Map(clashes.filter((a) => a.status === "booked").map((a) => [a.id, a])).values()];
  const scratch: OpsData = JSON.parse(JSON.stringify(c.d));
  scratch.appointments.push({ id: "scratch", jobId: j.id, type: "emergency", date, start, mins: j.visitMins, crew, status: "booked" });
  let stuck = 0;
  const moves = unique.flatMap((a) => {
    const job = jobOf(c.d, a.jobId)!;
    const slot = findSlots(scratch, { mins: a.mins, crew: a.crew.length, skills: a.type === "measure" ? ["survey"] : job.skills }, 1, `${TODAY}T11:30`, a.id)[0];
    if (!slot) { stuck++; return []; }
    const s = scratch.appointments.find((x) => x.id === a.id)!;
    Object.assign(s, { date: slot.date, start: slot.start, crew: slot.crew });
    return [{ apptId: a.id, date: slot.date, start: slot.start, crew: slot.crew }];
  });
  const onsite = conflictsFor(c.d, { date, start, mins: j.visitMins, crew }).filter((x) => x.appt?.status === "onsite");
  c.d.plans.push({ id: c.id("PL"), jobId: j.id, date, start, mins: j.visitMins, crew, moves, status: "proposed", createdAt: c.at,
    reason: `Phil and Sean both hold shopfront skills and can be on site by ${start}.${onsite.length ? " Phil goes straight there; Sean joins when the current fitting finishes." : ""}${stuck ? ` ${stuck} appointment(s) have no free alternative and need a manual move.` : ""}` });
  c.log(`Proposed emergency dispatch at ${start}. ${moves.length} appointment${moves.length === 1 ? "" : "s"} affected. Waiting for approval`, j.id, "agent", "Dispatch Agent");
  return true;
}

export const actions = {
  reset() {
    state = { data: seed(), ui: freshUi(state.ui.persona) };
    persist();
    emit();
    toast("Demo records reset to Thursday 12 November, 09:00");
  },

  /* enquiries */
  logEnquiry(f: EnquiryForm, convert: boolean) {
    if (!f.name.trim() || !f.body.trim()) return fail("Add a name and what the caller needs");
    if (!f.phone.trim() && !f.email.trim()) return fail("Add a phone number or an email");
    let jobId = "", enquiryId = "";
    const ok = run((c) => {
      const dup = findDuplicate(c.d, f);
      const e = { id: c.id("E"), ...f, subject: f.body.split(/[.\n]/)[0].slice(0, 70), at: c.at, status: "new" as const, ownerId: state.ui.persona, customerId: dup?.id, callbackDue: eod(0) };
      c.d.enquiries.unshift(e);
      enquiryId = e.id;
      c.log(`Recorded ${f.channel} enquiry from ${f.name}`, undefined, "person");
      if (convert) { jobId = createJob(c, c.d.enquiries[0]).id; return `${jobId} created for ${f.name}`; }
      task(c, { title: `Call ${f.name} back`, ownerId: state.ui.persona, due: eod(0), enquiryId: e.id, source: "New enquiry automation", kind: "callback" });
      c.auto(`Callback task assigned for ${f.name}`);
      return `Enquiry saved. Callback assigned to ${personName(state.ui.persona)}`;
    });
    return ok ? { jobId, enquiryId } : false;
  },
  /** Journey A: a completely smashed shopfront rings in. */
  simulateEmergencyCall() {
    const existing = state.data.enquiries.find((e) => e.name === "Liffey Bakehouse");
    if (existing) { toast("That emergency call is already on the desk", "warn"); return existing.id; }
    let id = "";
    run((c) => {
      id = c.id("E");
      c.d.enquiries.unshift({ id, channel: "phone", brand: "RG", name: "Liffey Bakehouse", phone: "01 000 6604", email: "liffey.bakehouse@example.ie", location: "41 Camden Street, Dublin 2", service: "Emergency glazing", urgency: "emergency",
        availability: "On site now", subject: "Shopfront completely smashed", body: "Shopfront completely smashed overnight. Glass is gone, the shop is open to the street and cannot be locked. Roughly 2.4 m by 2.1 m.", at: c.at, status: "new", ownerId: state.ui.persona, callbackDue: addHours(c.at, 0.25) });
      c.log("Incoming call (simulated): shopfront completely smashed on Camden Street. Classified as emergency", undefined, "agent", "Enquiry Agent");
    });
    return id;
  },
  simulateMissedCall() {
    run((c) => {
      const id = c.id("E");
      const who = ["Noel Brady", "Siobhán Reilly", "Peter Quinlan", "Marta Nowak"][c.d.enquiries.length % 4];
      c.d.enquiries.unshift({ id, channel: "missed", brand: "RG", name: who, phone: `087 000 ${String(2000 + c.d.seq)}`, email: "", location: "", service: "Unknown", urgency: "standard", availability: "", subject: "Missed call", body: "Missed call. No voicemail.", at: c.at, status: "new", ownerId: state.ui.persona, callbackDue: addHours(c.at, 1) });
      task(c, { title: `Call ${who} back (missed call)`, ownerId: state.ui.persona, due: addHours(c.at, 1), enquiryId: id, source: "Missed enquiry automation", kind: "callback" });
      c.auto(`Missed call from ${who}: callback task assigned to ${personName(state.ui.persona)}`);
      return "Missed call logged and callback assigned";
    });
  },
  completeCallback(enquiryId: string, outcome: string) {
    return run((c) => {
      const e = c.d.enquiries.find((x) => x.id === enquiryId)!;
      e.status = e.jobId ? "linked" : "closed";
      closeTasks(c, (t) => t.enquiryId === enquiryId);
      const j = jobOf(c.d, e.jobId);
      if (j && j.stage === "enquiry") setNext(j, "Book the measure-up", eod(1));
      c.log(`Called ${e.name}: ${outcome}`, e.jobId);
      return "Callback closed";
    });
  },
  assignEnquiry(enquiryId: string, ownerId: PersonId) {
    return run((c) => {
      const e = c.d.enquiries.find((x) => x.id === enquiryId)!;
      e.ownerId = ownerId;
      c.d.tasks.filter((t) => t.enquiryId === enquiryId && t.status === "open").forEach((t) => (t.ownerId = ownerId));
      c.log(`Assigned ${e.name}'s enquiry to ${personName(ownerId)}`, e.jobId);
      return `Assigned to ${personName(ownerId)}`;
    });
  },
  linkEnquiry(enquiryId: string, jobId: string) {
    return run((c) => {
      const e = c.d.enquiries.find((x) => x.id === enquiryId)!;
      const j = jobOf(c.d, jobId)!;
      e.jobId = jobId; e.customerId = j.customerId; e.status = "linked";
      closeTasks(c, (t) => t.enquiryId === enquiryId && t.kind === "callback");
      c.log(`Linked ${e.name}'s message to ${jobId}`, jobId);
      return `Linked to ${jobId}`;
    });
  },
  convertEnquiry(enquiryId: string, patch: { urgency?: Urgency; brand?: BrandId; service?: string } = {}) {
    let jobId = "";
    const ok = run((c) => {
      const e = c.d.enquiries.find((x) => x.id === enquiryId)!;
      if (e.jobId) return fail("Already linked to a job");
      Object.assign(e, patch);
      jobId = createJob(c, e).id;
      return `${jobId} created`;
    });
    return ok ? jobId : "";
  },
  sendReply(enquiryId: string, body: string) {
    return run((c) => {
      const e = c.d.enquiries.find((x) => x.id === enquiryId)!;
      if (!body.trim()) return fail("The reply is empty");
      c.d.messages.push({ id: c.id("MSG"), enquiryId, jobId: e.jobId, customerId: e.customerId, direction: "out", channel: e.email ? "email" : "sms", to: e.email || e.phone, subject: "Re: " + e.subject, body, at: c.at, status: "sent", by: personName(state.ui.persona) });
      e.status = e.jobId ? "linked" : "closed";
      closeTasks(c, (t) => t.enquiryId === enquiryId && t.kind === "callback");
      c.log(`Sent a reply to ${e.name} (simulated, nothing left the browser)`, e.jobId);
      return "Reply recorded. Simulated send";
    });
  },

  /* jobs */
  assignOwner(jobId: string, ownerId: PersonId) {
    return run((c) => { const j = jobOf(c.d, jobId)!; j.ownerId = ownerId; c.d.tasks.filter((t) => t.jobId === jobId && t.status === "open").forEach((t) => (t.ownerId = ownerId)); c.log(`Owner changed to ${personName(ownerId)}`, jobId); return `${personName(ownerId)} owns ${jobId}`; });
  },
  setNextAction(jobId: string, next: string, due: Iso) {
    return run((c) => { const j = jobOf(c.d, jobId)!; if (!next.trim() || !due) return fail("A job needs a next action and a date"); setNext(j, next.trim(), due); c.log(`Next action: ${next.trim()}`, jobId); return "Next action updated"; });
  },
  addNote(jobId: string, text: string) {
    if (!text.trim()) return false;
    return run((c) => { c.log(text.trim(), jobId); return "Note added"; });
  },
  resolveMissing(jobId: string, item: string) {
    return run((c) => { const j = jobOf(c.d, jobId)!; j.missing = j.missing.filter((m) => m !== item); c.log(`Received: ${item}`, jobId); return "Information recorded"; });
  },
  unblock(jobId: string, note: string) {
    return run((c) => { const j = jobOf(c.d, jobId)!; j.blocked = undefined; setNext(j, note, eod(1)); c.log(`Blocker cleared. ${note}`, jobId); return "Blocker cleared"; });
  },
  cancelJob(jobId: string, reason: string) {
    return run((c) => {
      const j = jobOf(c.d, jobId)!;
      if (!reason.trim()) return fail("Give a reason for the cancellation");
      j.cancelled = reason.trim();
      c.d.appointments.filter((a) => a.jobId === jobId && a.status === "booked").forEach((a) => (a.status = "cancelled"));
      closeTasks(c, (t) => t.jobId === jobId);
      draft(c, j, "Your booking has been cancelled", `Hi ${first(customerOf(c.d, j).name)}, we have cancelled ${j.title.toLowerCase()} as discussed.${sign(j)}`);
      c.log(`Job cancelled: ${reason.trim()}`, jobId);
      return "Job cancelled. History kept";
    });
  },

  /* diary */
  book(jobId: string, v: { type: VisitType; date: string; start: string; mins: number; crew: PersonId[] }) {
    return run((c) => {
      const j = jobOf(c.d, jobId)!;
      if (!v.crew.length) return fail("Choose who is going");
      const clash = conflictsFor(c.d, v);
      if (clash.length) return fail(clash[0].label);
      if (v.type === "install" && j.stage !== "ready") return fail("Fitting can be booked once the job passes quality check");
      c.d.appointments.filter((a) => a.jobId === jobId && a.type === v.type && a.status === "booked").forEach((a) => (a.status = "cancelled"));
      c.d.appointments.push({ id: c.id("A"), jobId, ...v, status: "booked" });
      j.glaziers = [...new Set([...v.crew])];
      const when = spokenWhen(v.date, v.start);
      if (v.type === "install") setNext(j, `Fit ${when}`, `${v.date}T${v.start}`);
      else if (j.stage === "enquiry" || j.stage === "measure") moveTo(c, j, "measure", `${VISIT_LABEL[v.type]} ${when}`, `${v.date}T${v.start}`);
      else setNext(j, `${VISIT_LABEL[v.type]} ${when}`, `${v.date}T${v.start}`);
      closeTasks(c, (t) => t.jobId === jobId && (t.kind === "fitting" || t.kind === "callback" || (t.kind === "remake" && v.type === "remeasure")));
      draft(c, j, `Your ${VISIT_LABEL[v.type].toLowerCase()} is booked`, `Hi ${first(customerOf(c.d, j).name)}, we have you booked ${when}. ${v.crew.map(personName).join(" and ")} will call out.${sign(j)}`);
      c.log(`Booked ${VISIT_LABEL[v.type].toLowerCase()} ${when} with ${v.crew.map(personName).join(" and ")}`, jobId);
      return `Booked ${when}. Confirmation drafted`;
    });
  },
  reschedule(apptId: string, v: { date: string; start: string; crew: PersonId[] }) {
    return run((c) => {
      const a = c.d.appointments.find((x) => x.id === apptId)!;
      if (`${v.date}T${v.start}` < NOW) return fail("That time has already passed");
      const clash = conflictsFor(c.d, { ...v, mins: a.mins }, apptId);
      if (clash.length) return fail(clash[0].label);
      const j = jobOf(c.d, a.jobId)!;
      Object.assign(a, v);
      j.glaziers = v.crew;
      const when = spokenWhen(v.date, v.start);
      setNext(j, `${VISIT_LABEL[a.type]} ${when}`, `${v.date}T${v.start}`);
      draft(c, j, "Your appointment has moved", `Hi ${first(customerOf(c.d, j).name)}, we need to move your ${VISIT_LABEL[a.type].toLowerCase()} to ${when}. Reply if that does not suit.${sign(j)}`);
      c.log(`Moved ${VISIT_LABEL[a.type].toLowerCase()} to ${when}`, j.id);
      return "Moved. Customer message drafted";
    });
  },
  cancelAppointment(apptId: string) {
    return run((c) => {
      const a = c.d.appointments.find((x) => x.id === apptId)!;
      const j = jobOf(c.d, a.jobId)!;
      a.status = "cancelled";
      setNext(j, `Rebook the ${VISIT_LABEL[a.type].toLowerCase()}`, eod(1));
      draft(c, j, "Your appointment needs a new time", `Hi ${first(customerOf(c.d, j).name)}, your ${VISIT_LABEL[a.type].toLowerCase()} has been cancelled. We will be in touch with a new time.${sign(j)}`);
      c.log(`Cancelled ${VISIT_LABEL[a.type].toLowerCase()} on ${fmtDay(a.date)}`, j.id);
      return "Cancelled. Job returned to unscheduled";
    });
  },
  proposeEmergency(jobId: string) {
    return run((c) => (proposePlan(c, jobOf(c.d, jobId)!) ? "Dispatch plan prepared for approval" : fail("No shopfront crew is available today. Assign one by hand")));
  },
  approvePlan(planId: string) {
    return run((c) => {
      const p = c.d.plans.find((x) => x.id === planId)!;
      if (p.status !== "proposed") return fail("That plan has already been decided");
      const j = jobOf(c.d, p.jobId)!;
      // The diary may have changed since the plan was prepared: check every move again.
      const scratch: OpsData = JSON.parse(JSON.stringify(c.d));
      p.moves.forEach((m) => Object.assign(scratch.appointments.find((x) => x.id === m.apptId) || {}, { date: m.date, start: m.start, crew: m.crew }));
      const stale = p.moves.some((m) => { const a = scratch.appointments.find((x) => x.id === m.apptId); return !a || a.status !== "booked" || conflictsFor(scratch, a, a.id).length > 0; });
      if (stale) return fail("The diary changed since this plan was prepared. Prepare a new one");
      p.status = "approved";
      p.moves.forEach((m) => {
        const a = c.d.appointments.find((x) => x.id === m.apptId)!;
        const other = jobOf(c.d, a.jobId)!;
        Object.assign(a, { date: m.date, start: m.start, crew: m.crew });
        other.glaziers = m.crew;
        const when = spokenWhen(m.date, m.start);
        setNext(other, `${VISIT_LABEL[a.type]} ${when}`, `${m.date}T${m.start}`);
        draft(c, other, "A change to your appointment time", `Hi ${first(customerOf(c.d, other).name)}, an emergency call means we need to move your ${VISIT_LABEL[a.type].toLowerCase()} to ${when}. Sorry for the change. Reply if that does not suit.${sign(other)}`, "sms");
        c.log(`Rescheduled to ${when} to cover emergency ${j.id}. Customer notice drafted`, other.id);
      });
      c.d.appointments.push({ id: c.id("A"), jobId: j.id, type: "emergency", date: p.date, start: p.start, mins: p.mins, crew: p.crew, status: "booked", note: "Make safe, board up and measure" });
      j.glaziers = p.crew;
      moveTo(c, j, "measure", `Make safe and measure today ${p.start}`, `${p.date}T${p.start}`);
      j.releaseException = undefined;
      draft(c, j, "Our glaziers are on the way", `We have ${p.crew.map(personName).join(" and ")} due with you at about ${p.start} to make the shopfront safe and measure.${sign(j)}`, "sms");
      closeTasks(c, (t) => t.jobId === j.id);
      c.log(`Approved emergency dispatch: ${p.crew.map(personName).join(" and ")} at ${p.start}`, j.id);
      c.auto(`Assignment sent to the glazier view for ${p.crew.map(personName).join(" and ")}`, j.id);
      return "Diary updated. Notices drafted for your approval";
    });
  },
  rejectPlan(planId: string) {
    return run((c) => { const p = c.d.plans.find((x) => x.id === planId)!; p.status = "rejected"; c.log("Rejected the proposed dispatch plan. Diary unchanged", p.jobId); return "Plan rejected. Nothing moved"; });
  },

  /* site work */
  arrive(apptId: string) {
    return run((c) => {
      const a = c.d.appointments.find((x) => x.id === apptId)!;
      const j = jobOf(c.d, a.jobId)!;
      a.status = "onsite";
      if (a.date > TODAY) a.note = "Demo: recorded ahead of the booked day";
      if (a.type === "install") moveTo(c, j, "install", "Record installation completion", `${TODAY}T17:00`);
      c.log(`Arrived on site for ${VISIT_LABEL[a.type].toLowerCase()}`, j.id);
      return "Arrival recorded";
    });
  },
  completeInstall(apptId: string, photos: number, note: string) {
    return run((c) => {
      const a = c.d.appointments.find((x) => x.id === apptId)!;
      const j = jobOf(c.d, a.jobId)!;
      if (!photos) return fail("Add at least one completion photo");
      a.status = "done";
      const total = jobValue(c.d, j), left = total - paidTotal(c.d, j.id);
      c.log(`Installation complete. ${photos} photo${photos === 1 ? "" : "s"} attached${note ? ". " + note : ""}`, j.id);
      closeTasks(c, (t) => t.jobId === j.id && t.kind === "fitting");
      if (left <= 0) { moveTo(c, j, "complete", "None. Job complete.", c.at); return "Installed and fully paid"; }
      moveTo(c, j, "balance", `Collect the ${money(left)} balance`, eod(3));
      c.d.invoices.push({ id: c.id("INV"), jobId: j.id, kind: "balance", amount: left, status: "requested", issuedAt: c.at, due: eod(3), xeroRef: `INV-${j.id.slice(3)}B` });
      task(c, { title: `Follow up ${customerOf(c.d, j).name} balance`, ownerId: j.ownerId, due: eod(3), jobId: j.id, source: "Installation completed automation", kind: "balance" });
      draft(c, j, "Your balance invoice", `Hi ${first(customerOf(c.d, j).name)}, thanks for having us. The remaining balance of ${money(left)} is now due.${sign(j)}`);
      c.auto(`Balance of ${money(left)} requested in Xero (simulated)`, j.id);
      return `Installed. ${money(left)} balance requested`;
    });
  },
  completeAttend(apptId: string, note: string) {
    return run((c) => {
      const a = c.d.appointments.find((x) => x.id === apptId)!;
      a.status = "done";
      c.log(`${VISIT_LABEL[a.type]} finished${note ? ": " + note : ""}`, a.jobId);
      return "Visit closed";
    });
  },
  reportIssue(jobId: string, text: string) {
    if (!text.trim()) return fail("Describe the issue");
    return run((c) => {
      const j = jobOf(c.d, jobId)!;
      task(c, { title: `Site issue: ${text.trim()}`, ownerId: j.ownerId, due: addHours(c.at, 2), jobId, source: "Glazier report", kind: "general" });
      j.blocked = `Site issue: ${text.trim()}`;
      c.log(`Reported an issue: ${text.trim()}`, jobId);
      return "Issue sent to the office";
    });
  },

  /* measurements */
  submitMeasurement(jobId: string, units: GlassUnit[], extra: { installNotes: string; equipment: string[]; photos: number; by: PersonId }) {
    if (!units.length) return fail("Add at least one glass unit");
    const bad = units.map((u) => ({ u, e: unitErrors(u) })).find((x) => x.e.length);
    if (bad) return fail(`${bad.u.ref || "Unit"}: ${bad.e[0]}`);
    return run((c) => {
      const j = jobOf(c.d, jobId)!;
      const prev = latestMeasurement(c.d, jobId);
      c.d.measurements.filter((m) => m.jobId === jobId && m.status === "submitted").forEach((m) => (m.status = "superseded"));
      const rev = (prev?.rev || 0) + 1;
      c.d.measurements.push({ id: c.id("M"), jobId, rev, units, ...extra, at: c.at, status: "submitted" });
      c.d.appointments.filter((a) => a.jobId === jobId && a.type !== "install" && a.date === TODAY && a.status !== "cancelled").forEach((a) => (a.status = "done"));
      if (stageIndex(j.stage) <= stageIndex("measure")) moveTo(c, j, "measured", "Review the submitted measurements", addHours(c.at, 4));
      else setNext(j, `Review measurement revision ${rev}`, addHours(c.at, 4));
      closeTasks(c, (t) => t.jobId === jobId && t.kind === "review");
      task(c, { title: `Review ${customerOf(c.d, j).name} measurements, revision ${rev}`, ownerId: j.ownerId, due: addHours(c.at, 4), jobId, source: "Measurements submitted", kind: "review" });
      c.log(`Submitted measurement revision ${rev}: ${units.length} unit${units.length === 1 ? "" : "s"}`, jobId, "person", personName(extra.by));
      return `Revision ${rev} sent to the office for review`;
    });
  },
  approveSpec(measurementId: string) {
    return run((c) => {
      const m = c.d.measurements.find((x) => x.id === measurementId)!;
      const j = jobOf(c.d, m.jobId)!;
      if (m.status !== "submitted") return fail("Only a submitted revision can be approved");
      c.d.measurements.filter((x) => x.jobId === m.jobId && x.status === "approved").forEach((x) => (x.status = "superseded"));
      Object.assign(m, { status: "approved", reviewedBy: state.ui.persona, reviewedAt: c.at });
      j.missing = j.missing.filter((x) => x !== "Approved measurements");
      closeTasks(c, (t) => t.jobId === j.id && t.kind === "review");
      c.log(`Approved measurement revision ${m.rev}`, j.id);
      const remake = c.d.production.find((p) => p.jobId === j.id && p.remakeOf && p.status !== "complete" && p.status !== "rejected");
      if (remake) {
        remake.specRev = m.rev;
        remake.units = remake.units.map((u) => { const s = m.units.find((x) => x.id === u.id); return s ? { ...u, size: `${s.width} x ${s.height}`, material: `${s.glass}, ${s.thickness}` } : u; });
        j.blocked = undefined;
        setNext(j, `Remake ${remake.id} to revision ${m.rev}`, `${remake.due}T17:00`);
        c.auto(`Revised specification released to remake order ${remake.id}`, j.id);
        return "Approved. Remake can start";
      }
      if (j.stage === "measured") {
        setNext(j, "Prepare the quotation", eod(2));
        task(c, { title: `Prepare the ${customerOf(c.d, j).name} quotation`, ownerId: j.ownerId, due: eod(2), jobId: j.id, source: "Measurements approved automation", kind: "quote" });
        c.auto("Quotation task created and job added to the quotation queue", j.id);
        return "Approved. In the quotation queue";
      }
      if (j.stage === "deposit" && !currentOrder(c.d, j.id)) releaseOrder(c, j);
      return "Revision approved";
    });
  },
  rejectSpec(measurementId: string, reason: string) {
    if (!reason.trim()) return fail("Say what needs to be checked");
    return run((c) => {
      const m = c.d.measurements.find((x) => x.id === measurementId)!;
      const j = jobOf(c.d, m.jobId)!;
      Object.assign(m, { status: "rejected", reason: reason.trim(), reviewedBy: state.ui.persona, reviewedAt: c.at });
      closeTasks(c, (t) => t.jobId === j.id && t.kind === "review");
      setNext(j, `Re-measure: ${reason.trim()}`, eod(1));
      c.log(`Sent revision ${m.rev} back: ${reason.trim()}. The approved specification is unchanged`, j.id);
      return "Sent back to the glazier";
    });
  },

  /* quotations and payments */
  prepareQuote(jobId: string) {
    return run((c) => {
      const j = jobOf(c.d, jobId)!;
      const spec = approvedSpec(c.d, jobId);
      if (!spec) return fail("Approve the measurements first");
      if (quoteOf(c.d, jobId)) return fail("This job already has a quotation");
      const lines = priceLines(j, spec);
      const q = { id: c.id("Q"), jobId, status: "draft" as const, lines, vat: c.d.vatRate, specRev: spec.rev, xeroRef: `QU-${jobId.slice(3)}`, createdAt: c.at };
      c.d.quotes.push(q);
      j.estimate = quoteTotals(q).total;
      if (j.stage === "measured") moveTo(c, j, "quoted", "Approve and send the quotation", eod(0));
      c.log(`Drafted a ${money(quoteTotals(q).total)} quotation from revision ${spec.rev}. Needs office approval`, jobId, "agent", "Quotation Agent");
      return "Draft quotation ready for your review";
    });
  },
  saveQuote(quoteId: string, lines: QuoteLine[], vat: number) {
    return run((c) => {
      const q = c.d.quotes.find((x) => x.id === quoteId)!;
      if (q.status !== "draft") return fail("Only a draft can be edited");
      if (!lines.length || lines.some((l) => !l.desc.trim() || !(l.qty > 0) || !(l.unit >= 0))) return fail("Every line needs a description, quantity and price");
      q.lines = lines; q.vat = vat;
      jobOf(c.d, q.jobId)!.estimate = quoteTotals(q).total;
      c.log(`Edited the quotation: now ${money(quoteTotals(q).total)}`, q.jobId);
      return "Quotation saved";
    });
  },
  sendQuote(quoteId: string) {
    return run((c) => {
      const q = c.d.quotes.find((x) => x.id === quoteId)!;
      const j = jobOf(c.d, q.jobId)!;
      if (q.status !== "draft") return fail("This quotation has already gone");
      Object.assign(q, { status: "sent", sentAt: c.at, approvedBy: state.ui.persona });
      j.at.quoted = c.at;
      const t = quoteTotals(q);
      setNext(j, "Await the customer's answer", eod(3));
      closeTasks(c, (x) => x.jobId === j.id && x.kind === "quote");
      c.d.messages.push({ id: c.id("MSG"), jobId: j.id, customerId: j.customerId, direction: "out", channel: "email", to: customerOf(c.d, j).email, subject: `Your quotation from ${BRANDS[j.brand].name}`, body: `Hi ${first(customerOf(c.d, j).name)}, your quotation for ${j.title.toLowerCase()} is ${money(t.total)} including VAT. A 50% deposit of ${money(t.deposit)} books it into the workshop.${sign(j)}`, at: c.at, status: "sent", by: personName(state.ui.persona) });
      c.log(`Approved and sent ${q.xeroRef} for ${money(t.total)} (Xero and email simulated)`, j.id);
      return "Quotation sent (simulated)";
    });
  },
  acceptQuote(quoteId: string) {
    return run((c) => {
      const q = c.d.quotes.find((x) => x.id === quoteId)!;
      const j = jobOf(c.d, q.jobId)!;
      if (q.status !== "sent") return fail("Send the quotation first");
      Object.assign(q, { status: "accepted", acceptedAt: c.at });
      const t = quoteTotals(q);
      // Work released early under an emergency approval keeps its place in the workshop.
      if (stageIndex(j.stage) < stageIndex("accepted")) moveTo(c, j, "accepted", `Collect the ${money(t.deposit)} deposit`, eod(3));
      c.d.invoices.push({ id: c.id("INV"), jobId: j.id, kind: "deposit", amount: t.deposit, status: "requested", issuedAt: c.at, due: eod(3), xeroRef: `INV-${j.id.slice(3)}D` });
      task(c, { title: `Collect ${customerOf(c.d, j).name} deposit`, ownerId: j.ownerId, due: eod(3), jobId: j.id, source: "Deposit requested automation", kind: "deposit" });
      draft(c, j, "Your deposit invoice", `Hi ${first(customerOf(c.d, j).name)}, thanks for going ahead. The deposit of ${money(t.deposit)} books your units into the workshop.${sign(j)}`);
      c.log("Recorded the customer's acceptance", j.id);
      c.auto(`Deposit of ${money(t.deposit)} requested in Xero (simulated)`, j.id);
      return `Accepted. ${money(t.deposit)} deposit requested`;
    });
  },
  declineQuote(quoteId: string, reason: string) {
    return run((c) => {
      const q = c.d.quotes.find((x) => x.id === quoteId)!;
      const j = jobOf(c.d, q.jobId)!;
      q.status = "declined";
      j.cancelled = reason || "Quotation declined";
      closeTasks(c, (t) => t.jobId === j.id);
      c.log(`Quotation declined: ${j.cancelled}`, j.id);
      return "Marked declined";
    });
  },
  confirmPayment(invoiceId: string, method: "Square" | "Bank transfer") {
    return run((c) => {
      const inv = c.d.invoices.find((x) => x.id === invoiceId)!;
      if (inv.status === "paid") return fail("Already paid");
      const j = jobOf(c.d, inv.jobId)!;
      inv.status = "paid"; inv.paidAt = c.at;
      c.d.payments.push({ id: c.id("PAY"), jobId: j.id, invoiceId, amount: inv.amount, method, at: c.at, ref: `SIM-${c.d.seq}` });
      c.log(`${method} payment of ${money(inv.amount)} confirmed (simulated) and synced to Xero`, j.id);
      closeTasks(c, (t) => t.jobId === j.id && t.kind === (inv.kind === "deposit" ? "deposit" : "balance"));
      if (inv.kind === "deposit") {
        j.at.deposit = c.at;
        if (j.stage === "accepted") {
          moveTo(c, j, "deposit", "Workshop to start the order", eod(1));
          releaseOrder(c, j);
        }
        return "Deposit confirmed. Work order released";
      }
      if (j.stage === "balance") {
        moveTo(c, j, "complete", "None. Job complete.", c.at);
        c.auto("Job completed and closed", j.id);
      }
      return "Paid in full. Job complete";
    });
  },
  /** Emergency work may enter the workshop before a deposit, with a named approval. */
  approveEmergencyRelease(jobId: string, reason: string) {
    return run((c) => {
      const j = jobOf(c.d, jobId)!;
      if (j.urgency !== "emergency") return fail("Only emergency work can skip the deposit");
      if (!approvedSpec(c.d, jobId)) return fail("Approve the measurements first");
      if (!reason.trim()) return fail("Record why");
      j.releaseException = { by: state.ui.persona, at: c.at, reason: reason.trim() };
      c.log(`Approved emergency release without a deposit: ${reason.trim()}`, jobId);
      if (!quoteOf(c.d, jobId)) {
        const q = { id: c.id("Q"), jobId, status: "draft" as const, lines: priceLines(j, approvedSpec(c.d, jobId)!), vat: c.d.vatRate, specRev: approvedSpec(c.d, jobId)!.rev, xeroRef: `QU-${jobId.slice(3)}`, createdAt: c.at };
        c.d.quotes.push(q);
        j.estimate = quoteTotals(q).total;
      }
      moveTo(c, j, "deposit", "Workshop to start the emergency order", eod(1));
      delete j.at.deposit;
      releaseOrder(c, j);
      return "Released under emergency approval";
    });
  },

  /* manufacturing */
  startProduction(orderId: string) {
    return run((c) => {
      const p = c.d.production.find((x) => x.id === orderId)!;
      const j = jobOf(c.d, p.jobId)!;
      if (p.status !== "queued") return fail("Already started");
      if (!depositPaid(c.d, j.id) && !j.releaseException && !p.remakeOf) return fail("Blocked: the deposit is not confirmed");
      if (p.remakeOf && c.d.measurements.some((m) => m.jobId === j.id && m.rev > p.specRev && (m.status === "submitted" || m.status === "rejected"))) return fail("Blocked: the revised measurements are not approved");
      p.status = "making"; p.startedAt = c.at;
      moveTo(c, j, "production", `Manufacture ${p.id}`, `${p.due}T17:00`);
      c.log(`Started work order ${p.id}`, j.id);
      return `${p.id} started`;
    });
  },
  toggleUnit(orderId: string, unitId: string) {
    return run((c) => {
      const p = c.d.production.find((x) => x.id === orderId)!;
      if (p.status !== "making") return fail("Start the order first");
      const u = p.units.find((x) => x.id === unitId)!;
      if (p.status !== "making" && p.status !== "qc") return fail("Only work in progress or at quality check can be rejected");
      u.done = !u.done;
      c.log(`${u.label}: ${u.done ? "made" : "reopened"}`, p.jobId);
    });
  },
  finishManufacture(orderId: string) {
    return run((c) => {
      const p = c.d.production.find((x) => x.id === orderId)!;
      const j = jobOf(c.d, p.jobId)!;
      if (p.status !== "making") return fail("The order is not in production");
      if (p.units.some((u) => !u.done)) return fail("Mark every unit made first");
      const wait = waitingSupplier(c.d, j.id);
      if (wait.length) return fail(`Waiting on ${wait[0].item.toLowerCase()} from the supplier`);
      p.status = "qc";
      moveTo(c, j, "qc", "Run the quality checklist", eod(0));
      c.log(`Manufacture complete on ${p.id}`, j.id);
      return "Moved to quality check";
    });
  },
  setCheck(orderId: string, i: number, ok: boolean) {
    return run((c) => { c.d.production.find((x) => x.id === orderId)!.checks[i].ok = ok; });
  },
  passQc(orderId: string) {
    return run((c) => {
      const p = c.d.production.find((x) => x.id === orderId)!;
      const j = jobOf(c.d, p.jobId)!;
      if (p.status !== "qc") return fail("The order is not at quality check");
      if (p.checks.some((x) => x.ok !== true)) return fail("Every check has to pass");
      const wait = waitingSupplier(c.d, j.id);
      if (wait.length) return fail(`Waiting on ${wait[0].item.toLowerCase()} from the supplier`);
      p.status = "complete"; p.completedAt = c.at;
      j.at.qc = j.at.qc || c.at;
      moveTo(c, j, "ready", "Book the fitting", eod(1));
      task(c, { title: `Book the ${customerOf(c.d, j).name} fitting`, ownerId: j.ownerId, due: eod(1), jobId: j.id, source: "Quality check automation", kind: "fitting" });
      closeTasks(c, (t) => t.jobId === j.id && t.kind === "remake");
      draft(c, j, "Your glass is ready", `Hi ${first(customerOf(c.d, j).name)}, your order has passed our checks. We will be in touch to book the fitting.${sign(j)}`);
      c.log(`Quality check passed on ${p.id}`, j.id);
      c.auto("Fitting task created and job added to the installation queue", j.id);
      return "Passed. Added to the fitting queue";
    });
  },
  /** Journey C: a wrong dimension. The original specification and order stay on record. */
  reportIncorrect(jobId: string, v: { unitId: string; dimension: "width" | "height"; found: number; note: string; by: PersonId }) {
    const spec = approvedSpec(state.data, jobId);
    if (!spec) return fail("There is no approved specification to correct");
    if (!(v.found > 0) || !v.note.trim()) return fail("Give the correct size and what happened");
    return run((c) => {
      const j = jobOf(c.d, jobId)!;
      const s = approvedSpec(c.d, jobId)!;
      const wrong = c.d.production.filter((p) => p.jobId === jobId && p.status !== "rejected").pop();
      const unit = s.units.find((u) => u.id === v.unitId) || s.units[0];
      const old = unit[v.dimension];
      if (wrong) {
        wrong.status = "rejected";
        wrong.reason = v.note.trim();
        wrong.units = wrong.units.map((u) => (u.id === unit.id ? { ...u, rejected: v.note.trim() } : u));
      }
      const due = addWorkdays(TODAY, 6);
      const remakeId = `${(wrong?.id || "WO-" + jobId.slice(3)).split("-R")[0]}-R${c.d.production.filter((p) => p.jobId === jobId).length}`;
      c.d.production.push({ id: remakeId, jobId, status: "queued", due, specRev: s.rev, remakeOf: wrong?.id, reason: v.note.trim(), releasedAt: c.at, checks: qcChecks(), materials: [`${unit.glass}, ${unit.thickness}`],
        units: [{ id: unit.id, label: unit.ref, size: `${unit.width} x ${unit.height}`, material: `${unit.glass}, ${unit.thickness}`, qty: unit.qty, done: false }] });
      const rev = (latestMeasurement(c.d, jobId)?.rev || 0) + 1;
      c.d.measurements.push({ id: c.id("M"), jobId, rev, by: v.by, at: c.at, status: "submitted", installNotes: `Correction: ${v.note.trim()}`, equipment: s.equipment, photos: 1,
        units: s.units.map((u) => (u.id === unit.id ? { ...u, [v.dimension]: v.found, notes: `${v.dimension} was ${old} mm, now ${v.found} mm` } : u)) });
      const cost = Math.round(Math.max(9000, (unit.width * unit.height * unit.qty * 0.011)) / 100) * 100 + 7200;
      j.remakeCost = (j.remakeCost || 0) + cost;
      c.d.appointments.filter((a) => a.jobId === jobId && a.type === "install" && a.status !== "done").forEach((a) => (a.status = "cancelled"));
      const was = j.fittingTarget;
      j.fittingTarget = addWorkdays(due, 1);
      moveTo(c, j, "production", `Approve revision ${rev}, then remake ${remakeId}`, addHours(c.at, 4));
      j.blocked = `Remake: ${unit.ref} ${v.dimension} was wrong. Revised specification awaiting approval`;
      c.d.appointments.push({ id: c.id("A"), jobId, type: "remeasure", date: addWorkdays(TODAY, 1), start: "08:30", mins: 45, crew: findSlots(c.d, { mins: 45, crew: 1, skills: ["survey"] }, 1, `${addWorkdays(TODAY, 1)}T08:00`)[0]?.crew || ["aoife"], status: "booked", note: "Confirm the corrected size" });
      task(c, { title: `Remake for ${customerOf(c.d, j).name}: approve revision ${rev}`, ownerId: j.ownerId, due: addHours(c.at, 4), jobId, source: "Incorrect measurement automation", kind: "remake" });
      draft(c, j, "An update on your fitting date", `Hi ${first(customerOf(c.d, j).name)}, one of your units needs to be remade so that it fits properly. Your revised fitting date is ${fmtDay(j.fittingTarget)}${was ? ` rather than ${fmtDay(was)}` : ""}. There is no extra charge to you.${sign(j)}`);
      c.log(`Reported incorrect measurement: ${unit.ref} ${v.dimension} ${old} mm should be ${v.found} mm. ${v.note.trim()}`, jobId, "person", personName(v.by));
      c.auto(`Remake order ${remakeId} created${wrong ? ", linked to " + wrong.id : ""}. Revised fitting ${fmtDay(j.fittingTarget)}. Estimated extra cost ${money(cost)}`, jobId);
      return `Remake ${remakeId} created. Revision ${rev} needs approval`;
    });
  },
  rejectUnit(orderId: string, unitId: string, reason: string) {
    if (!reason.trim()) return fail("Say why it was rejected");
    return run((c) => {
      const p = c.d.production.find((x) => x.id === orderId)!;
      const j = jobOf(c.d, p.jobId)!;
      const u = p.units.find((x) => x.id === unitId)!;
      const due = addWorkdays(TODAY, 5);
      const id = `${p.id.split("-R")[0]}-R${c.d.production.filter((x) => x.jobId === j.id).length}`;
      p.status = "rejected"; p.reason = reason.trim(); u.rejected = reason.trim();
      c.d.production.push({ id, jobId: j.id, status: "queued", due, specRev: p.specRev, remakeOf: p.id, reason: reason.trim(), releasedAt: c.at, checks: qcChecks(), materials: [u.material],
        units: p.units.map((x) => ({ ...x, rejected: undefined, done: x.id !== unitId && x.done })) });
      const cost = 14500;
      j.remakeCost = (j.remakeCost || 0) + cost;
      j.fittingTarget = addWorkdays(due, 1);
      c.d.appointments.filter((a) => a.jobId === j.id && a.type === "install" && a.status !== "done").forEach((a) => (a.status = "cancelled"));
      moveTo(c, j, "production", `Remake ${id}`, `${due}T17:00`);
      task(c, { title: `Remake ${u.label} for ${customerOf(c.d, j).name}`, ownerId: "mark", due: `${due}T17:00`, jobId: j.id, source: "Quality rejection automation", kind: "remake" });
      draft(c, j, "An update on your fitting date", `Hi ${first(customerOf(c.d, j).name)}, one unit did not pass our quality check and we are remaking it. We now expect to fit on ${fmtDay(j.fittingTarget)}.${sign(j)}`);
      c.log(`Rejected ${u.label} at quality check: ${reason.trim()}`, j.id);
      c.auto(`Linked remake order ${id} created`, j.id);
      return `Rejected. Remake ${id} is in the queue`;
    });
  },

  /* suppliers */
  raiseOrder(supplierOrderId: string) {
    return run((c) => { const s = c.d.supplierOrders.find((x) => x.id === supplierOrderId)!; s.status = "ordered"; s.orderedAt = c.at; c.log(`Raised ${s.id} with ${s.supplier} (simulated, nothing sent)`, s.jobId); return "Purchase order recorded"; });
  },
  confirmOrder(supplierOrderId: string, expected: string) {
    return run((c) => {
      const s = c.d.supplierOrders.find((x) => x.id === supplierOrderId)!;
      s.status = "confirmed"; s.expected = expected;
      const j = jobOf(c.d, s.jobId)!;
      if (expected > s.requiredBy) { j.blocked = `Supplier now expects delivery ${fmtDay(expected)}`; c.auto(`Supplier delay: ${s.item} expected ${fmtDay(expected)}`, j.id); }
      else if (j.blocked && /supplier|deliver/i.test(j.blocked)) { j.blocked = undefined; setNext(j, `Component due ${fmtDay(expected)}`, `${expected}T17:00`); }
      c.log(`Delivery date confirmed for ${s.id}: ${fmtDay(expected)}`, s.jobId);
      return "Expected date updated";
    });
  },
  receiveOrder(supplierOrderId: string) {
    return run((c) => {
      const s = c.d.supplierOrders.find((x) => x.id === supplierOrderId)!;
      if (s.status === "received") return fail("Already received");
      const j = jobOf(c.d, s.jobId)!;
      s.status = "received"; s.receivedAt = c.at;
      if (j.blocked && /supplier|deliver/i.test(j.blocked)) j.blocked = undefined;
      if (!waitingSupplier(c.d, j.id).length && ["deposit", "production", "qc"].includes(j.stage)) setNext(j, "Components in. Finish production", eod(1));
      c.log(`Received ${s.item} from ${s.supplier}`, j.id);
      c.auto("Dependent work order is now clear of supplier components", j.id);
      return "Received. Production unblocked";
    });
  },

  /* messages and tasks */
  sendMessage(messageId: string, body?: string) {
    return run((c) => { const m = c.d.messages.find((x) => x.id === messageId)!; if (body !== undefined) m.body = body; m.status = "sent"; m.at = c.at; c.log(`Approved and sent "${m.subject}" (simulated)`, m.jobId); return "Marked sent. Simulated only"; });
  },
  editMessage(messageId: string, body: string) {
    return run((c) => { c.d.messages.find((x) => x.id === messageId)!.body = body; return "Draft saved"; });
  },
  discardMessage(messageId: string) {
    return run((c) => { const m = c.d.messages.find((x) => x.id === messageId)!; m.status = "discarded"; c.log(`Discarded the draft "${m.subject}"`, m.jobId); return "Draft discarded"; });
  },
  draftFor(jobId: string, kind: "reminder" | "update" | "delay") {
    return run((c) => {
      const j = jobOf(c.d, jobId)!;
      const n = first(customerOf(c.d, j).name);
      const text = kind === "reminder" ? ["A reminder from us", `Hi ${n}, just checking in on your ${j.title.toLowerCase()}. Is there anything we can answer for you?`]
        : kind === "delay" ? ["A delay on your order", `Hi ${n}, there is a delay on your ${j.title.toLowerCase()}. We will confirm a new date as soon as we have it.`]
        : ["An update on your order", `Hi ${n}, your ${j.title.toLowerCase()} is at ${STAGE_LABEL[j.stage].toLowerCase()}. Next: ${j.nextAction.toLowerCase()}.`];
      draft(c, j, text[0], text[1] + sign(j));
      c.log(`Drafted "${text[0]}"`, jobId, "agent", "Customer Communications Agent");
      return "Draft ready for review";
    });
  },
  addTask(t: { title: string; ownerId: PersonId; due: Iso; jobId?: string }) {
    if (!t.title.trim()) return fail("Name the task");
    return run((c) => { task(c, { ...t, title: t.title.trim(), source: "Manual", kind: "general" }); c.log(`Added task: ${t.title.trim()}`, t.jobId); return "Task added"; });
  },
  toggleTask(id: string) {
    return run((c) => { const t = c.d.tasks.find((x) => x.id === id)!; t.status = t.status === "open" ? "done" : "open"; c.log(`${t.status === "done" ? "Completed" : "Reopened"} task: ${t.title}`, t.jobId); });
  },
  setVat(rate: number) {
    return run((c) => { c.d.vatRate = rate; return `New quotations use ${(rate * 100).toFixed(1)}% VAT`; });
  },
};

export const nextFitting = (jobId: string) => nextAppt(state.data, jobId);
export const addDaysTo = addDays;
