/* The morning brief, built from the job records every time they change. The fixed words
   (sources, section titles, voice settings) live in logic/briefData.js. */
import { dayInText, whenInText, addDays, daysBetween, fmtDate, fmtDay, fmtWhen, hoursBetween, ms, NOW, timeOf, TODAY } from "../../../ops/clock";
import { BRANDS, PEOPLE } from "../../../ops/fixtures";
import {
  absent, approvals, approvedSpec, briefing, byId, customerOf, dayAppts, doubleBooked, health, jobOf, liveJobs, money, nextAppt, openTasks,
  pendingSpec, personName, plural, quoteOf, quoteTotals, turnaround, VISIT_LABEL, waitingSupplier, weekly,
} from "../../../ops/selectors";
import { actions, goModule, goPage, openJob } from "../../../ops/store";
import type { Enquiry, Job, OpsData, Task } from "../../../ops/types";
import type { AgentNote, Area, AreaId, BriefData, Item, Need, Priority, Stat, TagTone, TeamNote } from "./model";

export type Words = {
  compiledAt: string;
  readMins: number;
  lang: string[];
  rate: number;
  areas: Record<AreaId, { title: string; tab: string; sources: string[] }>;
};

const who = (d: OpsData, j: Job) => customerOf(d, j).name;
const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const join = (xs: string[]) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]);
/* Money the way it is said: whole euro, no symbol. */
const said = (cents: number) => Math.round(cents / 100).toLocaleString("en-IE") + " euro";
const late = (iso: string) => ms(iso) < ms(NOW);
const waiting = (e: Enquiry) => e.status === "new" || e.status === "callback";
const lightTone = { red: "bad", amber: "warn", green: "ok" } as const;
const shape = (xs: number[]) => {
  const max = Math.max(1, ...xs);
  return xs.map((x) => x / max);
};
const openEnquiry = (e: Enquiry) => () => goModule("desk", { id: e.id, ids: [e.id], label: e.name });
const job = (id: string, tab = "overview") => () => openJob(id, tab);

/* ---------- needs you ---------- */

const CEDAR = "RG-1042";
const SUPPLY = "RG-1048";
const SIGN_OFF = "RG-1054";

function cedarNeed(d: OpsData): Need | undefined {
  const j = jobOf(d, CEDAR);
  if (!j) return;
  const q = quoteOf(d, j.id);
  const mail = d.messages.find((m) => m.jobId === j.id && m.direction === "in");
  const measured = j.at.measured;
  const days = measured ? daysBetween(measured) : 0;
  const name = who(d, j);
  const closed = j.cancelled ? "Job cancelled" : q && q.status !== "draft" ? (q.status === "accepted" ? "Quotation accepted" : "Quotation sent") : undefined;
  const total = q ? quoteTotals(q).total : j.estimate;
  return {
    id: "n-cedar",
    kind: "overdue",
    closed,
    title: q ? `Approve and send the ${name} quotation` : `${name}: the mirror quotation was never prepared`,
    why: q
      ? `The draft is ready at ${money(total)} including VAT. Nothing goes to the customer until you approve it.`
      : `Measured ${measured ? fmtDate(measured) : "last week"} and the measurements are approved, but no quotation exists ${plural(days, "day")} later.`,
    joined: [
      ["email", mail ? `Wrote ${whenInText(mail.at)} asking for the price. They have a painter booked` : "Asked for an update on the price"],
      ["pulse", `${j.id} measured ${measured ? fmtDate(measured) : ""}, ${q ? "quotation drafted, not sent" : "no quotation on the record"}`],
    ],
    primary: q ? { label: "Review draft", go: job(j.id, "money") } : { label: "Prepare draft", go: () => actions.prepareQuote(j.id) },
    secondary: { label: "Read the email", go: job(j.id, "comms") },
    line: `${name} is still waiting on a mirror quotation${days ? ` ${plural(days, "day")} after the measure-up` : ""}`,
    speak: q
      ? `${name}. The quotation is drafted at ${said(total)} and waiting for your approval.`
      : `${name}. They were measured ${plural(days, "day")} ago and still have no quotation. They emailed this morning, and they have a painter booked.`,
    light: "red",
  };
}

