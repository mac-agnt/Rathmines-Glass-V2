/* Agents › Org chart seed for Kilbride Group: trade supplies and heating installs
   around Cork, from Head office (Little Island), Ballincollig depot and Mallow yard.

   Same schema as the org chart design, so its original data can be pasted in:
   DEPTS, ORCH, AGENTS (built with A), EX, ACT, SCENARIOS and DATA.
   Pulse adds a few optional fields, all safe to leave out:
   - DEPTS[].lead: the team lead's id when it is not the team's own id.
   - shape, tint on any agent: its AgentFace. An agent whose id is an AGENT_DEFS id
     takes that agent's real shape and tint, and Message opens its chat in Agents › Team.
   - ask on any other agent: what its Message button asks Helios instead.
   Team colours are the agent tints in FACE_TINTS, so the chart adds no new colours. */
import { AGENT_DEFS, FACE_SHAPES, FACE_TINTS } from "./data";

const TINT = Object.fromEntries(FACE_TINTS.map((t) => [t[1], { tint: t[0], color: t[2] }]));
const REAL = Object.fromEntries(AGENT_DEFS.map((a) => [a.id, a]));

/* Left to right as the business runs: your office, then a job from the counter to the books. */
export const DEPTS = [
  { id: "office", short: "Office", name: "Owner's office", lead: "briefing", ...TINT.Lemon },
  { id: "sales", short: "Sales", name: "Sales & Counter", lead: "counter", ...TINT.Teal },
  { id: "stock", short: "Stock", name: "Stock & Purchasing", ...TINT.Mint },
  { id: "installs", short: "Installs", name: "Operations & Installs", lead: "visits", ...TINT.Coral },
  { id: "aftercare", short: "Aftercare", name: "Customers & Aftercare", ...TINT.Sky },
  { id: "finance", short: "Finance", name: "Finance & Credit", lead: "credit", ...TINT.Tangerine },
  { id: "admin", short: "Admin", name: "Compliance & Admin", lead: "ops", ...TINT.Violet },
];

const leadOf = (dept) => {
  const d = DEPTS.find((x) => x.id === dept);
  return d ? d.lead || d.id : dept;
};

export const STATUS = { live: "Live", idle: "Idle", approval: "Waiting on a person", planned: "Planned" };

export const ORCH = {
  id: "orch", kind: "orch", dept: null, name: "Helios", status: "live",
  role: "Routes every signal to the right team",
  summary: "Reads every email, WhatsApp, web form and sync as it lands, decides which team owns it and hands it over with the record attached. It tracks each one to done. Anything that writes to a customer, spends money or changes a limit waits for a person.",
  triggers: ["Email to sales@ or accounts@", "WhatsApp from a customer or installer", "Web form or enquiry", "The 02:00 sweep and the 07:00 briefing", "A team lead escalates"],
  tools: ["Gmail", "WhatsApp", "Web forms", "Sage", "Xero", "HubSpot"],
  outputs: "A routed task with an owner, a due time and the record it belongs to.",
  gate: "Customer messages, spend over €10,000 and credit limits always wait for Martin or Aoife.",
  handoffs: [],
  shape: "wide-eyed", tint: TINT.Lime.tint,
};

