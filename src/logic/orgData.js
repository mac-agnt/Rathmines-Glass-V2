/* Agents › Org chart and Records › Data for Rathmines Glass. All data is fictional.

   Same schema as the org chart design: DEPTS, ORCH, AGENTS (built with A), EX, ACT,
   SCENARIOS and DATA. Pulse adds a few optional fields, all safe to leave out:
   - DEPTS[].lead: the team lead's id when it is not the team's own id.
   - shape, tint on any agent: its AgentFace. An agent whose id is an AGENT_DEFS id
     takes that agent's real shape and tint, and Message opens its chat in Agents › Team.
   - ask on any other agent: what its Message button asks Helios instead.
   Team colours are the agent tints in FACE_TINTS, so the chart adds no new colours.
   Counts are read from the operating store, so they move when the records do. */
import { AGENT_DEFS, FACE_SHAPES, FACE_TINTS } from "./data";
import { getState } from "../ops/store";
import { approvals, customerOf, dayAppts, liveJobs, plural, unscheduled } from "../ops/selectors";
import { TODAY, ms, NOW } from "../ops/clock";

const db = () => getState().data;
const TINT = Object.fromEntries(FACE_TINTS.map((t) => [t[1], { tint: t[0], color: t[2] }]));
const REAL = Object.fromEntries(AGENT_DEFS.map((a) => [a.id, a]));

const unanswered = () => db().enquiries.filter((e) => e.status === "new" || e.status === "callback");
const lateCalls = () => unanswered().filter((e) => e.callbackDue && ms(e.callbackDue) < ms(NOW));
const drafts = () => db().messages.filter((m) => m.status === "draft");
const openOrders = () => db().supplierOrders.filter((s) => s.status !== "received");
const waitingFor = (agent) => approvals(db()).filter((a) => a.agent === agent).length;

/* Left to right as a job runs: the phone, the office, the diary, the money, the customer. */
export const DEPTS = [
  { id: "desk", short: "Desk", name: "Customer Desk", lead: "enquiry", ...TINT.Sky },
  { id: "operations", short: "Operations", name: "Operations and workshop", ...TINT.Violet },
  { id: "dispatch", short: "Dispatch", name: "Scheduling and dispatch", ...TINT.Coral },
  { id: "quotes", short: "Quotes", name: "Quotes and payments", lead: "quotation", ...TINT.Tangerine },
  { id: "comms", short: "Updates", name: "Customer updates", ...TINT.Teal },
];

const leadOf = (dept) => {
  const d = DEPTS.find((x) => x.id === dept);
  return d ? d.lead || d.id : dept;
};

export const STATUS = { live: "Live", idle: "Idle", approval: "Waiting on a person", planned: "Proposed" };

export const ORCH = {
  id: "orch", kind: "orch", dept: null, name: "Helios", status: "live",
  role: "Routes each signal to the right agent",
  summary: "Reads the demo records, decides which agent a piece of work belongs to and hands it over with the job attached. Anything that reaches a customer, moves a crew or releases work to the workshop waits for the office.",
  triggers: ["A new or missed call is recorded", "An enquiry email is recorded", "A measurement is submitted", "The 07:00 briefing", "An agent escalates"],
  tools: ["Calls (proposed)", "Email (proposed)", "Xero (simulated)", "Square (simulated)", "Operational diary"],
  outputs: "A routed task with an owner, a due time and the job it belongs to.",
  gate: "Messages, dispatch and workshop release always wait for Ali or Danielle.",
  handoffs: [],
  shape: "wide-eyed", tint: TINT.Lime.tint,
};

/* What the orchestrator does, for its card. */
export const DUTIES = [
  ["Reads enquiries, visits and jobs as they change", "M4 6h16v12H4z M4 7l8 6 8-6"],
  ["Hands each piece of work to the agent that owns it", "M16 3h5v5 M4 20 21 3 M21 16v5h-5 M15 15l6 6 M4 4l5 5"],
  ["Holds anything customer-facing for approval", "M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z M9 12l2 2 4-4"],
];