function supplyNeed(d: OpsData): Need | undefined {
  const j = jobOf(d, SUPPLY);
  if (!j) return;
  const order = d.supplierOrders.find((s) => s.jobId === j.id);
  const name = who(d, j);
  const closed = j.cancelled ? "Job cancelled" : !j.blocked ? "No longer blocked" : undefined;
  return {
    id: "n-supply",
    kind: "risk",
    closed,
    title: `${name}: the toughened pane has not arrived`,
    why: order
      ? `${order.supplier} had it due ${dayInText(order.expected)}. The shopfront cannot be made or fitted until there is a firm date.`
      : `${j.blocked || "Production is held"}.`,
    sources: ["supplier", "workshop"],
    primary: { label: "Open job", go: job(j.id, "make") },
    secondary: { label: "Draft delay note", go: () => { if (actions.draftFor(j.id, "delay")) openJob(j.id, "comms"); } },
    line: `the ${name} pane has not arrived`,
    speak: `${name}. The toughened pane from the supplier is late, so the job is held. Ring them for a date before you promise a fitting.`,
    light: "red",
  };
}

function signOffNeed(d: OpsData): Need | undefined {
  const j = jobOf(d, SIGN_OFF);
  if (!j) return;
  const q = quoteOf(d, j.id);
  if (!q) return;
  const name = who(d, j);
  const total = quoteTotals(q).total;
  return {
    id: "n-signoff",
    kind: "decision",
    closed: j.cancelled ? "Job cancelled" : q.status !== "draft" ? "Quotation sent" : undefined,
    title: `Approve the ${name} quotation, ${money(total)}`,
    why: `The Quotation Agent drafted it from approved measurements. It is due ${whenInText(j.nextDue)}.`,
    sources: ["pulse"],
    primary: { label: "Review quotation", go: job(j.id, "money") },
    line: `the ${name} quotation needs your approval`,
    speak: `The ${name} quotation, ${said(total)}, is drafted and needs your approval today.`,
    light: "amber",
  };
}

function emergencyNeed(d: OpsData): Need | undefined {
  const plan = d.plans.find((p) => p.status === "proposed");
  if (plan) {
    const j = jobOf(d, plan.jobId)!;
    const crew = join(plan.crew.map(personName));
    return {
      id: "n-emergency",
      kind: "decision",
      title: `Approve the emergency dispatch for ${who(d, j)}`,
      why: `${crew} at ${plan.start}. ${plural(plan.moves.length, "appointment")} would move. Nobody is dispatched until you approve.`,
      sources: ["phone", "diary"],
      primary: { label: "Review plan", go: () => goPage("Approvals") },
      secondary: { label: "Open job", go: job(j.id) },
      line: `an emergency dispatch for ${who(d, j)} is waiting for approval`,
      speak: `An emergency. The plan sends ${crew} to ${who(d, j)} at ${plan.start}. Nothing moves until you approve it.`,
      light: "red",
    };
  }
  const j = liveJobs(d).find((x) => x.urgency === "emergency" && !nextAppt(d, x.id) && (x.stage === "enquiry" || x.stage === "measure"));
  if (!j) return;
  return {
    id: "n-emergency",
    kind: "risk",
    title: `${who(d, j)}: emergency with nobody dispatched`,
    why: `${j.title}. Open the diary to choose who goes.`,
    sources: ["phone", "diary"],
    primary: { label: "Open dispatch", go: () => goModule("schedule", { ids: [j.id], label: "Emergency" }) },
    secondary: { label: "Open job", go: job(j.id) },
    line: `${who(d, j)} has an emergency with nobody dispatched`,
    speak: `An emergency at ${who(d, j)}, and nobody is dispatched yet.`,
    light: "red",
  };
}

/** At most three, in order of what cannot wait. */
export const buildNeeds = (d: OpsData): Need[] =>
  [emergencyNeed(d), cedarNeed(d), supplyNeed(d), signOffNeed(d)].filter((n): n is Need => !!n).slice(0, 3);

/* ---------- recommended order ---------- */

