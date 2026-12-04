/* Read-only views over the records. Modules should compute through these so the
   same number means the same thing everywhere. */
import { addDays, daysBetween, fmtDay, hhmm, hoursBetween, isWorkday, mins, ms, NOW, TODAY, type Iso } from "./clock";
import { FIELD, PERSON, PRICE, splitLines } from "./fixtures";
import type {
  Appointment, Customer, Job, Measurement, OpsData, PersonId, ProductionOrder, Property, Quote, QuoteLine, Skill, Stage, GlassUnit,
} from "./types";

export const STAGES: { id: Stage; label: string; short: string }[] = [
  { id: "enquiry", label: "Enquiry", short: "Enquiry" },
  { id: "measure", label: "Measure-up scheduled", short: "Measure-up" },
  { id: "measured", label: "Measurements submitted", short: "Measured" },
  { id: "quoted", label: "Quotation prepared", short: "Quoted" },
  { id: "accepted", label: "Quotation accepted", short: "Accepted" },
  { id: "deposit", label: "Deposit received", short: "Deposit in" },
  { id: "production", label: "Production", short: "Production" },
  { id: "qc", label: "Quality check", short: "Quality" },
  { id: "ready", label: "Ready for fitting", short: "Ready" },
  { id: "install", label: "Installation", short: "Install" },
  { id: "balance", label: "Balance payment", short: "Balance" },
  { id: "complete", label: "Completed", short: "Done" },
];
export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.id, s.label])) as Record<Stage, string>;
export const stageIndex = (s: Stage) => STAGES.findIndex((x) => x.id === s);
export const ACTIVE: Stage[] = STAGES.slice(0, -1).map((s) => s.id);

export const money = (cents: number) =>
  new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: cents % 100 ? 2 : 0, minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export const byId = <T extends { id: string }>(list: T[], id?: string) => (id ? list.find((x) => x.id === id) : undefined);
export const jobOf = (d: OpsData, id?: string) => byId(d.jobs, id);
export const customerOf = (d: OpsData, j: Job) => byId(d.customers, j.customerId) as Customer;
export const propertyOf = (d: OpsData, j: Job) => byId(d.properties, j.propertyId) as Property;
export const personName = (id?: string) => (id ? PERSON[id as PersonId]?.name || id : "Unassigned");

export const isLive = (j: Job) => !j.cancelled && j.stage !== "complete";
export const liveJobs = (d: OpsData) => d.jobs.filter(isLive);

export const quoteOf = (d: OpsData, jobId: string) => [...d.quotes].reverse().find((q) => q.jobId === jobId && q.status !== "declined");
export function quoteTotals(q: Pick<Quote, "lines" | "vat">) {
  const net = q.lines.reduce((t, l) => t + Math.round(l.qty * l.unit), 0);
  const vat = Math.round(net * q.vat);
  const total = Math.round((net + vat) / 10) * 10;
  const deposit = Math.round(total / 2);
  return { net, vat: total - net, total, deposit, balance: total - deposit };
}
export const jobValue = (d: OpsData, j: Job) => {
  const q = quoteOf(d, j.id);
  return q ? quoteTotals(q).total : j.estimate;
};
export const invoicesOf = (d: OpsData, jobId: string) => d.invoices.filter((i) => i.jobId === jobId);
export const paymentsOf = (d: OpsData, jobId: string) => d.payments.filter((p) => p.jobId === jobId);
export const paidTotal = (d: OpsData, jobId: string) => paymentsOf(d, jobId).reduce((t, p) => t + p.amount, 0);
export const depositPaid = (d: OpsData, jobId: string) => d.invoices.some((i) => i.jobId === jobId && i.kind === "deposit" && i.status === "paid");
export const outstanding = (d: OpsData, j: Job) => Math.max(0, jobValue(d, j) - paidTotal(d, j.id));

export const measurementsOf = (d: OpsData, jobId: string) => d.measurements.filter((m) => m.jobId === jobId).sort((a, b) => b.rev - a.rev);
export const latestMeasurement = (d: OpsData, jobId: string) => measurementsOf(d, jobId)[0] as Measurement | undefined;
/** The specification the workshop may build from. A newer unreviewed revision never replaces it. */
export const approvedSpec = (d: OpsData, jobId: string) => measurementsOf(d, jobId).find((m) => m.status === "approved");
export const pendingSpec = (d: OpsData, jobId: string) => measurementsOf(d, jobId).find((m) => m.status === "submitted");