/* What the orchestrator does, for its card. */
export const DUTIES = [
  ["Reads every email, WhatsApp and form", "M4 6h16v12H4z M4 7l8 6 8-6"],
  ["Routes each task to the team that owns it", "M16 3h5v5 M4 20 21 3 M21 16v5h-5 M15 15l6 6 M4 4l5 5"],
  ["Holds anything customer-facing for your yes", "M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z M9 12l2 2 4-4"],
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
  /* Owner's office */
  A("briefing", "office", "Briefing", REAL.briefing.role, "idle",
    "Reads cash, work and approvals overnight and posts the 07:00 briefing to Home and WhatsApp. This morning it put PO-4471 and the Ballincollig lease in front of you and left the rest alone.",
    ["Every weekday at 07:00", "A team lead escalates overnight"], ["Tasks", "Approvals", "Sage", "WhatsApp"],
    "One briefing with at most three things that need you, each with one action.", ["office.approvals", "office.report"]),
  A("office.approvals", "office", "Approval Router", "Sends each approval to the right person", "live",
    "Runs every request through the approval rules: over €10,000 goes to Martin, the rest to Aoife. Each decision is written as the person who made it.",
    ["An approval is raised", "A request sits unanswered for 4 hours"], ["Approvals", "Tasks", "Gmail"],
    "Each request in the right queue, with its steps, owner and due time.", ["briefing"],
    "It routes requests. Only a person approves them.", { ask: "What needs my decision today?" }),
  A("office.report", "office", "Weekly Report", "Writes Monday's management one-pager", "idle",
    "Pulls last week's numbers from every area, flags anything that moved more than 10% and sends one page to the management team before Monday's meeting.",
    ["Mondays at 08:00"], ["Sage", "Xero", "Tasks", "Gmail"],
    "A one-page report filed against the week and emailed to four people.", ["close"], "",
    { ask: "Which tasks slipped last week?" }),
  A("office.lease", "office", "Lease Watch", "Keeps property dates in front of you", "approval",
    "Tracks the leases at Little Island, Ballincollig and Mallow. The Ballincollig notice closes Thursday and needs your decision. The depot carried 38% of counter revenue this year.",
    ["90 days before a lease date", "A notice period opens"], ["Files", "Tasks", "Calendar"],
    "A decision pack with the revenue, the rent share and a draft email to Hegarty Property.", ["briefing", "finance.forecast"],
    "Renewal emails go out only after Martin decides.", { ask: "Should we renew the Ballincollig lease?" }),
  A("office.handover", "office", "Weekend Handover", "Writes Friday's on-call note", "idle",
    "Every Friday at 16:30 it lists the open jobs, who is on call and any customer still waiting on an answer, and sends it to the weekend rota.",
    ["Fridays at 16:30"], ["Tasks", "Site visits", "WhatsApp"],
    "A handover note on WhatsApp for the on-call rota.", ["installs.rota"], "",
    { ask: "Which work is running late before the weekend?" }),

  /* Sales & Counter */
  A("counter", "sales", "Counter Assistant", REAL.counter.role, "live",
    "Works beside Niamh on the trade counter and answers price, stock and account questions in seconds. 14 answered this week; the two credit-limit calls went to Niamh.",
    ["A question at the counter or on the phone", "A trade customer asks for their balance"], ["Price book", "Stock levels", "Sage", "HubSpot"],
    "An answer with price, stock and account status, and a quote task when one is needed.", ["sales.quotes", "sales.accounts"],
    "It never changes a credit limit. Those calls go to Niamh."),
  A("sales.enquiries", "sales", "Enquiry Follow-up", "Answers new enquiries within minutes", "live",
    "Replies to every web and email enquiry in your tone, asks the two questions the counter always needs and opens the quote task. 11 followed up today.",
    ["Web form or email enquiry", "An enquiry lands after 17:00"], ["Web forms", "HubSpot", "Gmail", "Tasks"],
    "A first reply and a quote task with the details filled in.", ["sales.quotes", "installs.surveys"],
    "First replies never quote a price.", { ask: "Who enquired this week?" }),
  A("sales.quotes", "sales", "Quote Builder", "Prices quotes from the survey and price book", "approval",
    "Builds each quote from the survey notes, the price book and current stock. The heat pump quote for Ó Riain, Glanmire is with Niamh.",
    ["A survey is completed", "The counter asks for a quote"], ["Price book", "Stock levels", "Files", "Gmail"],
    "A priced quote as a PDF, ready to send.", ["stock", "sales.accounts"],
    "Quotes over €5,000 are checked by Niamh before they go.", { ask: "Which quotes are waiting to go out?" }),
  A("sales.accounts", "sales", "Trade Accounts", "Opens and reviews trade accounts", "idle",
    "Checks credit applications, sets the account up in Sage and HubSpot and reviews limits each quarter. Casey Builders' rise from €10,000 to €18,000 is with the second approver.",
    ["A credit application arrives", "Quarterly limit review"], ["Sage", "HubSpot", "Files"],
    "A new account with terms, or a limit change sent for approval.", ["credit", "office.approvals"],
    "Limits are set by Aoife. The agent only proposes them.", { ask: "Which accounts are over their credit limit?" }),
  A("sales.prices", "sales", "Price Book", "Keeps counter prices in line with suppliers", "idle",
    "Updates the price book when Munster Plumbing or another supplier changes a price, and checks the June agreement still holds.",
    ["A supplier price list arrives", "Monthly price check"], ["Price book", "Supplier portal", "Files"],
    "An updated price book and the lines whose margin dropped.", ["counter"],
    "Price changes over 5% wait for Niamh.", { ask: "Which prices changed this month?" }),
  A("sales.online", "sales", "Online Orders", "Takes trade orders from the web shop", "planned",
    "Will take trade orders from the web shop, check stock and book a collection slot at the nearest depot.",
    ["A web order is placed"], ["Web forms", "Stock levels", "WhatsApp"],
    "A confirmed order with a collection slot.", ["stock.deliveries"], "",
    { ask: "How much comes in through online orders?" }),

  /* Stock & Purchasing */
  A("stock", "stock", "Stock Watch", REAL.stock.role, "live",
    "Compares reorder points with what the week's jobs need. Two lines drop below reorder point before Thursday, so it raised the order lines that became PO-4471.",
    ["Thursdays at 09:00", "A job is booked that needs stock"], ["Stock levels", "Site visits", "Sage"],
    "Order lines for anything that runs short before the job that needs it.", ["stock.orders", "stock.suppliers"]),
  A("stock.orders", "stock", "Purchase Orders", "Raises orders from flagged lines", "approval",
    "Turns Stock Watch's lines into a purchase order at agreed prices. PO-4471 for €14,280 to Munster Plumbing is over the €10,000 threshold, so it is with Martin.",
    ["Order lines are raised", "A supplier confirms a price"], ["Approvals", "Supplier portal", "Sage"],
    "A purchase order sent for sign-off, then on to the supplier.", ["office.approvals", "stock.deliveries"],
    "Orders over €10,000 wait for Martin. Smaller ones wait for Aoife.", { ask: "What needs my decision on PO-4471?" }),
  A("stock.suppliers", "stock", "Supplier Prices", "Checks supplier invoices against agreed prices", "idle",
    "Matches every supplier invoice line against the June agreement with Munster Plumbing and the other suppliers, and flags anything billed above it.",
    ["A supplier invoice arrives"], ["Sage", "Files", "Gmail"],
    "A list of overcharged lines with a draft query to the supplier.", ["sales.prices", "finance.bank"],
    "Queries to suppliers go out after Aoife reads them.", { ask: "Are we paying Munster Plumbing the agreed prices?" }),
  A("stock.deliveries", "stock", "Deliveries", "Tracks deliveries into all three depots", "live",
    "Follows each order from the supplier to Little Island, Ballincollig or Mallow, and tells the installer when the parts for their job have landed.",
    ["A supplier dispatch notice", "A delivery is booked in"], ["Supplier portal", "Gmail", "WhatsApp"],
    "An expected date on every open order, and a message when it lands.", ["installs.rota"], "",
    { ask: "Which deliveries are due this week?" }),
  A("stock.vans", "stock", "Van Stock", "Counts what is on each van", "planned",
    "Will keep a running count of fittings on each van from the job sheets, so installers restock before a job instead of during it.",
    ["A job sheet is signed off", "A van returns to the depot"], ["Stock levels", "WhatsApp"],
    "A restock list per van each evening.", ["stock"], "", { ask: "What is on the vans this week?" }),

  /* Operations & Installs */
  A("visits", "installs", "Visit Scout", REAL.visits.role, "live",
    "Watches the site-visit board across all three depots. Four visits are booked this week and Thursday's 09:00 depot check at Ballincollig still has nobody on it. Séamus is the only installer free.",
    ["A visit is created or moved", "A visit is still unassigned the day before"], ["Site visits", "Calendar", "Tasks", "WhatsApp"],
    "Every visit with an installer, a time and the parts it needs.", ["installs.rota", "aftercare.updates"],
    "Moving an installer's day needs Tom's yes."),
  A("installs.rota", "installs", "Van Rota", "Plans which van goes where", "live",
    "Plans each van's day across Little Island, Ballincollig and Mallow, and moves jobs when a van is off the road. This morning it gave Van 04's two Douglas jobs to Séamus.",
    ["A van is off the road", "Tomorrow's jobs are confirmed at 16:00"], ["Site visits", "Calendar", "WhatsApp"],
    "Tomorrow's rota, sent to each installer by 17:00.", ["aftercare.updates", "visits"], "",
    { ask: "Which jobs are running late?" }),
  A("installs.surveys", "installs", "Survey Booker", "Books surveys before an install", "idle",
    "Books boiler and heat pump surveys into the first free slot near the customer, and sends the installer the enquiry notes.",
    ["A quote needs a survey", "A heat pump enquiry"], ["Site visits", "Calendar", "HubSpot"],
    "A booked survey with the notes attached.", ["visits", "sales.quotes"], "",
    { ask: "Which site visits are booked this week?" }),
  A("installs.jobsheets", "installs", "Job Sheets", "Turns installer messages into job sheets", "live",
    "Reads installers' WhatsApp messages and photos, fills in the job sheet and asks for anything missing, like a meter reading or a serial number.",
    ["An installer sends a WhatsApp", "A job is marked done"], ["WhatsApp", "Site visits", "Files"],
    "A complete job sheet, ready to invoice.", ["finance.invoicing"], "",
    { ask: "Which jobs were finished today?" }),
  A("installs.timesheets", "installs", "Timesheets", "Collects hours every Friday", "live",
    "Reminds anyone who hasn't filed hours and sends Tom the list still outstanding. 9 of 12 are in this week.",
    ["Fridays at 15:00"], ["Tasks", "WhatsApp"],
    "A complete week of hours for payroll.", ["close"],
    "Tom signs off the week before it goes to payroll.", { ask: "Who hasn't filed hours this week?" }),

  /* Customers & Aftercare */
  A("aftercare", "aftercare", "Aftercare Desk", "Looks after customers once the job is done", "live",
    "Owns everything after the install: callbacks, service reminders and keeping customers posted. Seven callbacks are open, and Ó Riain, Glanmire has had two.",
    ["A customer gets in touch about a finished job", "Weekly callback review"], ["WhatsApp", "Gmail", "Site visits", "HubSpot"],
    "A clear next step for every open customer issue.", ["aftercare.callbacks", "visits"],
    "Refunds and write-offs go to Aoife.", { ask: "Which site visits are booked for callbacks?" }),
  A("aftercare.callbacks", "aftercare", "Callback Triage", "Sorts warranty callbacks", "live",
    "Sorts each callback into install fault, part failure or user error, checks the warranty and books the first visit. First-visit fix is at 82%.",
    ["A callback is logged", "The same site twice in 90 days"], ["Site visits", "Files", "WhatsApp"],
    "A booked callback with the likely cause and the parts to bring.", ["visits", "stock"], "",
    { ask: "Which site visits are booked this week?" }),
  A("aftercare.service", "aftercare", "Service Reminders", "Books annual services before they lapse", "idle",
    "Finds boilers due their annual service in the next six weeks and offers each customer three times.",
    ["Six weeks before a service is due"], ["Site visits", "WhatsApp", "Calendar"],
    "Service visits booked from the customer's reply.", ["installs.rota"], "",
    { ask: "Which boilers are due a service?" }),
  A("aftercare.updates", "aftercare", "Job Updates", "Keeps customers posted on WhatsApp", "live",
    "Tells customers when the installer is on the way, when a job moves and when their parts arrive, from approved templates only.",
    ["An installer sets off", "A job moves"], ["WhatsApp", "Site visits"],
    "A message to the customer at each step.", ["aftercare"],
    "Only sends templates Martin has approved.", { ask: "Which customers were told about a change today?" }),
  A("aftercare.reviews", "aftercare", "Reviews", "Asks happy customers for a review", "planned",
    "Will ask for a review a week after a job closes with no callback, and pass anything unhappy straight to the Aftercare Desk.",
    ["Seven days after a job closes"], ["Gmail", "WhatsApp"],
    "Review requests, and a heads-up on any unhappy reply.", ["aftercare"], "",
    { ask: "How are customers rating us?" }),

  /* Finance & Credit */
  A("credit", "finance", "Credit Control", REAL.credit.role, "approval",
    "Watches how each account pays and drafts the chase before you ask. Dunne & Sons went from 12 to 74 days to pay since May, and three drafts are parked for your yes.",
    ["Daily at 08:00", "An account's days to pay jumps"], ["Sage", "Xero", "Gmail"],
    "Chase drafts in your tone, parked until you approve them.", ["close", "finance.forecast"],
    "Sending is a write, so every chase waits for your yes."),
  A("close", "finance", "Month-end close", REAL.close.role, "live",
    "Three agents working one close. August is down to one decision, what to do about Dunne & Sons. Everything else reconciles.",
    ["Last working day at 17:00"], ["Sage", "Xero", "Files"],
    "The close pack: aged debt, margin by area and the cash position.", ["office.report"],
    "The close is signed off by Aoife."),
  A("finance.invoicing", "finance", "Invoicing", "Bills every finished job", "live",
    "Raises an invoice from each signed-off job sheet with the right VAT and terms. 148 posted to Xero overnight.",
    ["A job sheet is signed off", "A retainer date"], ["Sage", "Xero", "Gmail"],
    "Invoices raised, sent and posted to Xero.", ["credit", "ops"],
    "Invoices over €20,000 are checked by Aoife.", { ask: "What posted to Xero overnight?" }),
  A("finance.bank", "finance", "Bank Match", "Matches bank lines to invoices", "idle",
    "Matches each bank line to an invoice or a receipt, and lists anything it can't explain for Aoife.",
    ["New bank lines at 06:00"], ["Bank feed", "Sage", "Xero"],
    "A reconciled ledger and a short query list.", ["close"], "",
    { ask: "Who owes us the most?" }),
  A("finance.forecast", "finance", "Cash Forecast", "Looks 13 weeks ahead", "idle",
    "Projects cash 13 weeks out from open orders, invoices, wages and the VAT date, and shows what moves if Dunne & Sons doesn't pay.",
    ["Mondays at 07:30", "A large invoice is paid or written off"], ["Sage", "Bank feed"],
    "A rolling 13-week cash view with the risks named.", ["briefing"], "",
    { ask: "Who owes us the most?" }),
  A("finance.vat", "finance", "VAT & Returns", "Prepares the VAT return", "idle",
    "Prepares the VAT return from Sage with the workings for review. August was filed on Friday.",
    ["Ten days before a VAT date"], ["Sage", "ROS"],
    "A draft return with the workings, ready for the accountant.", ["close"],
    "Filed only by Aoife or the accountant.", { ask: "When is the next VAT return due?" }),

  /* Compliance & Admin */
  A("ops", "admin", "Ops Watchdog", REAL.ops.role, "live",
    "Sits on every sync and automation. It renewed the Xero connection at 02:14, before its token lapsed, and 148 invoices posted overnight. Every connection is live.",
    ["A connection comes up for renewal", "Nightly checks at 03:00"], ["Xero", "Sage", "HubSpot"],
    "A morning note: every sync checked, and what posted overnight.", ["finance.invoicing", "admin.backups"],
    "Adding a new connection needs an admin to sign in."),
  A("admin.certs", "admin", "Certificates", "Watches certificates and insurance", "idle",
    "Gives sixty days' notice before an installer certificate or policy lapses. Séamus's gas safe registration runs to 14 November. His reminder went out and the renewal is booked.",
    ["60 days before an expiry date"], ["Files", "Tasks", "Gmail"],
    "A renewal task for the owner of each certificate.", ["visits"], "",
    { ask: "Which certificates expire soon?" }),
  A("admin.backups", "admin", "Backups", "Checks every nightly backup", "idle",
    "Confirms all six nightly backups finished and the restore test passed. All six were clean at 03:00.",
    ["Daily at 03:00"], ["System health"],
    "A clean bill of health in the morning note.", ["ops"], "",
    { ask: "Is system health OK?" }),
  A("admin.access", "admin", "Access Review", "Reviews who can see and do what", "idle",
    "Checks roles and grants each month, flags access nobody has used in 90 days and logs every permission change. 41 changes this month.",
    ["The first of the month", "Someone joins or leaves"], ["Roles and grants", "Audit log"],
    "A short access report for Martin.", ["office.report"],
    "Access is removed by an admin, never by the agent.", { ask: "Who has access to the accounts?" }),
  A("admin.gdpr", "admin", "Data Protection", "Keeps customer data handling in order", "planned",
    "Will keep the processing records current and pull together any subject access request within the month.",
    ["A data request arrives", "A new system is connected"], ["Files", "Audit log"],
    "Updated processing records and a ready response pack.", ["ops"],
    "Responses go out only after Martin reads them.", { ask: "What customer data do we hold?" }),
];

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
  "orch": ["Routing every new signal", "Holding drafts for approval", "The 02:00 overnight sweep"],
  "briefing": ["The 07:00 briefing", "What needs you today", "Overnight changes"],
  "office.approvals": ["Approval routing over €10,000", "Reminders on open requests", "Decision history"],
  "office.report": ["Monday's one-pager", "Moves over 10%", "Management email"],
  "office.lease": ["Lease dates", "Decision packs", "Landlord emails"],
  "office.handover": ["Open jobs", "On-call rota", "Customers waiting"],
  "counter": ["Price checks", "Stock at each depot", "Account balances"],
  "sales.enquiries": ["First replies", "Qualifying questions", "Quote tasks"],
  "sales.quotes": ["Survey pricing", "Heat pump quotes", "Quote PDFs"],
  "sales.accounts": ["Credit applications", "New trade accounts", "Quarterly limit reviews"],
  "sales.prices": ["Supplier price lists", "Margin checks", "Price book updates"],
  "sales.online": ["Web shop orders", "Stock checks", "Collection slots"],
  "stock": ["Reorder points", "Stock for booked jobs", "Supplier lead times"],
  "stock.orders": ["Purchase orders", "Agreed prices", "Sign-off routing"],
  "stock.suppliers": ["Invoice line checks", "The June agreement", "Supplier queries"],
  "stock.deliveries": ["Dispatch notices", "Depot bookings", "Parts-landed messages"],
  "stock.vans": ["Van counts", "Restock lists", "Fittings used per job"],
  "visits": ["The site-visit board", "Unassigned visits", "Parts per visit"],
  "installs.rota": ["Tomorrow's rota", "Vans off the road", "Jobs across three depots"],
  "installs.surveys": ["Boiler surveys", "Heat pump site checks", "Enquiry notes"],
  "installs.jobsheets": ["WhatsApp photos", "Meter readings", "Serial numbers"],
  "installs.timesheets": ["Friday reminders", "Missing hours", "Payroll list"],
  "aftercare": ["Open callbacks", "Customer next steps", "Repeat sites"],
  "aftercare.callbacks": ["Callback causes", "Warranty checks", "First visits"],
  "aftercare.service": ["Annual service dates", "Three-time offers", "Bookings from replies"],
  "aftercare.updates": ["On-the-way messages", "New arrival times", "Parts arrived"],
  "aftercare.reviews": ["Review requests", "Unhappy replies", "Ratings"],
  "credit": ["Days-to-pay watch", "Chase drafts", "Instalment offers"],
  "close": ["Aged debt", "Margin by area", "Cash position"],
  "finance.invoicing": ["Job invoices", "VAT and terms", "Posting to Xero"],
  "finance.bank": ["Bank lines", "Receipt matching", "Query list"],
  "finance.forecast": ["13-week cash view", "Wages and VAT dates", "At-risk debt"],
  "finance.vat": ["VAT return drafts", "Workings", "ROS deadlines"],
  "ops": ["Connection health", "Token renewals", "Nightly sync checks"],
  "admin.certs": ["Gas safe registrations", "Insurance renewals", "Renewal tasks"],
  "admin.backups": ["Nightly backups", "Restore tests", "Morning health note"],
  "admin.access": ["Roles and grants", "Unused access", "Permission log"],
  "admin.gdpr": ["Processing records", "Subject access requests", "New systems"],
};