function priorities(d: OpsData): Priority[] {
  const out: Priority[] = [];
  const rank = (t: Task) => (t.kind === "quote" && late(t.due) ? 0 : t.kind === "callback" && late(t.due) ? 1 : late(t.due) && t.kind !== "deposit" && t.kind !== "balance" ? 2 : late(t.due) ? 4 : 3);
  const list = openTasks(d)
    .filter((t) => t.due.slice(0, 10) <= TODAY)
    .sort((a, b) => rank(a) - rank(b) || ms(a.due) - ms(b.due));
  const plan = d.plans.find((p) => p.status === "proposed");
  if (plan) out.push({ id: plan.id, text: "Decide the emergency dispatch", when: "Now", go: () => goPage("Approvals") });
  list.slice(0, 4 - out.length).forEach((t) => {
    const e = byId(d.enquiries, t.enquiryId);
    out.push({
      id: t.id,
      text: t.title,
      when: late(t.due) ? "Overdue" : "By " + timeOf(t.due),
      go: t.jobId ? job(t.jobId) : e ? openEnquiry(e) : () => goPage("Work", { workSection: "tasks" }),
    });
  });
  return out;
}

/* ---------- areas ---------- */

function inboxArea(d: OpsData): Pick<Area, "summary" | "items" | "footer"> {
  const mails = d.enquiries.filter((e) => e.channel === "email" && waiting(e));
  const drafts = d.messages.filter((m) => m.status === "draft");
  const items: Item[] = mails.map((e) => {
    const j = jobOf(d, e.jobId);
    return {
      id: "i-" + e.id, who: e.name, org: BRANDS[e.brand].short, at: fmtWhen(e.at), tag: ["Needs reply", e.urgency === "standard" ? "warn" : "bad"],
      title: e.subject, text: e.body, source: "email",
      note: j ? `Linked to ${j.id}. Next on the record: ${j.nextAction.toLowerCase()}.` : `No job yet. ${e.availability ? "Available " + e.availability.toLowerCase() + "." : "Reply or convert it from the enquiry desk."}`,
      action: j ? { label: "Open job", go: job(j.id, "comms") } : { label: "Open enquiry", go: openEnquiry(e) },
    };
  });
  drafts.forEach((m) => {
    const j = jobOf(d, m.jobId);
    items.push({
      id: "i-" + m.id, who: j ? who(d, j) : m.to, at: fmtWhen(m.at), tag: ["Draft", "accent"], title: m.subject, text: m.body, source: "email",
      note: `Drafted by ${m.by}. It waits for your approval, and sending is simulated.`,
      action: j ? { label: "Review draft", go: job(j.id, "comms") } : { label: "Open approvals", go: () => goPage("Approvals") },
    });
  });
  return {
    summary: mails.length || drafts.length
      ? `${plural(mails.length, "email enquiry", "email enquiries")} unanswered and ${plural(drafts.length, "draft")} waiting for approval. Nothing is sent without you.`
      : "No email enquiry is waiting and no draft needs approval.",
    items,
  };
}

function callsArea(d: OpsData): Pick<Area, "summary" | "items"> {
  const calls = d.enquiries.filter((e) => e.channel !== "email" && waiting(e)).sort((a, b) => ms(a.callbackDue || a.at) - ms(b.callbackDue || b.at));
  const over = calls.filter((e) => e.callbackDue && late(e.callbackDue)).length;
  const label = { phone: "Phone call", missed: "Missed call", overflow: "Overflow note", email: "Email" } as const;
  return {
    summary: calls.length ? `${plural(calls.length, "callback")} open, ${over} past ${over === 1 ? "its" : "their"} time.` : "Every caller has been rung back.",
    items: calls.map((e) => {
      const overdue = !!e.callbackDue && late(e.callbackDue);
      return {
        id: "c-" + e.id, who: e.name, org: e.location, at: fmtWhen(e.at), tag: [overdue ? "Overdue" : label[e.channel], overdue ? "bad" : "warn"] as [string, TagTone],
        title: e.subject, text: e.body,
        note: `${e.callbackDue ? "Call back by " + whenInText(e.callbackDue) : "No callback time set"}. ${personName(e.ownerId)} owns it.${e.channel === "overflow" ? " Overflow capture is a proposed assistant, simulated here." : ""}`,
        source: "phone", action: { label: "Open enquiry", go: openEnquiry(e) },
      };
    }),
  };
}