export const workOrders = (d: OpsData, jobId: string) => d.production.filter((p) => p.jobId === jobId);
export const currentOrder = (d: OpsData, jobId: string) => [...workOrders(d, jobId)].reverse().find((p) => p.status !== "rejected") as ProductionOrder | undefined;
export const suppliersOf = (d: OpsData, jobId: string) => d.supplierOrders.filter((s) => s.jobId === jobId);
export const waitingSupplier = (d: OpsData, jobId: string) => suppliersOf(d, jobId).filter((s) => s.status !== "received");

export const apptsOf = (d: OpsData, jobId: string) => d.appointments.filter((a) => a.jobId === jobId).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
export const nextAppt = (d: OpsData, jobId: string) => apptsOf(d, jobId).find((a) => (a.status === "booked" || a.status === "onsite") && a.date >= TODAY);
export const apptEnd = (a: { start: string; mins: number }) => hhmm(mins(a.start) + a.mins);
export const dayAppts = (d: OpsData, date: string) => d.appointments.filter((a) => a.date === date && a.status !== "cancelled").sort((a, b) => a.start.localeCompare(b.start));
export const VISIT_LABEL = { measure: "Measure-up", install: "Installation", emergency: "Emergency", remeasure: "Re-measure" } as const;

/* ── traffic lights ─────────────────────────────────────────────────── */

export type Light = "red" | "amber" | "green";
export interface Health { light: Light; label: string; reason: string }

/** Red: overdue, blocked or urgent. Amber: due within a day or missing information. Green: on time. */
export function health(d: OpsData, j: Job): Health {
  if (j.cancelled) return { light: "green", label: "Cancelled", reason: j.cancelled };
  if (j.stage === "complete") return { light: "green", label: "Completed", reason: "Paid and closed" };
  if (j.blocked) return { light: "red", label: "Blocked", reason: j.blocked };
  const h = hoursBetween(NOW, j.nextDue);
  if (h < 0) {
    const over = Math.max(1, daysBetween(j.nextDue));
    return { light: "red", label: "Overdue", reason: daysBetween(j.nextDue) ? `${plural(over, "day")} past ${fmtDay(j.nextDue)}` : "Past its time today" };
  }
  if (j.urgency === "emergency" && !nextAppt(d, j.id) && (j.stage === "enquiry" || j.stage === "measure")) return { light: "red", label: "Urgent", reason: "Emergency with nobody dispatched" };
  if (j.missing.length) return { light: "amber", label: "Missing info", reason: j.missing.join(", ") };
  if (h <= 24) return { light: "amber", label: "Due soon", reason: `Due ${fmtDay(j.nextDue).replace(/^(Today|Tomorrow|Yesterday)/, (w) => w.toLowerCase())}` };
  return { light: "green", label: "On track", reason: `Due ${fmtDay(j.nextDue).replace(/^(Today|Tomorrow|Yesterday)/, (w) => w.toLowerCase())}` };
}
export const stageAge = (j: Job) => Math.max(0, daysBetween(j.at[j.stage] || j.at.enquiry || NOW));
const rank = { red: 0, amber: 1, green: 2 };
export const byUrgency = (d: OpsData) => (a: Job, b: Job) => rank[health(d, a).light] - rank[health(d, b).light] || ms(a.nextDue) - ms(b.nextDue);

export function stageSummary(d: OpsData) {
  return STAGES.map((s) => {
    const list = d.jobs.filter((j) => j.stage === s.id && !j.cancelled && (s.id !== "complete" || daysBetween(j.at.complete || NOW) <= 7));
    const lights = { red: 0, amber: 0, green: 0 };
    list.forEach((j) => lights[health(d, j).light]++);
    return { ...s, jobs: list.sort(byUrgency(d)), lights, oldest: list.reduce((m, j) => Math.max(m, stageAge(j)), 0), value: list.reduce((t, j) => t + jobValue(d, j), 0) };
  });
}