/* What each agent is doing now. Live agents with more than one line cycle through them. */
export const ACT = {
  "orch": ["Routing a web enquiry to Sales", "Sweeping the accounts inbox", "Holding 3 chase drafts for your yes", "Filing a WhatsApp photo to a job"],
  "briefing": ["Next briefing tomorrow at 07:00"],
  "office.approvals": ["Routing PO-4471 to Martin", "Sending a €2,140 order to Aoife", "Nudging a request open 4 hours"],
  "office.report": ["Next report Monday at 08:00"],
  "office.lease": ["Ballincollig decision due Thursday"],
  "office.handover": ["Next handover Friday at 16:30"],
  "counter": ["Pricing radiators for Casey Builders", "Checking stock at Ballincollig", "Looking up a trade balance"],
  "sales.enquiries": ["Replying to McKenna Transport", "Opening a quote task", "Asking for a boiler model"],
  "sales.quotes": ["Ó Riain quote is with Niamh"],
  "sales.accounts": ["Waiting for a credit application"],
  "sales.prices": ["Waiting for a supplier price list"],
  "stock": ["Checking Thursday's jobs against stock", "Two lines below reorder point", "Comparing supplier lead times"],
  "stock.orders": ["PO-4471 is waiting on Martin"],
  "stock.suppliers": ["Waiting for a supplier invoice"],
  "stock.deliveries": ["Tracking a Munster delivery to Mallow", "Booking a pallet into Little Island", "Telling Séamus his parts landed"],
  "visits": ["Finding someone for Thursday 09:00", "Checking this week's four visits", "Matching parts to Wednesday's jobs"],
  "installs.rota": ["Moving Van 04's Douglas jobs", "Drafting tomorrow's rota", "Balancing jobs across three depots"],
  "installs.surveys": ["Waiting for a survey request"],
  "installs.jobsheets": ["Reading a meter photo from Séamus", "Filling a job sheet for Casey Builders", "Asking for a missing serial number"],
  "installs.timesheets": ["9 of 12 timesheets in", "Nudging three people for hours"],
  "aftercare": ["Reviewing seven open callbacks", "Setting next steps for Ó Riain"],
  "aftercare.callbacks": ["Sorting a warranty callback", "Checking a part's warranty", "Booking a first visit"],
  "aftercare.service": ["Next check Monday"],
  "aftercare.updates": ["Telling a customer Séamus is on the way", "Sending a new arrival time"],
  "credit": ["Three chase drafts parked for your yes"],
  "close": ["Reconciling the August ledger", "Checking margin by area", "Matching posted invoices"],
  "finance.invoicing": ["Raising an invoice from a job sheet", "Posting invoices to Xero", "Applying VAT and terms"],
  "finance.bank": ["Next bank lines at 06:00"],
  "finance.forecast": ["Next refresh Monday at 07:30"],
  "finance.vat": ["August filed on Friday"],
  "ops": ["Xero renewed at 02:14, 148 invoices posted", "Checking every connection", "Watching tonight's syncs"],
  "admin.certs": ["Séamus's renewal is booked"],
  "admin.backups": ["All six backups clean at 03:00"],
  "admin.access": ["Next review on the 1st"],
};