function moneyArea(d: OpsData): Pick<Area, "summary" | "items" | "numbers"> {
  const open = d.invoices.filter((i) => i.status === "requested").map((i) => ({ i, j: jobOf(d, i.jobId)! })).filter((r) => r.j && !r.j.cancelled)
    .sort((a, b) => ms(a.i.due) - ms(b.i.due));
  const total = open.reduce((t, r) => t + r.i.amount, 0);
  const overdue = open.filter((r) => late(r.i.due));
  const weeks = weekly(d);
  const now = weeks[weeks.length - 1].revenue, before = weeks[weeks.length - 2].revenue;
  const numbers: Stat[] = [
    { label: "Waiting to be paid", value: money(total), delta: plural(open.length, "invoice"), tone: overdue.length ? "down" : "up", note: `${overdue.length} past due`, source: "xero",
      spark: shape(open.length > 1 ? open.map((r) => r.i.amount) : [0, total]) },
    { label: "Received this week", value: money(now), delta: (now >= before ? "+" : "−") + money(Math.abs(now - before)), tone: now >= before ? "up" : "down", note: "against last week", source: "square",
      spark: shape(weeks.map((w) => w.revenue)) },
  ];
  const items: Item[] = open.map(({ i, j }) => {
    const od = late(i.due);
    const kind = i.kind === "deposit" ? "Deposit" : "Balance";
    const task = openTasks(d).find((t) => t.jobId === j.id && (t.kind === "deposit" || t.kind === "balance"));
    return {
      id: "m-" + i.id, who: who(d, j), org: j.id, at: "Due " + dayInText(i.due), tag: [od ? "Overdue" : "Waiting", od ? "bad" : "neutral"],
      title: `${kind} of ${money(i.amount)}`, text: `${j.title}. ${kind} requested ${dayInText(i.issuedAt)} under ${i.xeroRef} (Xero, simulated).`,
      note: task ? `${personName(task.ownerId)} has the follow-up: ${task.title.toLowerCase()}.` : i.kind === "deposit" ? "The workshop starts once the deposit is in." : undefined,
      source: "xero", action: { label: "Open payment", go: job(j.id, "money") },
    };
  });
  return {
    summary: open.length ? `${money(total)} is waiting to be paid, ${money(overdue.reduce((t, r) => t + r.i.amount, 0))} of it past due.` : "Nothing is waiting to be paid.",
    numbers, items,
  };
}

function quotesArea(d: OpsData): Pick<Area, "summary" | "items" | "numbers"> {
  const live = liveJobs(d);
  const toPrepare = live.filter((j) => j.stage === "measured" && approvedSpec(d, j.id) && !quoteOf(d, j.id));
  const toApprove = live.filter((j) => quoteOf(d, j.id)?.status === "draft");
  const sent = live.filter((j) => j.stage === "quoted" && quoteOf(d, j.id)?.status === "sent");
  const review = live.filter((j) => pendingSpec(d, j.id));
  const measures = live.filter((j) => (j.stage === "enquiry" || j.stage === "measure") && health(d, j).light === "red" && j.urgency !== "emergency");
  const value = sent.reduce((t, j) => t + quoteTotals(quoteOf(d, j.id)!).total, 0);
  const speed = turnaround(d).find((t) => t.id === "quote")!;
  const item = (j: Job, key: string, tag: [string, TagTone], title: string, text: string, label: string, go: () => void, note?: string): Item => ({
    id: key + j.id, who: who(d, j), org: j.id, at: "Due " + dayInText(j.nextDue), tag, title, text, note, source: "pulse", action: { label, go },
  });
  const items: Item[] = [
    ...measures.map((j) => item(j, "q-m-", ["Measure-up overdue", "bad"], j.title, `${j.nextAction}. ${health(d, j).reason}.`, "Open job", job(j.id, "visits"))),
    ...toPrepare.map((j) => item(j, "q-p-", ["Not quoted", "bad"], `Prepare the quotation for ${j.title.toLowerCase()}`, `Measurements approved ${plural(daysBetween(j.at.measured || NOW), "day")} ago and no quotation yet.`, "Open quotation", job(j.id, "money"))),
    ...toApprove.map((j) => item(j, "q-a-", ["To approve", "warn"], `Draft of ${money(quoteTotals(quoteOf(d, j.id)!).total)}`, `${j.title}. Drafted and waiting for an office approval.`, "Review", job(j.id, "money"))),
    ...review.map((j) => item(j, "q-r-", ["Review", "accent"], "Measurements to review", `${j.title}. Submitted by ${personName(pendingSpec(d, j.id)!.by)}.`, "Open measurements", job(j.id, "specs"))),
    ...sent.map((j) => {
      const h = health(d, j);
      return item(j, "q-s-", [h.light === "red" ? "Follow up" : "With customer", lightTone[h.light]], `${money(quoteTotals(quoteOf(d, j.id)!).total)} quotation out`,
        `${j.title}. Sent ${dayInText(quoteOf(d, j.id)!.sentAt || j.at.quoted || NOW)}. ${j.nextAction}.`, "Open job", job(j.id, "money"));
    }),
  ];
  return {
    summary: `${plural(toPrepare.length, "quotation")} to prepare, ${toApprove.length} to approve and ${sent.length} with customers. ${plural(measures.length, "measure-up")} overdue.`,
    numbers: [
      { label: "With customers", value: money(value), delta: plural(sent.length, "quotation"), tone: "up", note: "sent, no answer yet", source: "pulse",
        spark: shape(sent.length > 1 ? sent.map((j) => quoteTotals(quoteOf(d, j.id)!).total) : [0, value]) },
      { label: "Measure-up to quotation", value: speed.days + " days", delta: "Target " + speed.target, tone: speed.days > speed.target ? "down" : "up", note: "average, last 60 days", source: "pulse",
        spark: shape(turnaround(d).map((t) => t.days)) },
    ],
    items,
  };
}