export interface Exception { id: string; kind: string; jobId?: string; enquiryId?: string; title: string; detail: string; light: Light }
export function exceptions(d: OpsData): Exception[] {
  const out: Exception[] = [];
  liveJobs(d).forEach((j) => {
    const h = health(d, j);
    const name = customerOf(d, j).name;
    if (h.light !== "red") return;
    out.push({ id: "x-" + j.id, kind: j.blocked ? "Blocked" : h.label, jobId: j.id, title: `${name}: ${j.nextAction}`, detail: h.reason, light: "red" });
  });
  d.enquiries.filter((e) => (e.status === "new" || e.status === "callback") && !e.jobId && e.callbackDue && ms(e.callbackDue) < ms(NOW)).forEach((e) =>
    out.push({ id: "x-" + e.id, kind: "Unanswered", enquiryId: e.id, title: `${e.name} is waiting for a call`, detail: e.subject, light: "red" }));
  return out;
}

export const missingInfo = (d: OpsData) => liveJobs(d).filter((j) => j.missing.length);

/* ── diary and capacity ─────────────────────────────────────────────── */

export const DAY_START = "08:30";
export const DAY_END = "17:30";
export const absent = (d: OpsData, p: PersonId, date: string) => d.absences.find((a) => a.personId === p && a.date === date);

export function busy(d: OpsData, p: PersonId, date: string, ignore?: string) {
  return dayAppts(d, date).filter((a) => a.crew.includes(p) && a.status !== "done" && a.id !== ignore);
}
export function conflictsFor(d: OpsData, v: { date: string; start: string; mins: number; crew: PersonId[] }, ignore?: string) {
  const s = mins(v.start), e = s + v.mins;
  const out: { personId: PersonId; appt?: Appointment; label: string }[] = [];
  v.crew.forEach((p) => {
    const away = absent(d, p, v.date);
    if (away) out.push({ personId: p, label: `${personName(p)} is away (${away.label})` });
    busy(d, p, v.date, ignore).forEach((a) => {
      const as = mins(a.start), ae = as + a.mins;
      if (s < ae && e > as) out.push({ personId: p, appt: a, label: `${personName(p)} has ${VISIT_LABEL[a.type].toLowerCase()} ${a.start} to ${apptEnd(a)}` });
    });
  });
  return out;
}
export const doubleBooked = (d: OpsData, a: Appointment) => a.status !== "done" && a.status !== "cancelled" && conflictsFor(d, a, a.id).some((c) => c.appt);

export const hasSkill = (p: PersonId, skills: Skill[]) => skills.every((s) => PERSON[p].skills.includes(s) || (s === "glazing" && PERSON[p].skills.includes("heritage")));

export interface Slot { date: string; start: string; crew: PersonId[] }
/** The earliest slots a qualified crew is genuinely free, searching working days from `from`. */
export function findSlots(d: OpsData, need: { mins: number; crew: number; skills: Skill[] }, count = 3, from: Iso = NOW, ignore?: string): Slot[] {
  const out: Slot[] = [];
  const able = FIELD.filter((p) => hasSkill(p, need.skills));
  if (able.length < 1) return out;
  const size = Math.min(need.crew, able.length);
  const crews: PersonId[][] = size === 1 ? able.map((p) => [p]) : able.flatMap((a, i) => able.slice(i + 1).map((b) => [a, b]));
  let date = from.slice(0, 10);
  for (let i = 0; i < 60 && out.length < count; i++, date = addDays(date, 1)) {
    if (!isWorkday(date)) continue;
    for (let t = mins(DAY_START); t + need.mins <= mins(DAY_END); t += 30) {
      if (date === from.slice(0, 10) && t < mins(from.slice(11, 16) || DAY_START) + 30) continue;
      const crew = crews.find((c) => !conflictsFor(d, { date, start: hhmm(t), mins: need.mins, crew: c }, ignore).length);
      if (crew) {
        out.push({ date, start: hhmm(t), crew });
        break;
      }
    }
  }
  return out;
}
export function capacity(d: OpsData, date: string) {
  const total = mins(DAY_END) - mins(DAY_START);
  return FIELD.map((p) => {
    const away = absent(d, p, date);
    const used = busy(d, p, date).reduce((t, a) => t + a.mins, 0) + d.appointments.filter((a) => a.date === date && a.status === "done" && a.crew.includes(p)).reduce((t, a) => t + a.mins, 0);
    return { personId: p, away: away?.label, used, total, free: away ? 0 : Math.max(0, total - used), pct: away ? 0 : Math.min(100, Math.round((used / total) * 100)) };
  });
}
export const unscheduled = (d: OpsData) =>
  liveJobs(d).filter((j) => (j.stage === "enquiry" || j.stage === "ready" || (j.stage === "measure" && !nextAppt(d, j.id))) && !nextAppt(d, j.id)).sort(byUrgency(d));