/* Workflows the Run button plays: [agent id, what it does at that step], and the line it ends on. */
export const SCENARIOS = [
  { id: "overdue", name: "Overdue invoice gets chased", done: "Done. The chase to Dunne & Sons is waiting for your yes.", steps: [
    ["orch", "The 02:00 sweep finds INV-10428 at 74 days and routes it to Finance."],
    ["credit", "Nothing is in dispute. Drafts a chase offering two instalments."],
    ["aftercare", "Checks there is no open callback on the Dunne & Sons account."],
    ["finance.forecast", "Marks €28,410 as at risk in the 13-week cash view."],
    ["office.approvals", "Puts the chase in your approvals. Nothing is sent until you say yes."]]},
  { id: "visit", name: "Site visit gets booked", done: "Done. Survey booked for Wednesday at 14:00. Nothing needs you.", steps: [
    ["orch", "A boiler replacement enquiry lands from Ó Riain, Glanmire."],
    ["sales.enquiries", "Replies in four minutes and asks for the boiler model."],
    ["installs.surveys", "Books the survey for Wednesday at 14:00."],
    ["visits", "Puts it on the board. Séamus is the nearest installer."],
    ["aftercare.updates", "Sends Paul the time and Séamus's name on WhatsApp."]]},
  { id: "stock", name: "Stock runs low", done: "Done. PO-4471 is waiting for your yes.", steps: [
    ["orch", "Thursday's jobs are confirmed. Sends the parts list to Stock."],
    ["stock", "Two lines fall below reorder point before Thursday."],
    ["stock.suppliers", "Munster Plumbing can cover both at the June agreement price."],
    ["stock.orders", "Raises PO-4471 for €14,280. Over €10,000, so it goes to Martin."],
    ["office.approvals", "Puts PO-4471 at the top of your approvals."]]},
  { id: "xero", name: "Xero comes up for renewal", done: "Done. 148 invoices posted. Nothing needs you.", steps: [
    ["orch", "The 02:00 sweep sees the Xero token is close to lapsing."],
    ["ops", "Renews the connection at 02:14, before anything queues."],
    ["finance.invoicing", "Posts 148 invoices to Xero overnight."],
    ["briefing", "Notes it in the 07:00 briefing. Nothing needs you."]]},
  { id: "van", name: "A van goes off the road", done: "Done. Both Douglas jobs are covered. Nothing needs you.", steps: [
    ["orch", "Tom reports Van 04 off the road at Ballincollig."],
    ["visits", "Finds the two Douglas jobs and Thursday's depot check affected."],
    ["installs.rota", "Gives both Douglas jobs to Séamus and rebalances his day."],
    ["aftercare.updates", "Tells both Douglas customers their new arrival time."],
    ["briefing", "Notes it for tomorrow's briefing. Nothing needs you."]]},
];