const A = (id, dept, name, role, status, summary, triggers, tools, outputs, handoffs, gate, extra) => {
  const real = REAL[id];
  return {
    id, dept, kind: id === leadOf(dept) ? "head" : "sub", name, role, status, summary, triggers, tools, outputs,
    handoffs: handoffs || [], gate: gate || "",
    shape: (extra && extra.shape) || (real && real.shape) || "",
    tint: (extra && extra.tint) || (real && real.tint) || "",
    ...(extra || {}),
  };
};

export const AGENTS = [
  /* Customer Desk */
  A("enquiry", "desk", "Enquiry Agent", REAL.enquiry.role, "live",
    "Sorts each recorded call and email by service, brand and urgency, spots likely emergencies and lines up the callback with an owner and a time.",
    ["A call or email is recorded", "A missed call is recorded", "A callback time passes"], ["Enquiries", "Customers", "Tasks"],
    "A classified enquiry with an owner and a callback time.", ["operations", "dispatch"],
    "It never rings or replies to anyone. The office does that."),
  A("desk.missed", "desk", "Missed Call Watch", "Keeps missed calls from going quiet", "idle",
    "Lists every missed call without a callback and raises it as the due time gets close.",
    ["A missed call is recorded"], ["Enquiries", "Tasks"],
    "A callback task for the office.", ["enquiry"], "", { ask: "Which calls are waiting for a callback?" }),
  A("desk.overflow", "desk", "Phone Overflow", "Would take a message when the lines are busy", "planned",
    "Proposed only. It would take a name, number and short description when the office cannot pick up. The phone system has not been checked.",
    ["All office lines are busy"], ["Telephony (proposed)"],
    "A message recorded as an enquiry.", ["enquiry"],
    "Nothing is connected. It needs the phone provider confirmed first.", { ask: "Which calls are waiting for a callback?" }),
  A("desk.dedupe", "desk", "Duplicate Check", "Matches new enquiries to existing customers", "idle",
    "Compares phone, email and name across the three brands before a new customer record is made.",
    ["A new enquiry is recorded"], ["Customers", "Enquiries"],
    "A suggested match for the office to confirm.", ["enquiry"],
    "It suggests. A person links or creates the record.", { ask: "Which enquiries are new today?" }),

  /* Operations and workshop */
  A("operations", "operations", "Operations Agent", REAL.operations.role, "live",
    "Reads every live job for a missed deadline, a blocker or a late order, and writes the morning briefing in priority order.",
    ["Every morning at 07:00", "A deadline passes", "A supplier date slips"], ["Jobs", "Production orders", "Supplier orders", "Tasks"],
    "A briefing with the job number, the owner and the next action.", ["dispatch", "comms", "quotation"],
    "It changes no stage on its own."),
  A("ops.deadlines", "operations", "Deadline Watch", "Flags jobs drifting past their next action", "idle",
    "Checks each live job's next action date and marks what is due or overdue.",
    ["Every hour in office hours"], ["Jobs", "Tasks"],
    "An exception on the Control Centre.", ["operations"], "", { ask: "Which jobs are urgent or blocked?" }),
  A("ops.briefing", "operations", "Morning Briefing", "Puts the day in order before the crews leave", "idle",
    "Builds the briefing from the same records every page reads.",
    ["Every morning at 07:00"], ["Jobs", "Appointments", "Enquiries"],
    "A short ordered list on Home and Briefing.", ["operations"], "", { ask: "What needs attention today?" }),
  A("ops.workshop", "operations", "Workshop Watch", "Follows production, quality checks and supplier dates", "idle",
    "Follows each work order in Dublin 22 and each supplier order against the date it is needed.",
    ["A work order moves stage", "A supplier date passes"], ["Production orders", "Supplier orders"],
    "A warning on the job when a fitting date is at risk.", ["operations", "comms"],
    "The workshop builds only from an approved measurement.", { ask: "What is happening in the workshop?" }),

  /* Scheduling and dispatch */
  A("dispatch", "dispatch", "Dispatch Agent", REAL.dispatch.role, "approval",
    "Reads the diary, skills and absences, finds who is free and drafts an emergency plan that shows which appointments would move.",
    ["An emergency is recorded", "A job is ready for fitting", "Someone is away"], ["Appointments", "Team absences", "Jobs"],
    "A proposed plan with crew, time and the moves it causes.", ["comms", "operations"],
    "Nobody is dispatched until the office approves the plan."),
  A("dispatch.gaps", "dispatch", "Diary Gaps", "Finds jobs that still need a slot", "idle",
    "Lists jobs waiting for a measure-up or fitting and the crews with room for them.",
    ["A job reaches a stage that needs a visit"], ["Jobs", "Appointments"],
    "A shortlist of slots for the office to book.", ["dispatch"], "", { ask: "Which jobs still need a diary slot?" }),
  A("dispatch.emergency", "dispatch", "Emergency Planner", "Drafts the quickest safe make-safe visit", "approval",
    "Weighs who is closest and qualified against what would have to move.",
    ["An enquiry is marked emergency"], ["Appointments", "Team absences"],
    "A plan parked in Approvals.", ["dispatch"],
    "Approval is required before anyone is moved.", { ask: "Is any emergency plan waiting for approval?" }),

  /* Quotes and payments */
  A("quotation", "quotes", "Quotation Agent", REAL.quotation.role, "approval",
    "Drafts a quotation from the approved measurement, then watches for the answer and the deposit.",
    ["A measurement is approved", "A quotation goes unanswered", "A deposit is overdue"], ["Measurements", "Quotations", "Invoices", "Payments"],
    "A draft quotation for office approval.", ["comms", "operations"],
    "A draft is never sent by the agent. Prices are illustrative."),
  A("quotes.pricing", "quotes", "Pricing Draft", "Builds the lines from each measured opening", "idle",
    "Turns every opening on the approved measurement into a priced line.",
    ["A measurement is approved"], ["Measurements", "Quotations"],
    "Draft lines with VAT at the rate set in Settings.", ["quotation"],
    "The office checks every price.", { ask: "Which quotations need preparing?" }),
  A("quotes.deposit", "quotes", "Deposit Watch", "Follows deposits and balances", "idle",
    "Lists requested payments that have not arrived and drafts the reminder.",
    ["A requested payment passes its date"], ["Invoices", "Payments"],
    "A reminder draft handed to Customer Communications.", ["comms"],
    "No payment is taken. Xero and Square are simulated.", { ask: "Which deposits are outstanding?" }),

  /* Customer updates */
  A("comms", "comms", "Customer Communications Agent", REAL.comms.role, "approval",
    "Writes reminders, progress updates and delay notices from what is on the job, and parks each one for the office.",
    ["A visit is booked", "A supplier date slips", "A payment reminder is due"], ["Drafts", "Tasks", "Jobs"],
    "A draft message on the job, waiting for approval.", ["operations"],
    "Sending is simulated, and only after approval."),
  A("comms.reminders", "comms", "Visit Reminders", "Drafts the note before a visit", "idle",
    "Prepares the reminder with the date, time and who is coming.",
    ["The day before a visit"], ["Appointments", "Drafts"],
    "A reminder draft.", ["comms"],
    "A person sends it.", { ask: "What visits are booked today?" }),
  A("comms.delays", "comms", "Delay Notices", "Drafts an honest notice when a date moves", "idle",
    "Writes what changed and the next date that is known.",
    ["A supplier or workshop date slips"], ["Supplier orders", "Drafts"],
    "A delay notice draft.", ["comms"],
    "A person sends it.", { ask: "Which supplier orders are late?" }),
];