/* ── quoting ────────────────────────────────────────────────────────── */

export const unitArea = (u: GlassUnit) => (u.width * u.height) / 1e6;
export function priceLines(j: Job, spec: Measurement): QuoteLine[] {
  // Journey B carries an agreed illustrative package: €2,400 inc VAT.
  if (j.id === "RG-1041")
    return splitLines(240000, [["3 low-E double-glazed units, made to measure", "glass", 3, 38000], ["Fitting, two glaziers", "labour", 1, 62000], ["Spacers, seals, beads and disposal", "materials", 1, 0]]);
  const glass: QuoteLine[] = spec.units.map((u) => ({
    desc: `${u.ref}: ${u.glass}, ${u.width} x ${u.height} mm`, kind: "glass", qty: u.qty,
    unit: Math.max(PRICE.minUnit, Math.round(unitArea(u) * (PRICE.glassPerM2[u.glass] || 18000))),
  }));
  const net = glass.reduce((t, l) => t + l.qty * l.unit, 0);
  const hours = Math.max(2, Math.round((j.visitMins * j.crew) / 60));
  const lines: QuoteLine[] = [...glass,
    { desc: "Fitting and site labour (hours)", kind: "labour", qty: hours, unit: PRICE.labourPerHour },
    { desc: "Seals, beads, fixings and disposal", kind: "materials", qty: 1, unit: Math.round(net * PRICE.materialsPct) }];
  if (j.route === "supplier") lines.push({ desc: "Externally supplied component, handling", kind: "external", qty: 1, unit: 9500 });
  return lines;
}

export function unitWarnings(u: GlassUnit): string[] {
  const w: string[] = [];
  if (u.width && u.width < 200) w.push("Width under 200 mm. Check the unit.");
  if (u.height && u.height < 200) w.push("Height under 200 mm. Check the unit.");
  if (u.width > 2600 || u.height > 2600) w.push("Over 2600 mm. Check access, handling and supplier limits.");
  if (u.width && u.height && Math.max(u.width, u.height) / Math.min(u.width, u.height) > 6) w.push("Very narrow shape. Confirm both dimensions.");
  if (u.glass.includes("double") && u.config === "Single pane") w.push("Double-glazed glass type with a single pane configuration.");
  if (unitArea(u) > 2.5 && ["4 mm"].includes(u.thickness)) w.push("Large pane at 4 mm. Confirm thickness.");
  return w;
}
export function unitErrors(u: GlassUnit): string[] {
  const e: string[] = [];
  if (!u.ref.trim()) e.push("Name the opening");
  if (!(u.width > 0)) e.push("Width in mm");
  if (!(u.height > 0)) e.push("Height in mm");
  if (!(u.qty > 0)) e.push("Quantity");
  if (!u.thickness) e.push("Thickness");
  if (!u.glass) e.push("Glass type");
  if (u.config !== "Single pane" && u.config.includes("/") && (!u.spacer || u.spacer === "None")) e.push("Spacer for a double-glazed unit");
  return e;
}

/* ── briefing ───────────────────────────────────────────────────────── */