function jobsArea(d: OpsData): Pick<Area, "summary" | "items" | "numbers"> {
  const live = liveJobs(d);
  const emergencies = live.filter((j) => j.urgency === "emergency");
  const delays = live.filter((j) => ["deposit", "production", "qc"].includes(j.stage) && health(d, j).light === "red");
  const qc = live.filter((j) => j.stage === "qc" && health(d, j).light !== "red");
  const ready = live.filter((j) => j.stage === "ready" && !nextAppt(d, j.id));
  const making = live.filter((j) => j.stage === "production" || j.stage === "qc");
  const visits = dayAppts(d, TODAY);
  const weeks = weekly(d);
  const items: Item[] = [
    ...emergencies.map((j) => ({
      id: "o-e-" + j.id, who: who(d, j), org: j.id, at: fmtDay(j.nextDue), tag: ["Emergency", "bad"] as [string, TagTone], title: j.title,
      text: j.description, note: `${j.nextAction}.`, source: "diary", action: { label: "Open job", go: job(j.id, "visits") },
    })),
    ...delays.map((j) => ({
      id: "o-d-" + j.id, who: who(d, j), org: j.id, at: "Due " + dayInText(j.nextDue), tag: [health(d, j).label, "bad"] as [string, TagTone],
      title: `Production delay: ${j.title.toLowerCase()}`, text: `${health(d, j).reason}. ${j.nextAction}.`,
      note: waitingSupplier(d, j.id)[0] ? `Waiting on ${waitingSupplier(d, j.id)[0].supplier}.` : undefined,
      source: waitingSupplier(d, j.id).length ? "supplier" : "workshop", action: { label: "Open job", go: job(j.id, "make") },
    })),
    ...ready.map((j) => ({
      id: "o-r-" + j.id, who: who(d, j), org: j.id, at: "Due " + dayInText(j.nextDue), tag: ["Ready to fit", "ok"] as [string, TagTone],
      title: `${j.title}: fitting not booked`, text: "Passed quality check and sitting in the workshop. No fitting in the diary.",
      note: `Needs ${plural(j.crew, "glazier")} for about ${Math.round(j.visitMins / 30) / 2} hours.`, source: "workshop",
      action: { label: "Book fitting", go: () => goModule("schedule", { ids: [j.id], id: j.id, label: who(d, j) }) },
    })),
    ...qc.map((j) => ({
      id: "o-q-" + j.id, who: who(d, j), org: j.id, at: fmtWhen(j.nextDue), tag: ["Quality check", "warn"] as [string, TagTone],
      title: j.title, text: `${j.nextAction}.`, source: "workshop", action: { label: "Open job", go: job(j.id, "make") },
    })),
    ...visits.map((a) => {
      const j = jobOf(d, a.jobId)!;
      return {
        id: "o-v-" + a.id, who: who(d, j), org: j.id, at: a.start,
        tag: [a.status === "done" ? "Done" : a.status === "onsite" ? "On site" : "Today", a.status === "booked" ? "neutral" : "ok"] as [string, TagTone],
        title: `${VISIT_LABEL[a.type]} with ${join(a.crew.map(personName))}`, text: `${j.title}.`, source: "diary",
        action: { label: "Open visit", go: job(j.id, "visits") },
      };
    }),
  ];
  return {
    summary: `${emergencies.length ? plural(emergencies.length, "emergency", "emergencies") + " open" : "No emergency calls logged this morning"}. ${plural(delays.length, "production delay")}, ${plural(ready.length, "job")} ready for fitting and not booked.`,
    numbers: [
      { label: "In the workshop", value: String(making.length), delta: plural(delays.length, "delay"), tone: delays.length ? "down" : "up", note: "being made or checked", source: "workshop",
        spark: shape(weeks.map((w) => w.incoming)) },
      { label: "Visits today", value: String(visits.length), delta: plural(ready.length, "fitting") + " to book", tone: ready.length ? "down" : "up", note: "measure-ups and fittings", source: "diary",
        spark: shape([-3, -2, -1, 0, 1, 4, 5, 6].map((n) => dayAppts(d, addDays(TODAY, n)).length)) },
    ],
    items,
  };
}