/* Heads that wait for a person say so only while something of theirs is waiting. */
for (const a of AGENTS.filter((x) => x.id === "dispatch" || x.id === "quotation" || x.id === "comms")) {
  Object.defineProperty(a, "status", { enumerable: true, get: () => (waitingFor(a.id) ? "approval" : "idle") });
}

/* Faces: agents without a real Pulse face take their team's tint and a shape no one else in the team has. */
const SHAPES = FACE_SHAPES.map((s) => s[0]);
DEPTS.forEach((d, di) => {
  const team = AGENTS.filter((a) => a.dept === d.id);
  const used = new Set(team.map((a) => a.shape).filter(Boolean));
  let k = di * 5;
  team.forEach((a) => {
    if (!a.tint) a.tint = d.tint;
    if (a.shape) return;
    while (used.has(SHAPES[k % SHAPES.length])) k++;
    a.shape = SHAPES[k % SHAPES.length];
    used.add(a.shape);
    k++;
  });
});

/* What each agent handles, for the inspector. */
export const EX = {
  "orch": ["Routing each new signal", "Holding drafts for approval", "The 07:00 briefing"],
  "enquiry": ["Classifying calls and emails", "Spotting emergencies", "Callback times"],
  "desk.missed": ["Missed calls", "Callback tasks", "Due times"],
  "desk.overflow": ["Busy lines", "Taking a message", "Not connected yet"],
  "desk.dedupe": ["Matching phone and email", "One record per customer", "Three brands"],
  "operations": ["Blockers", "Overdue actions", "The briefing"],
  "ops.deadlines": ["Next action dates", "Exceptions", "Owners"],
  "ops.briefing": ["Priority order", "Job numbers", "Home and Briefing"],
  "ops.workshop": ["Work orders", "Quality checks", "Supplier dates"],
  "dispatch": ["Free crews", "Emergency plans", "Absences"],
  "dispatch.gaps": ["Unscheduled jobs", "Open slots", "Skills needed"],
  "dispatch.emergency": ["Make-safe visits", "Moves caused", "Approval"],
  "quotation": ["Quotation drafts", "Answers", "Deposits"],
  "quotes.pricing": ["Measured openings", "Quotation lines", "VAT"],
  "quotes.deposit": ["Requested payments", "Reminders", "Balances"],
  "comms": ["Reminders", "Progress updates", "Delay notices"],
  "comms.reminders": ["Visit reminders", "Dates and times", "Crew names"],
  "comms.delays": ["Supplier slips", "New dates", "Honest wording"],
};