export interface BriefItem { id: string; title: string; detail: string; jobIds: string[]; enquiryIds: string[]; light: Light; go: string; count: number }
/** Ali's daily briefing, built from the records each time they change. */
export function briefing(d: OpsData): BriefItem[] {
  const live = liveJobs(d);
  const name = (j: Job) => customerOf(d, j).name;
  const list = (js: Job[]) => js.slice(0, 3).map(name).join(", ") + (js.length > 3 ? ` and ${js.length - 3} more` : "");
  const items: BriefItem[] = [];
  const add = (id: string, title: string, js: Job[], go: string, light: Light, detail = list(js), es: string[] = []) => {
    const count = js.length + es.length;
    if (count) items.push({ id, title, detail, jobIds: js.map((j) => j.id), enquiryIds: es, light, go, count });
  };
  const emergencies = live.filter((j) => j.urgency === "emergency");
  add("emergency", plural(emergencies.length, "emergency", "emergencies") + " today", emergencies, "schedule", "red");
  const unanswered = d.enquiries.filter((e) => e.status === "new" || e.status === "callback");
  add("enquiries", `${plural(unanswered.length, "enquiry", "enquiries")} unanswered`, [], "desk", unanswered.some((e) => e.callbackDue && ms(e.callbackDue) < ms(NOW)) ? "red" : "amber",
    unanswered.slice(0, 3).map((e) => e.name).join(", ") + (unanswered.length > 3 ? ` and ${unanswered.length - 3} more` : ""), unanswered.map((e) => e.id));
  const forgotten = live.filter((j) => j.stage === "measured" && approvedSpec(d, j.id) && !quoteOf(d, j.id));
  add("quotes-due", `${plural(forgotten.length, "quotation")} waiting to be prepared`, forgotten, "quotes", forgotten.some((j) => health(d, j).light === "red") ? "red" : "amber",
    forgotten.map((j) => `${name(j)}, ${plural(daysBetween(j.at.measured!), "day")} since measure-up`).join("; "));
  const review = live.filter((j) => pendingSpec(d, j.id));
  add("review", `${plural(review.length, "measurement")} to review`, review, "measure", "amber");
  const overdueMeasure = live.filter((j) => (j.stage === "enquiry" || j.stage === "measure") && health(d, j).light === "red" && j.urgency !== "emergency");
  add("measures", `${plural(overdueMeasure.length, "measure-up")} overdue`, overdueMeasure, "schedule", "red");
  const chasing = live.filter((j) => j.stage === "quoted" && quoteOf(d, j.id)?.status === "sent");
  add("awaiting", `${plural(chasing.length, "quotation")} awaiting the customer`, chasing, "quotes", chasing.some((j) => health(d, j).light === "red") ? "red" : "green");
  const drafts = live.filter((j) => quoteOf(d, j.id)?.status === "draft");
  add("drafts", `${plural(drafts.length, "quotation")} to approve`, drafts, "quotes", "amber");
  const deposits = live.filter((j) => j.stage === "accepted" && !depositPaid(d, j.id));
  add("deposits", `${plural(deposits.length, "deposit")} to follow up`, deposits, "quotes", deposits.some((j) => health(d, j).light === "red") ? "red" : "amber");
  const ready = live.filter((j) => j.stage === "ready" && !nextAppt(d, j.id));
  add("ready", `${plural(ready.length, "job")} ready for fitting, not booked`, ready, "schedule", "amber");
  const delayed = live.filter((j) => ["deposit", "production", "qc"].includes(j.stage) && health(d, j).light === "red");
  add("delays", `${plural(delayed.length, "production delay")}`, delayed, "workshop", "red");
  const balances = live.filter((j) => j.stage === "balance");
  add("balances", `${plural(balances.length, "balance")} outstanding`, balances, "quotes", balances.some((j) => health(d, j).light === "red") ? "red" : "amber");
  return items.sort((a, b) => rank[a.light] - rank[b.light]);
}

export function openTasks(d: OpsData, owner?: PersonId) {
  return d.tasks.filter((t) => t.status === "open" && (!owner || t.ownerId === owner)).sort((a, b) => ms(a.due) - ms(b.due));
}

/* ── approvals: every decision waiting on the office ────────────────── */

export interface Approval { id: string; kind: "plan" | "spec" | "quote" | "message" | "release"; title: string; detail: string; jobId?: string; refId: string; agent: string }
export function approvals(d: OpsData): Approval[] {
  const out: Approval[] = [];
  const n = (jobId?: string) => { const j = jobOf(d, jobId); return j ? customerOf(d, j).name : ""; };
  d.plans.filter((p) => p.status === "proposed").forEach((p) => out.push({ id: "ap-" + p.id, kind: "plan", refId: p.id, jobId: p.jobId, agent: "dispatch", title: `Emergency dispatch: ${n(p.jobId)}`, detail: `${p.crew.map(personName).join(" and ")} at ${p.start}. ${plural(p.moves.length, "appointment")} would move.` }));
  liveJobs(d).forEach((j) => {
    const s = pendingSpec(d, j.id);
    if (j.urgency === "emergency" && stageIndex(j.stage) < stageIndex("production") && approvedSpec(d, j.id) && !depositPaid(d, j.id) && !j.releaseException && !currentOrder(d, j.id))
      out.push({ id: "ap-rel-" + j.id, kind: "release", refId: j.id, jobId: j.id, agent: "operations", title: `Release without deposit: ${n(j.id)}`, detail: "Emergency work. Needs a named approval and a reason." });
    if (s) out.push({ id: "ap-" + s.id, kind: "spec", refId: s.id, jobId: j.id, agent: "operations", title: `Measurements to review: ${n(j.id)}`, detail: `Revision ${s.rev} from ${personName(s.by)}, ${plural(s.units.length, "unit")}.` });
    const q = quoteOf(d, j.id);
    if (q?.status === "draft") out.push({ id: "ap-" + q.id, kind: "quote", refId: q.id, jobId: j.id, agent: "quotation", title: `Quotation to approve: ${n(j.id)}`, detail: `${money(quoteTotals(q).total)} inc VAT, from revision ${q.specRev}.` });
  });
  d.messages.filter((m) => m.status === "draft").forEach((m) => out.push({ id: "ap-" + m.id, kind: "message", refId: m.id, jobId: m.jobId, agent: "comms", title: `Message to send: ${m.subject}`, detail: `${m.channel === "sms" ? "Text" : "Email"} to ${n(m.jobId) || m.to}. Simulated send.` }));
  return out;
}