/* ---------- team, agents ---------- */

function team(d: OpsData): BriefData["team"] {
  const people: TeamNote[] = PEOPLE.filter((p) => p.id !== "ali").map((p) => {
    const away = absent(d, p.id, TODAY);
    const visits = dayAppts(d, TODAY).filter((a) => a.crew.includes(p.id));
    const tasks = openTasks(d, p.id).filter((t) => t.due.slice(0, 10) <= TODAY);
    if (away) return { who: p.id, state: "out", note: away.label + " today." };
    if (visits.length) {
      const a = visits.find((x) => x.status !== "done") || visits[0];
      return { who: p.id, state: visits.length > 1 ? "stretched" : "in", note: `${plural(visits.length, "visit")}. ${VISIT_LABEL[a.type]} at ${a.start}, ${who(d, jobOf(d, a.jobId)!)}.` };
    }
    if (p.kind === "glazier") return { who: p.id, state: "free", note: "Nothing booked today." };
    if (p.kind === "workshop") {
      const n = d.production.filter((o) => o.status === "making" || o.status === "qc" || o.status === "queued").length;
      return { who: p.id, state: "in", note: `${plural(n, "work order")} open in Dublin 22.` };
    }
    return { who: p.id, state: tasks.length > 3 ? "stretched" : "in", note: `${plural(tasks.length, "task")} due today or overdue.` };
  });
  const out = people.filter((p) => p.state === "out").length;
  const booked = people.filter((p) => p.state === "in" || p.state === "stretched").length;
  return { summary: `${people.length - out} of ${people.length} in today, ${booked} with work booked.`, people };
}

function agents(d: OpsData): AgentNote[] {
  const captured = d.enquiries.filter((e) => (e.channel === "missed" || e.channel === "overflow") && waiting(e)).length;
  const flags = d.activity.filter((a) => a.actor === "Operations Agent").length;
  const quotes = d.quotes.filter((q) => q.status === "draft").length;
  const drafts = d.messages.filter((m) => m.status === "draft").length;
  const plans = d.plans.filter((p) => p.status === "proposed").length;
  return [
    { id: "enquiry", did: `Turned ${plural(captured, "missed or overflow call")} into callbacks.`, mins: 20 },
    { id: "operations", did: `Checked every live job against its deadline${flags ? " and flagged " + plural(flags, "exception") : ""}.`, mins: 35 },
    { id: "quotation", did: quotes ? `${plural(quotes, "draft quotation")} waiting for approval. None sent.` : "No draft quotation waiting. None sent.", mins: 25 },
    { id: "comms", did: drafts ? `${plural(drafts, "customer message")} drafted. None sent.` : "No customer message waiting.", mins: 15 },
    { id: "dispatch", did: plans ? `Prepared ${plural(plans, "dispatch plan")} for approval. Nobody moved.` : "Watched the diary for emergencies. Nobody dispatched without approval.", mins: 10 },
  ];
}