const named = (jobId) => { const d = db(); const j = d.jobs.find((x) => x.id === jobId); return j ? customerOf(d, j).name : jobId; };
const draftLines = () => { const l = drafts(); return l.length ? l.slice(0, 3).map((m) => "Draft waiting: " + m.subject) : ["No drafts waiting"]; };

/* What each agent is doing now. Live agents with more than one line cycle through them. */
export const ACT = {
  get orch() { return [`Holding ${plural(approvals(db()).length, "decision")} for approval`, `Following ${plural(liveJobs(db()).length, "live job")}`]; },
  get enquiry() { const l = unanswered(); return l.length ? [`${plural(l.length, "enquiry", "enquiries")} to answer`, ...(lateCalls().length ? [`${plural(lateCalls().length, "callback")} past due`] : []), "Sorting by urgency and brand"] : ["Every enquiry is answered"]; },
  "desk.missed": ["Watching for missed calls"],
  "desk.overflow": ["Proposed, not connected"],
  "desk.dedupe": ["Checking new enquiries against customers"],
  get operations() { const n = liveJobs(db()).filter((j) => j.blocked).length; return ["Reading deadlines on live jobs", n ? `${plural(n, "job")} blocked` : "No job is blocked", `${plural(openOrders().length, "supplier order")} open`]; },
  "ops.deadlines": ["Checking next action dates"],
  "ops.briefing": ["Next briefing tomorrow at 07:00"],
  "ops.workshop": ["Following the Dublin 22 workshop"],
  get dispatch() { const w = waitingFor("dispatch"); return w ? [`${plural(w, "plan")} waiting for approval`] : [`${plural(dayAppts(db(), TODAY).length, "visit")} in the diary today`, `${plural(unscheduled(db()).length, "job")} still need a slot`]; },
  get "dispatch.gaps"() { return [`${plural(unscheduled(db()).length, "job")} without a slot`]; },
  "dispatch.emergency": ["Ready for the next emergency"],
  get quotation() { const w = waitingFor("quotation"); return w ? [`${plural(w, "quotation")} waiting for approval`] : ["Watching for approved measurements"]; },
  "quotes.pricing": ["Waiting for an approved measurement"],
  "quotes.deposit": ["Following requested payments"],
  get comms() { return draftLines(); },
  "comms.reminders": ["Preparing tomorrow's visit reminders"],
  get "comms.delays"() { const s = openOrders().find((o) => o.expected < TODAY); return s ? [`Supplier date passed on ${s.jobId}, ${named(s.jobId)}`] : ["No supplier date has slipped"]; },
};