/* Data layer: what each team keeps in the shared database, and which agents use each table. */
export const DATA = {
  office: { name: "Office data", tables: [["Briefings", ["briefing"]], ["Approvals", ["office.approvals", "stock.orders", "credit"]], ["Reports", ["office.report", "close"]], ["Leases & property", ["office.lease"]]] },
  sales: { name: "Sales data", tables: [["Enquiries", ["sales.enquiries", "counter"]], ["Quotes", ["sales.quotes", "sales.enquiries"]], ["Trade accounts", ["sales.accounts", "credit", "counter"]], ["Price book", ["sales.prices", "counter", "sales.quotes"]], ["Web orders", ["sales.online"]]] },
  stock: { name: "Stock data", tables: [["Stock levels", ["stock", "counter", "sales.quotes"]], ["Purchase orders", ["stock.orders", "office.approvals"]], ["Supplier prices", ["stock.suppliers", "sales.prices"]], ["Deliveries", ["stock.deliveries"]], ["Van stock", ["stock.vans"]]] },
  installs: { name: "Job data", tables: [["Site visits", ["visits", "installs.surveys", "installs.rota"]], ["Van rota", ["installs.rota"]], ["Job sheets", ["installs.jobsheets", "finance.invoicing"]], ["Timesheets", ["installs.timesheets", "close"]]] },
  aftercare: { name: "Customer data", tables: [["Callbacks", ["aftercare.callbacks", "aftercare"]], ["Service dates", ["aftercare.service"]], ["Customer messages", ["aftercare.updates", "sales.enquiries"]], ["Reviews", ["aftercare.reviews"]]] },
  finance: { name: "Financial data", tables: [["Invoices", ["finance.invoicing", "credit", "close"]], ["Payments", ["credit", "finance.bank"]], ["Bank lines", ["finance.bank"]], ["VAT periods", ["finance.vat"]], ["Cash forecast", ["finance.forecast", "close"]]] },
  admin: { name: "Admin data", tables: [["Integrations", ["ops"]], ["Certificates", ["admin.certs"]], ["Backups", ["admin.backups", "ops"]], ["Roles & grants", ["admin.access"]], ["Processing records", ["admin.gdpr"]]] },
};