/* ── performance ────────────────────────────────────────────────────── */

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0);
const spans = (d: OpsData, from: Stage, to: Stage) => d.jobs.filter((j) => !j.cancelled && j.at[from] && j.at[to] && daysBetween(j.at[to]!) <= 60).map((j) => daysBetween(j.at[from]!, j.at[to]!));

export function turnaround(d: OpsData) {
  return [
    { id: "measure", label: "Enquiry to measurements", days: avg(spans(d, "enquiry", "measured")), target: 5 },
    { id: "quote", label: "Measurements to quotation", days: avg(spans(d, "measured", "quoted")), target: 2 },
    { id: "accept", label: "Quotation to deposit", days: avg(spans(d, "quoted", "deposit")), target: 3 },
    { id: "make", label: "Deposit to ready", days: avg(spans(d, "deposit", "ready")), target: 6 },
    { id: "fit", label: "Ready to completed", days: avg(spans(d, "ready", "complete")), target: 3 },
    { id: "cycle", label: "Total job cycle", days: avg(spans(d, "enquiry", "complete")), target: 14 },
  ];
}
export function weekly(d: OpsData, weeks = 8) {
  return Array.from({ length: weeks }, (_, i) => {
    const back = weeks - 1 - i;
    const monday = addDays("2026-11-09", -7 * back);
    const end = addDays(monday, 6);
    const inRange = (iso?: Iso) => !!iso && iso.slice(0, 10) >= monday && iso.slice(0, 10) <= end;
    return {
      week: monday,
      incoming: d.jobs.filter((j) => inRange(j.at.enquiry)).length,
      completed: d.jobs.filter((j) => inRange(j.at.complete)).length,
      revenue: d.payments.filter((p) => inRange(p.at)).reduce((t, p) => t + p.amount, 0),
    };
  });
}
export function revenueBy(d: OpsData, key: "brand" | "service") {
  const m = new Map<string, { value: number; jobs: string[] }>();
  d.payments.filter((p) => daysBetween(p.at) <= 60).forEach((p) => {
    const j = jobOf(d, p.jobId);
    if (!j) return;
    const k = key === "brand" ? j.brand : j.service;
    const row = m.get(k) || { value: 0, jobs: [] };
    row.value += p.amount;
    if (!row.jobs.includes(j.id)) row.jobs.push(j.id);
    m.set(k, row);
  });
  return [...m.entries()].map(([k, v]) => ({ key: k, ...v })).sort((a, b) => b.value - a.value);
}
export function remakes(d: OpsData) {
  const jobs = d.jobs.filter((j) => j.remakeCost);
  return { jobs, cost: jobs.reduce((t, j) => t + (j.remakeCost || 0), 0), rate: Math.round((jobs.length / Math.max(1, d.jobs.filter((j) => j.at.production).length)) * 1000) / 10 };
}
export function conversion(d: OpsData) {
  const jobs = d.jobs.filter((j) => j.at.enquiry && daysBetween(j.at.enquiry) <= 60);
  const open = d.enquiries.filter((e) => !e.jobId);
  const enquiries = jobs.length + open.length;
  return { enquiries, measured: jobs.filter((j) => j.at.measured).length, quoted: jobs.filter((j) => j.at.quoted).length, won: jobs.filter((j) => j.at.deposit).length, unanswered: d.enquiries.filter((e) => e.status === "new" || e.status === "callback").length };
}
export const outstandingRows = (d: OpsData) => d.invoices.filter((i) => i.status === "requested").map((i) => ({ invoice: i, job: jobOf(d, i.jobId)! })).filter((r) => r.job && !r.job.cancelled);