/* Workflows the Run button plays: [agent id, what it does at that step], and the line it ends on. */
export const SCENARIOS = [
  { id: "emergency", name: "Emergency glazing call", done: "Done. The plan waits for office approval. Nobody has been dispatched.", steps: [
    ["orch", "A broken shopfront call is recorded and routed to the Customer Desk."],
    ["enquiry", "Marks it an emergency because the property is open, and sets the callback."],
    ["dispatch", "Finds a qualified crew and shows which appointment would move."],
    ["dispatch.emergency", "Parks the plan in Approvals."],
    ["comms", "Drafts the arrival message to send once the plan is approved."]]},
  { id: "quote", name: "Measure-up becomes a quotation", done: "Done. The draft quotation waits for approval.", steps: [
    ["orch", "A measurement is submitted from site."],
    ["operations", "Checks nothing is missing before it goes to the office."],
    ["quotes.pricing", "Prices each opening once the measurement is approved."],
    ["quotation", "Assembles the draft quotation and parks it for approval."]]},
  { id: "deposit", name: "Deposit is overdue", done: "Done. A reminder is drafted. Nothing is sent without approval.", steps: [
    ["orch", "A requested deposit passes its date."],
    ["quotes.deposit", "Confirms no payment is recorded against the invoice."],
    ["comms", "Drafts a short reminder on the job."],
    ["operations", "Keeps production held until the deposit is recorded."]]},
  { id: "delay", name: "Supplier date slips", done: "Done. The delay notice waits for approval.", steps: [
    ["orch", "A supplier order passes its expected date."],
    ["ops.workshop", "Works out which fitting date is at risk."],
    ["comms.delays", "Drafts an honest notice with what is known."],
    ["dispatch", "Flags the diary slot so the office can decide whether to move it."]]},
];

/* Data layer: what each team keeps in the shared database, and which agents use each table. */
export const DATA = {
  desk: { name: "Customer data", tables: [["Enquiries", ["enquiry", "desk.missed", "desk.dedupe"]], ["Customers", ["desk.dedupe", "comms"]], ["Messages", ["comms", "enquiry"]]] },
  operations: { name: "Job data", tables: [["Jobs", ["operations", "ops.deadlines", "ops.briefing"]], ["Production orders", ["ops.workshop", "operations"]], ["Supplier orders", ["ops.workshop", "comms.delays"]]] },
  dispatch: { name: "Diary data", tables: [["Appointments", ["dispatch", "dispatch.gaps", "comms.reminders"]], ["Dispatch plans", ["dispatch", "dispatch.emergency"]], ["Team absences", ["dispatch"]]] },
  quotes: { name: "Money data", tables: [["Measurements", ["quotes.pricing", "quotation"]], ["Quotations", ["quotation", "quotes.pricing"]], ["Invoices", ["quotation", "quotes.deposit"]], ["Payments", ["quotes.deposit"]]] },
  comms: { name: "Message data", tables: [["Drafts", ["comms", "comms.reminders", "comms.delays"]], ["Tasks", ["operations", "enquiry"]]] },
};

/* The one database underneath. */
export const DB = {
  name: "Rathmines Glass database",
  blurb: "One record per customer and job across Rathmines Glass, Mirrors Dublin and Slim Glaze Heritage. This is a demo held in your browser; anything that would leave the business waits for a person.",
  syncs: ["Xero", "Square", "Email", "Telephony"],
};