/* The one database underneath. */
export const DB = {
  name: "Kilbride Group database",
  blurb: "One source of truth for Little Island, Ballincollig and Mallow. Every agent reads and writes here, and anything that leaves the business waits for a person.",
  syncs: ["Xero", "Sage", "HubSpot", "Gmail", "WhatsApp"],
};

/* The connectors: each tool that used to be a silo, what it holds, where that lands and who
   watches it. Re-skin them here. Every one is live: the demo shows the tools working.
   - id: the tool's key in the brand logo file under components/, which draws its real logo.
   - last: when it last synced. note: an optional line of reassurance under what it brings in.
   - holds: what sits in the tool, with a count each (sample figures, like the rest of the seed).
   - feeds: the DATA teams it lands in. by: the agent that looks after it (an agent id, or "orch"). */
export const CONNECTORS = [
  { id: "xero", name: "Xero", status: "live", last: "Last sync 4 minutes ago",
    brings: "Brings in invoices, payments, bank lines and VAT periods.",
    holds: [["Invoices", "12,480"], ["Payments", "9,214"], ["Bank lines", "31,060"], ["VAT periods", "24"]],
    feeds: ["finance"], by: "ops", how: "Watched by" },
  { id: "sage", name: "Sage", status: "live", last: "Last sync 3 minutes ago",
    brings: "Brings in stock levels, purchase orders, supplier prices and the price book.",
    holds: [["Stock lines", "4,312"], ["Purchase orders", "1,906"], ["Supplier prices", "8,740"], ["Price book lines", "6,150"]],
    feeds: ["stock", "sales"], by: "stock", how: "Kept in step by" },
  { id: "hubspot", name: "HubSpot", status: "live", last: "Last sync 6 minutes ago",
    brings: "Brings in contacts, enquiries, quotes and trade accounts.",
    holds: [["Contacts", "2,418"], ["Enquiries", "1,127"], ["Quotes", "864"], ["Trade accounts", "519"]],
    feeds: ["sales", "aftercare"], by: "counter", how: "Worked by" },
  { id: "gmail", name: "Gmail", status: "live", last: "Last read just now",
    brings: "Brings in the shared mailboxes: sales@, accounts@ and supplier invoices.",
    note: "Helios reads and files. Nothing is sent without your yes.",
    holds: [["Threads", "18,930"], ["Supplier invoices", "2,204"], ["Enquiries by email", "1,348"], ["Attachments filed", "5,612"]],
    feeds: ["office", "finance", "sales"], by: "orch", how: "Read by" },
  { id: "whatsapp", name: "WhatsApp", status: "live", last: "Last message just now",
    brings: "Brings in customer messages, installer photos and job updates.",
    holds: [["Conversations", "3,286"], ["Photos filed to jobs", "7,904"], ["Callbacks raised", "412"], ["Job updates", "2,870"]],
    feeds: ["aftercare", "installs"], by: "visits", how: "Routed by" },
];