function clearList(d: OpsData): string[] {
  const clashes = d.appointments.filter((a) => a.date >= TODAY && !a.note?.startsWith("Provisional") && doubleBooked(d, a)).length;
  const remade = d.production.filter((o) => o.remakeOf && o.status !== "complete" && o.status !== "rejected").length;
  const out = ["every integration (simulated)"];
  if (!clashes) out.push("crew diaries");
  if (!remade) out.push("no remakes open in the workshop");
  const paid = d.payments.filter((p) => hoursBetween(p.at) <= 24 * 7).length;
  if (paid) out.push(`${plural(paid, "payment")} matched to invoices this week`);
  return out;
}

/* ---------- the whole brief ---------- */

export function buildBrief(d: OpsData, w: Words): BriefData {
  const needs = buildNeeds(d);
  const open = needs.filter((n) => !n.closed);
  const parts = { inbox: inboxArea(d), messages: callsArea(d), money: moneyArea(d), customers: quotesArea(d), operations: jobsArea(d) };
  const areas: Area[] = (Object.keys(parts) as AreaId[]).map((id) => ({ id, ...w.areas[id], ...parts[id] }));
  const headline = open.length
    ? first(join(open.slice(0, 2).map((n) => n.line))) + "."
    : "Every decision that needed the office this morning has been handled.";
  const people = team(d);
  const bots = agents(d);
  const items = briefing(d);
  const count = (id: string) => items.find((i) => i.id === id)?.count || 0;
  const waitingCalls = d.enquiries.filter((e) => e.channel !== "email" && waiting(e)).length;
  const moneyNow = d.invoices.filter((i) => i.status === "requested" && !jobOf(d, i.jobId)?.cancelled);
  const emergencies = count("emergency");
  const order = priorities(d);
  return {
    compiledAt: w.compiledAt,
    readMins: w.readMins,
    status: open.some((n) => n.light === "red") ? "act" : open.length || approvals(d).length ? "watch" : "calm",
    headline,
    needs,
    priorities: order,
    areas,
    team: people,
    agents: bots,
    clear: clearList(d),
    voice: {
      lang: w.lang,
      rate: w.rate,
      script: [
        { target: "headline", text: `Good morning {owner}. Here is your brief for {today}. ${headline}` },
        ...needs.map((n) => ({ target: n.id, text: n.speak })),
        { target: "inbox", text: `On email. ${count("enquiries") ? plural(count("enquiries"), "enquiry", "enquiries") + " unanswered across email and phone." : "No enquiry is unanswered."} Drafts wait for your approval.` },
        { target: "messages", text: waitingCalls ? `On the phones. ${plural(waitingCalls, "callback")} open. Start with the oldest.` : "On the phones. Every caller has been rung back." },
        { target: "money", text: moneyNow.length ? `On money. ${said(moneyNow.reduce((t, i) => t + i.amount, 0))} is waiting to be paid across ${plural(moneyNow.length, "invoice")}.` : "On money. Nothing is waiting to be paid." },
        { target: "customers", text: `On quotations. ${plural(count("quotes-due"), "quotation")} to prepare, ${count("drafts")} to approve, and ${count("awaiting")} with customers. ${plural(count("measures"), "measure-up")} overdue.` },
        { target: "operations", text: `On jobs. ${emergencies ? plural(emergencies, "emergency", "emergencies") + " open." : "No emergency calls."} ${plural(count("delays"), "production delay")}, and ${plural(count("ready"), "job")} ready to fit but not booked.` },
        { target: "coming", text: "{coming}" },
        { target: "agents", text: "Overnight the agents drafted and flagged. Nothing was sent and nobody was dispatched." },
        { target: "clear", text: order.length ? `Suggested first move: ${order[0].text.toLowerCase()}. That is the brief, {owner}.` : "That is the brief, {owner}." },
      ],
    },
  };
}