/* The connectors: each tool or paper habit, what it holds, where that lands and which agent
   looks after it. Nothing is connected for real, and every card says so.
   - status: "simulated" (in use at the business, imitated here), "proposed" (not checked yet)
     or "replaced" (its job is done inside this workspace).
   - holds: counts read from the demo records.
   - feeds: the DATA teams it lands in. by: the agent that looks after it (an agent id, or "orch"). */
const count = (list) => String(list.length);
export const CONNECTORS = [
  { id: "xero", name: "Xero", status: "simulated", last: "Confirmed in use, simulated in this demo",
    brings: "Would bring in invoices and their payment status.",
    note: "Nothing is read from or written to a real Xero account.",
    get holds() { const d = db(); return [["Invoices", count(d.invoices)], ["Quotations", count(d.quotes)]]; },
    feeds: ["quotes"], by: "quotation", how: "Watched by" },
  { id: "square", name: "Square", status: "simulated", last: "Confirmed in use, simulated in this demo",
    brings: "Would bring in card payments against deposits and balances.",
    note: "No card is charged from this demo.",
    get holds() {
      const card = db().payments.filter((p) => p.method === "Square");
      return [["Card payments", String(card.length)], ["Jobs paid by card", String(new Set(card.map((p) => p.jobId)).size)]];
    },
    feeds: ["quotes"], by: "quotation", how: "Watched by" },
  { id: "email", name: "Email", status: "proposed", last: "Proposed, unverified",
    brings: "Would file enquiry emails against the right customer and job.",
    note: "The mail provider, Gmail or Outlook, has not been confirmed.",
    get holds() { const d = db(); return [["Enquiries by email", String(d.enquiries.filter((e) => e.channel === "email").length)], ["Message drafts", String(drafts().length)]]; },
    feeds: ["desk", "comms"], by: "enquiry", how: "Would be read by" },
  { id: "phone", name: "Telephony", status: "proposed", last: "Proposed, unverified",
    brings: "Would record calls and missed calls as enquiries.",
    note: "The phone system has not been checked. Calls here are entered or simulated.",
    get holds() { const d = db(); return [["Enquiries", count(d.enquiries)], ["To answer", String(unanswered().length)]]; },
    feeds: ["desk"], by: "enquiry", how: "Would be read by" },
  { id: "diary", name: "Paper diary", status: "replaced", last: "Replaced by the operational diary here",
    brings: "Measure-ups, fittings and emergency visits now sit in one shared diary.",
    note: "No paper pages have been scanned or imported.",
    get holds() { const d = db(); return [["Appointments", count(d.appointments)], ["Absences", count(d.absences)]]; },
    feeds: ["dispatch"], by: "dispatch", how: "Looked after by" },
];

/* What each table holds and where it comes from: [rows, the connector that feeds it or ""].
   Keyed by the table names in DATA. A table with no connector is made in this workspace. */
const row = (get, from) => ({ enumerable: true, get: () => [String(get(db()).length), from] });
export const TABLE_ROWS = Object.defineProperties({}, {
  "Enquiries": row((d) => d.enquiries, "phone"),
  "Customers": row((d) => d.customers, ""),
  "Messages": row((d) => d.messages, "email"),
  "Jobs": row((d) => d.jobs, ""),
  "Production orders": row((d) => d.production, ""),
  "Supplier orders": row((d) => d.supplierOrders, ""),
  "Appointments": row((d) => d.appointments, "diary"),
  "Dispatch plans": row((d) => d.plans, ""),
  "Team absences": row((d) => d.absences, ""),
  "Measurements": row((d) => d.measurements, ""),
  "Quotations": row((d) => d.quotes, ""),
  "Invoices": row((d) => d.invoices, "xero"),
  "Payments": row((d) => d.payments, "square"),
  "Drafts": row((d) => d.messages.filter((m) => m.status === "draft"), ""),
  "Tasks": row((d) => d.tasks, ""),
});