/* What each table holds and where it comes from: [rows, the connector that feeds it or ""].
   Keyed by the table names in DATA. Sample figures; a table with no connector is made in Pulse. */
export const TABLE_ROWS = {
  "Briefings": ["214", ""], "Approvals": ["1,038", ""], "Reports": ["96", ""], "Leases & property": ["7", ""],
  "Enquiries": ["1,127", "hubspot"], "Quotes": ["864", "hubspot"], "Trade accounts": ["519", "hubspot"], "Price book": ["6,150", "sage"], "Web orders": ["342", ""],
  "Stock levels": ["4,312", "sage"], "Purchase orders": ["1,906", "sage"], "Supplier prices": ["8,740", "sage"], "Deliveries": ["2,655", ""], "Van stock": ["388", ""],
  "Site visits": ["3,104", ""], "Van rota": ["52", ""], "Job sheets": ["2,870", "whatsapp"], "Timesheets": ["1,460", ""],
  "Callbacks": ["412", "whatsapp"], "Service dates": ["1,935", ""], "Customer messages": ["3,286", "whatsapp"], "Reviews": ["271", ""],
  "Invoices": ["12,480", "xero"], "Payments": ["9,214", "xero"], "Bank lines": ["31,060", "xero"], "VAT periods": ["24", "xero"], "Cash forecast": ["26", ""],
  "Integrations": ["5", ""], "Certificates": ["38", ""], "Backups": ["730", ""], "Roles & grants": ["46", ""], "Processing records": ["19", ""],
};
