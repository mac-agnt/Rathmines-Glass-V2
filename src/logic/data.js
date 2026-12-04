/* Demo data and pure helpers for Rathmines Glass on Pulse. Every record, person
   at a customer and amount is fictional. Anything that counts or names a job is
   read from the operating store (src/ops) through its selectors, so it moves when
   the records do. */
import { getState, goModule, openJob, actions, setUi } from "../ops/store";
import {
  approvals, briefing, byUrgency, customerOf, dayAppts, depositPaid, exceptions, health, isLive, jobOf, jobValue,
  liveJobs, money, nextAppt, outstandingRows, personName, plural, propertyOf, quoteOf, quoteTotals, STAGE_LABEL,
  turnaround, unscheduled, VISIT_LABEL, waitingSupplier,
} from "../ops/selectors";
import { PEOPLE as STAFF, BRANDS, SUPPLIERS } from "../ops/fixtures";
import { dayInText, daysBetween, fmtDay, fmtWhen, ms, NOW, TODAY } from "../ops/clock";

const db = () => getState().data;
const who = (d, j) => customerOf(d, j).name;
const crewOf = (a) => a.crew.map(personName).join(" and ");
const unanswered = (d) => d.enquiries.filter((e) => e.status === "new" || e.status === "callback")
  .sort((a, b) => ms(a.callbackDue || "2027-01-01T00:00") - ms(b.callbackDue || "2027-01-01T00:00"));
const lateCall = (e) => !!e.callbackDue && ms(e.callbackDue) < ms(NOW);
const forgottenQuotes = (d) => liveJobs(d).filter((j) => j.stage === "measured" && d.measurements.some((m) => m.jobId === j.id && m.status === "approved") && !quoteOf(d, j.id));
const draftQuotes = (d) => liveJobs(d).filter((j) => quoteOf(d, j.id)?.status === "draft");
const owedDeposits = (d) => liveJobs(d).filter((j) => j.stage === "accepted" && !depositPaid(d, j.id));
const draftMessages = (d) => d.messages.filter((m) => m.status === "draft");
const openSupplier = (d) => d.supplierOrders.filter((s) => s.status !== "received");
const lateSupplier = (d) => openSupplier(d).filter((s) => s.expected < TODAY);

const INK="var(--ink)", BODY="var(--body)", DIM="var(--dim)", FAINT="var(--faint)";
const LIME="var(--accent)", GREEN="var(--ok)", AMBER="var(--warn)", RED="var(--bad)", NEUTRAL="var(--neutral)";
const MONO="var(--mono)";

const ICONS = {
  navHome:"M12 3.2 3.6 9.1v10a1.5 1.5 0 0 0 1.5 1.5h13.8a1.5 1.5 0 0 0 1.5-1.5v-10L12 3.2Z M8.9 13.1h2l1-2.6 1.5 5 1.1-2.4h1.6",
  navAgents:"M12 2.4v2.3 M12 2.4a.9.9 0 1 0 0-.02 M8.2 6.5h7.6A2.2 2.2 0 0 1 18 8.7v5.1a2.2 2.2 0 0 1-2.2 2.2H8.2A2.2 2.2 0 0 1 6 13.8V8.7a2.2 2.2 0 0 1 2.2-2.2Z M9.9 10.6v1.4 M14.1 10.6v1.4 M6 10h-1.9 M18 10h1.9 M9.2 18.6h5.6 M9.2 21.2h5.6",
  navDash:"M4 5.6h7.2v5.1H4V5.6Z M13.6 5.6H20v8.6h-6.4V5.6Z M4 13.1h7.2v5.3H4v-5.3Z M13.6 16.6H20v1.8h-6.4v-1.8Z",
  navWork:"M9.4 4.4h5.2a1.4 1.4 0 0 1 1.4 1.4v1.1h2.4A1.6 1.6 0 0 1 20 8.5v9.1a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 17.6V8.5a1.6 1.6 0 0 1 1.6-1.6H8V5.8a1.4 1.4 0 0 1 1.4-1.4Z M8 6.9h8 M9.6 13.3l1.8 1.8 3.4-3.6",
  navRecords:"M12 3.6c3.9 0 7 1.1 7 2.5S15.9 8.6 12 8.6 5 7.5 5 6.1 8.1 3.6 12 3.6Z M5 6.1v5.7c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6.1 M5 11.8v5.7c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-5.7",
  navActivity:"M4.6 4.6h14.8A1.6 1.6 0 0 1 21 6.2v11.6a1.6 1.6 0 0 1-1.6 1.6H4.6A1.6 1.6 0 0 1 3 17.8V6.2a1.6 1.6 0 0 1 1.6-1.6Z M6 12.4h2.2l1.5-4.1 2.3 8 1.9-5.4 1.2 1.5H18",
  navAdmin:"M12 2.9 5 5.6v5.9c0 4 2.8 7.1 7 8.6 4.2-1.5 7-4.6 7-8.6V5.6L12 2.9Z M12 8.6a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z M8.8 16.3a3.6 3.6 0 0 1 6.4 0",
  helios:"M21 11.5a8.4 8.4 0 0 1-9 8.4 9.9 9.9 0 0 1-4-.8L3 21l1.9-4.9A8.3 8.3 0 0 1 4 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5Z M8 12h1.6l1.2-2.6 1.6 5 1.4-2.4H16",
  inbox:"M3 13h4l1.5 3h7l1.5-3h4 M3 13l2.4-7A2 2 0 0 1 7.3 4.6h9.4a2 2 0 0 1 1.9 1.4L21 13v4.4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V13Z",
  work:"M6 4.6h12a1.6 1.6 0 0 1 1.6 1.6v12.2A1.6 1.6 0 0 1 18 20H6a1.6 1.6 0 0 1-1.6-1.6V6.2A1.6 1.6 0 0 1 6 4.6Z M8.4 10.4l1.9 1.9 3.9-3.9 M8.4 15.6h7.2",
  approvals:"M12 3.6 19.5 6v6.1c0 4-3.1 6.9-7.5 8.3-4.4-1.4-7.5-4.3-7.5-8.3V6L12 3.6Z M9.2 12.2l2 2 3.6-3.7",
  insights:"M4.5 19.5V13 M9.7 19.5V7.5 M14.9 19.5v-8 M20 19.5V5",
  people:"M12 12.5a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2Z M5 20.2c.9-3.1 3.6-4.9 7-4.9s6.1 1.8 7 4.9",
  orgs:"M4.5 20V6.4A1.4 1.4 0 0 1 5.9 5h6.2a1.4 1.4 0 0 1 1.4 1.4V20 M13.5 10.5h4.6A1.4 1.4 0 0 1 19.5 12v8 M3 20h18 M7.5 8.5h2.5 M7.5 12h2.5 M7.5 15.5h2.5",
  teams:"M9 12a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 12Z M16.5 12.5a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z M2.6 19.6c.8-2.8 3.2-4.4 6.4-4.4s5.6 1.6 6.4 4.4 M17 15.4c2.2.4 3.7 1.8 4.3 4.2",
  locations:"M12 21s6.5-5.6 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21Z M12 12.8a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z",
  visits:"M8 4v3 M16 4v3 M4.5 9.5h15 M6.4 6h11.2A1.9 1.9 0 0 1 19.5 8v10a1.9 1.9 0 0 1-1.9 1.9H6.4A1.9 1.9 0 0 1 4.5 18V8A1.9 1.9 0 0 1 6.4 6Z M9 13.5l1.6 1.6 3.4-3.4",
  autos:"M18.5 8.5A5 5 0 0 0 8.9 7.3 3.8 3.8 0 0 0 6 14.6 M8 17.5l3.2 3.2 M11.2 20.7l3.2-3.2 M11.2 20.7V9.6",
  health:"M3 12.5h3.4l2-5 3 10 2.2-5H21",
  modules:"M6.6 4.4h10.8a2.2 2.2 0 0 1 2.2 2.2v10.8a2.2 2.2 0 0 1-2.2 2.2H6.6a2.2 2.2 0 0 1-2.2-2.2V6.6a2.2 2.2 0 0 1 2.2-2.2Z M4.4 9.6h15.2 M9.6 19.6V9.6",
  agents:"M8.5 3.6h7A2.4 2.4 0 0 1 17.9 6v5.6a2.4 2.4 0 0 1-2.4 2.4h-7A2.4 2.4 0 0 1 6.1 11.6V6a2.4 2.4 0 0 1 2.4-2.4Z M9.6 8.2h.01 M14.4 8.2h.01 M12 14v2.6 M7.6 20.4h8.8 M12 16.6c-2.4 0-4.4 1.7-4.4 3.8h8.8c0-2.1-2-3.8-4.4-3.8Z",
  dash:"M4.4 4.4h6v6h-6v-6Z M13.6 4.4h6v3.6h-6V4.4Z M13.6 11.6h6v8h-6v-8Z M4.4 14h6v5.6h-6V14Z",
  files:"M5 7.2a1.8 1.8 0 0 1 1.8-1.8h3l1.8 2.2h5.6A1.8 1.8 0 0 1 19 9.4v7.4a1.8 1.8 0 0 1-1.8 1.8H6.8A1.8 1.8 0 0 1 5 16.8V7.2Z",
  pulseLine:"M2.5 12.5h3.6l2.1-6.4 3.2 12.2 2.6-8.4 1.8 2.6h5.7",
  records:"M6.4 3.6h7.4l4.2 4.2v12.6H6.4V3.6Z M13.4 3.8v4.2h4.2 M9 12.4h6 M9 16h4",
  tree:"M4.5 6h5 M4.5 12h5 M4.5 18h5 M12.5 6h7 M12.5 12h7 M12.5 18h7",
  graph:"M7 7.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z M17.6 10.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z M9.4 21.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z M8.6 6.4l7.6 2.6 M15.8 11.4l-5.6 5.2",
  bell:"M6 8.5a6 6 0 0 1 12 0c0 6.5 2.6 8.5 2.6 8.5H3.4S6 15 6 8.5Z M10.3 20.5a1.94 1.94 0 0 0 3.4 0",
  brief:"M3.5 17.5h17 M7 17.5a5 5 0 0 1 10 0 M12 5v2.6 M5.4 9.9l1.8 1.3 M18.6 9.9l-1.8 1.3 M9 20.5h6"
};

/* Ontology stays first and is never removed (PulseLogic enforces this too). */
const REC_SECTIONS = [
  {id:"ontology", label:"Ontology", blurb:"How every record connects: entities, predicates and the paths between them."},
  {id:"files", label:"Files", blurb:"Measure sheets, quotations, supplier orders and certificates. All fictional demonstration documents."},
  {id:"contacts", label:"Customers", blurb:"Every customer, property and job across the three brands."},
  {id:"data", label:"Data", blurb:"Where the information comes from, the one database it feeds, and each team's tables."}
];

const STAFF_MAIL = (name) => name.toLowerCase().replace(/[^a-z]+/g, ".") + "@rathminesglass.example";
/* [name, role, email, organisation, tag, colour]. Staff, then the customers with live work, then suppliers. */
const CONTACTS = STAFF.map((p) => [p.name, p.role, STAFF_MAIL(p.name), "Rathmines Glass", "staff", p.tint])
  .concat(liveJobs(db()).map((j) => customerOf(db(), j))
    .map((c) => [c.contact, c.type, c.email, c.name, "customer", "#9fd6f0"]))
  .concat(SUPPLIERS.map((s) => ["Orders desk", "Supplier", s.toLowerCase().replace(/[^a-z]+/g, ".") + "@example.ie", s, "supplier", "#c8b4f0"]));

const FILE_TREE = [
  {type:"folder", id:"f-job", name:"Jobs", depth:0},
  {type:"file", id:"fl-1", name:"RG-1042 Cedar Lane Dental measure sheet.pdf", depth:1, parent:"f-job", indexed:true,
   path:"Jobs / RG-1042", title:"RG-1042 Cedar Lane Dental measure sheet",
   facts:[["TYPE","PDF · 2 pages"],["ADDED","7 Nov 2026"],["INDEXED","Both pages"],["OWNER","Ali"]],
   body:["Wall mirrors for three surgeries at 3 Cedar Lane, Terenure: 2400, 2150 and 1900 mm wide, all 1100 mm high, 6 mm mirror with a flat polished edge.",
     "Surgery 3 needs a 90 by 90 mm socket cut-out. Work has to happen after 17:30 or on a Saturday."],
   links:[["Cedar Lane Dental","org"],["RG-1042","order"],["Quotation","workflow"]]},
  {type:"file", id:"fl-2", name:"RG-1058 fanlight survey notes.pdf", depth:1, parent:"f-job", indexed:true,
   path:"Jobs / RG-1058", title:"RG-1058 fanlight survey notes",
   facts:[["TYPE","PDF · 1 page"],["ADDED","2 Nov 2026"],["INDEXED","The page"],["OWNER","Ali"]],
   body:["Front door fanlight restoration with secondary glazing at 19 Leinster Road West, Harold's Cross.",
     "Photos of the fanlight are still missing. The studio survey cannot be confirmed without a call back."],
   links:[["Orla Dempsey","person"],["RG-1058","order"]]},
  {type:"folder", id:"f-money", name:"Quotations and invoices", depth:0},
  {type:"file", id:"fl-3", name:"INV-1044D O'Neill deposit request.pdf", depth:1, parent:"f-money", indexed:true,
   path:"Quotations and invoices / INV-1044D", title:"INV-1044D O'Neill deposit request",
   facts:[["TYPE","PDF · 1 page"],["VALUE","€2,010"],["ISSUED","2 Nov 2026"],["OWNER","Danielle"]],
   body:["Deposit request for slim double glazing to three sashes at 8 Belgrave Road, Ranelagh.",
     "The work order is released to the Dublin 22 workshop once the deposit is confirmed. The accounting link is simulated in this demo."],
   links:[["Brian O'Neill","person"],["RG-1044","order"]]},
  {type:"folder", id:"f-sup", name:"Supplier orders", depth:0},
  {type:"file", id:"fl-4", name:"SO-501 toughened shopfront pane.pdf", depth:1, parent:"f-sup", indexed:true,
   path:"Supplier orders / SO-501", title:"SO-501 toughened shopfront pane",
   facts:[["TYPE","PDF · 1 page"],["VALUE","€940"],["REQUIRED","11 Nov 2026"],["OWNER","Danielle"]],
   body:["One toughened pane, 2380 by 2140 mm, 10 mm, from the Specialist Toughening Partner for Oakfield Interiors at 112 Thomas Street.",
     "Confirmed for 11 November. RG-1048 stays blocked until the pane is marked received."],
   links:[["Oakfield Interiors","org"],["RG-1048","order"],["Specialist Toughening Partner","org"]]},
  {type:"folder", id:"f-comp", name:"Studio and compliance", depth:0},
  {type:"file", id:"fl-5", name:"Public liability certificate 2026.pdf", depth:1, parent:"f-comp", indexed:false,
   path:"Studio and compliance / Insurance", title:"Public liability certificate 2026",
   facts:[["TYPE","PDF · 4 pages"],["EXPIRES","1 Apr 2027"],["INDEXED","Not indexed"],["OWNER","Danielle"]],
   body:["A sample certificate for the demo. It is not indexed, so Helios cannot answer questions from it."],
   links:[["Rathmines office and studio","location"],["Dublin 22 workshop","location"]]},
  {type:"file", id:"fl-6", name:"Paper diary scan, week of 2 November.pdf", depth:1, parent:"f-comp", indexed:false,
   path:"Studio and compliance / Diary", title:"Paper diary scan, week of 2 November",
   facts:[["TYPE","PDF · 6 pages"],["ADDED","9 Nov 2026"],["INDEXED","Not indexed"],["OWNER","Ali"]],
   body:["A fictional example of the handwritten diary the shared schedule replaces. Handwriting is not indexed."],
   links:[["Scheduling","workflow"]]}
];

const ONTO_NODES = [
  ["Job","entity",500,300,1,"The record everything hangs from: owner, stage, next action, deadline and history."],
  ["Customer","entity",300,190,1,"One customer across Rathmines Glass, Mirrors Dublin and Slim Glaze Heritage."],
  ["Property","entity",700,190,1,"Where the work happens, with its access notes."],
  ["Enquiry","entity",250,430,1,"A call, email or missed call before it becomes a job."],
  ["Appointment","entity",690,430,1,"Measure-ups, installations and emergency calls in one diary."],
  ["Measurement","module",850,320,0,"Revisions submitted from site. The workshop builds only from an approved one."],
  ["Quotation","ledger",390,95,0,"Drafted from approved measurements, sent only after office approval. Xero link simulated."],
  ["Invoice","ledger",620,95,0,"Deposit and balance requests. Xero link simulated."],
  ["Payment","ledger",845,95,0,"Card or bank receipts. Square link simulated."],
  ["Glass unit","module",860,470,0,"Each opening: size, glass, configuration, spacer and edge."],
  ["Work order","module",140,300,0,"What the Dublin 22 workshop is making, with its quality checks."],
  ["Supplier order","module",130,130,0,"Components bought in, with the date they are needed."],
  ["raised for","predicate",395,240,0,"Job to Customer."],
  ["located at","predicate",605,240,0,"Job to Property."],
  ["became","predicate",360,370,0,"Enquiry to Job."],
  ["booked on","predicate",600,370,0,"Job to Appointment."],
  ["billed by","predicate",505,95,0,"Quotation to Invoice."],
  ["needs","predicate",135,215,0,"Work order to Supplier order."]
];

const ONTO_EDGES = [
  [500,300,300,190],[500,300,700,190],[500,300,250,430],[500,300,690,430],
  [500,300,850,320],[500,300,390,95],[500,300,620,95],[500,300,140,300],
  [300,190,250,430],[700,190,690,430],[850,320,860,470],[620,95,845,95],
  [390,95,620,95],[140,300,130,130]
];


const REC_TEMPLATES = [
  ["Field sheet","Records","Labelled fields in a grid. The default for a customer, property or site.",
   "M5 5.5h14v13H5v-13Z M5 10h14 M12 10v8.5","grid"],
  ["Contact card","Records","A portrait, key fields and every linked record in one compact panel.",
   "M12 11.5a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8Z M5.5 19c.8-3 3.3-4.7 6.5-4.7s5.7 1.7 6.5 4.7","card"],
  ["Directory","Records","A sortable table of many records at once, built for lists.",
   "M4.5 6.5h15 M4.5 12h15 M4.5 17.5h15 M4.5 6.5h.01 M4.5 12h.01 M4.5 17.5h.01","rows"],
  ["Timeline","Case work","Ordered events with who did what and when. Good for a job or a remake.",
   "M12 3.5v17 M12 7.5h6 M12 13h-6 M12 18h6","timeline"],
  ["Kanban board","Case work","Cards in columns by status. For anything that moves through stages.",
   "M5 5h4.5v14H5V5Z M9.75 5h4.5v9h-4.5V5Z M14.5 5H19v6h-4.5V5Z","kanban"],
  ["Checklist","Case work","Ticked steps in order, with an owner and a due date on each.",
   "M5 6.5h2l1.4 1.4L11 5.5 M5 12.5h2l1.4 1.4 2.6-2.4 M5 18.5h2l1.4 1.4 2.6-2.4 M15 6.5h4 M15 12.5h4 M15 18.5h4","checklist"],
  ["Ledger","Finance","Rows and running totals. For anything with amounts and dates.",
   "M4 6h16 M4 12h16 M4 18h16 M9 3.5v17","ledger"],
  ["Invoice","Finance","Line items, totals and a status, built to be sent.",
   "M7 3.5h10v17H7v-17Z M9.5 8h5 M9.5 11.5h5 M9.5 15h3","invoice"],
  ["Document","Notes","Long-form text with linked records pulled out down the side.",
   "M7 3.5h7l5 5v12H7v-17Z M14 3.7v5h5 M10 13h6 M10 16.5h4","document"],
  ["Gallery","Notes","A wall of images and files with a caption on each, for a site or a job.",
   "M4.5 6h6v6h-6V6Z M13.5 6h6v6h-6V6Z M4.5 14h6v4h-6v-4Z M13.5 14h6v4h-6v-4Z","gallery"],
  ["Map & locations","Ops","A pinboard of places, with the record's fields beside each pin.",
   "M12 21s6.5-5.6 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21Z M12 12.8a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z","map"],
  ["Schedule","Ops","A calendar of bookings against this record, with recurring rules.",
   "M8 4v3 M16 4v3 M4.5 9.5h15 M6.4 6h11.2A1.9 1.9 0 0 1 19.5 8v10a1.9 1.9 0 0 1-1.9 1.9H6.4A1.9 1.9 0 0 1 4.5 18V8A1.9 1.9 0 0 1 6.4 6Z","schedule"]
];
const REC_TEMPLATE_CATS = ["All","Records","Case work","Finance","Notes","Ops"];

/* ---- admin hub ---- */
/* Demo accounts: [name, job title, email, base, status, level, last seen] */
const BASE = {ali:"Rathmines office", danielle:"Rathmines office", phil:"On the road", sean:"On the road",
  aoife:"On the road", niamh:"Rathmines studio", mark:"Dublin 22 workshop", liam:"Dublin 22 workshop"};
const PEOPLE = STAFF.map((p) => [p.name, p.role, STAFF_MAIL(p.name), BASE[p.id], "active",
  p.kind === "office" ? "Manager" : "Standard", p.id === "ali" ? "Now" : "Demo account"]);
const ROLE_LEVELS = ["Admin","Manager","Standard","External"];
const PERM_KEYS = [["view","View records"],["edit","Edit records"],["approve","Approve decisions"]];
const GRANT_DEFS = [
  ["view","View records","Read anything in scope"],
  ["edit","Edit records","Create and change records"],
  ["approve","Approve decisions","Say yes to parked work"],
  ["pay","Record payments","Mark money as received"],
  ["export","Export data","Download and share out"],
  ["agents","Manage agents","Create and grant agents"],
  ["settings","Change settings","Modules, roles, integrations"],
  ["audit","Read the audit log","Every action, everyone"]
];
const ROLE_SCOPES = ["All records","Their location","Assigned only"];
const DEFAULT_PERMS = {Admin:{view:true,edit:true,approve:true}, Manager:{view:true,edit:true,approve:true},
  Standard:{view:true,edit:true,approve:false}, External:{view:true,edit:false,approve:false}};
/* Nothing here is connected for real: every card says what is simulated or unverified. */
const INTEGRATIONS = [
  {id:"xero", name:"Xero", status:"simulated", label:"Confirmed in use, simulated in this demo",
   does:"Quotations, deposit and balance invoices and payment status.",
   unverified:"Plan, API access, tax settings and which records should sync in each direction."},
  {id:"square", name:"Square", status:"simulated", label:"Confirmed in use, simulated in this demo",
   does:"Card payments for deposits and balances.",
   unverified:"Terminal and online payment setup, and how receipts reconcile to Xero."},
  {id:"email", name:"Email (Outlook or Gmail)", status:"proposed", label:"Proposed, unverified",
   does:"Incoming enquiries and approved customer messages.",
   unverified:"Which provider and mailboxes are used, and who may send from them."},
  {id:"phone", name:"Telephony", status:"proposed", label:"Proposed, unverified",
   does:"Call logging, missed calls and an overflow assistant.",
   unverified:"Current phone system, number porting, recording consent and overflow routing."}
];


/* Background catalogue. Each entry is pure CSS so a tile is the real thing at
   thumbnail size, not a picture of it. */
const BG_DEFS = [
  {id:"bloom", name:"Bloom", cat:"Signature",
   css:"background:radial-gradient(60% 48% at 50% 34%, var(--accent-faint), transparent 72%), radial-gradient(44% 38% at 16% 84%, rgba(255,255,255,.05), transparent 70%)",
   thumb:"background:radial-gradient(62% 58% at 46% 34%, var(--accent-soft), transparent 74%), radial-gradient(50% 46% at 82% 84%, rgba(255,255,255,.08), transparent 72%), var(--surface-2)"},
  {id:"mist", name:"Mist", cat:"Signature",
   css:"background:radial-gradient(52% 44% at 24% 22%, rgba(255,255,255,.07), transparent 70%), radial-gradient(56% 46% at 80% 76%, rgba(255,255,255,.05), transparent 72%)",
   thumb:"background:radial-gradient(58% 52% at 24% 22%, rgba(255,255,255,.16), transparent 72%), radial-gradient(60% 54% at 82% 78%, rgba(255,255,255,.10), transparent 74%), var(--surface-2)"},
  {id:"grid", name:"Grid", cat:"Signature",
   css:"background-image:linear-gradient(var(--border) 1px, transparent 1px),linear-gradient(90deg, var(--border) 1px, transparent 1px);background-size:56px 56px;mask-image:radial-gradient(62% 56% at 50% 46%, #000, transparent 78%);-webkit-mask-image:radial-gradient(62% 56% at 50% 46%, #000, transparent 78%)",
   thumb:"background-color:var(--surface-2);background-image:linear-gradient(var(--border-strong) 1px, transparent 1px),linear-gradient(90deg, var(--border-strong) 1px, transparent 1px);background-size:14px 14px"},
  {id:"none", name:"None", cat:"Signature", css:"", thumb:"background:var(--surface-2)"},

  {id:"aurora", name:"Aurora", cat:"Gradient",
   css:"background:radial-gradient(70% 52% at 18% 8%, var(--bloom-a), transparent 66%), radial-gradient(64% 48% at 84% 22%, var(--bloom-b), transparent 68%), radial-gradient(70% 60% at 50% 104%, var(--bloom-c), transparent 70%);filter:blur(24px)",
   thumb:"background:radial-gradient(72% 60% at 16% 6%, var(--bloom-a), transparent 68%), radial-gradient(66% 54% at 86% 24%, var(--bloom-b), transparent 70%), radial-gradient(74% 66% at 50% 108%, var(--bloom-c), transparent 72%), var(--surface-2)"},
  {id:"horizon", name:"Horizon", cat:"Gradient",
   css:"background:linear-gradient(180deg, transparent 0%, var(--accent-faint) 58%, transparent 100%), radial-gradient(90% 40% at 50% 72%, var(--accent-soft), transparent 70%)",
   thumb:"background:linear-gradient(180deg, var(--surface-2) 0%, var(--accent-faint) 58%, var(--surface-2) 100%), radial-gradient(90% 44% at 50% 74%, var(--accent-soft), transparent 70%)"},
  {id:"dusk", name:"Dusk", cat:"Gradient",
   css:"background:linear-gradient(200deg, var(--bloom-c) -10%, transparent 46%), linear-gradient(20deg, var(--bloom-b) -10%, transparent 52%);opacity:.5",
   thumb:"background:linear-gradient(200deg, var(--bloom-c) -12%, transparent 48%), linear-gradient(20deg, var(--bloom-b) -12%, transparent 54%), var(--surface-2)"},
  {id:"ember", name:"Ember", cat:"Gradient",
   css:"background:radial-gradient(60% 70% at 84% 96%, var(--bloom-a), transparent 64%), radial-gradient(50% 60% at 10% 96%, var(--bloom-c), transparent 66%)",
   thumb:"background:radial-gradient(64% 76% at 84% 100%, var(--bloom-a), transparent 66%), radial-gradient(54% 66% at 8% 100%, var(--bloom-c), transparent 68%), var(--surface-2)"},

  {id:"mesh", name:"Mesh", cat:"Abstract",
   css:"background-image:radial-gradient(var(--border-strong) 1px, transparent 1px);background-size:22px 22px;mask-image:radial-gradient(70% 62% at 50% 46%, #000, transparent 76%);-webkit-mask-image:radial-gradient(70% 62% at 50% 46%, #000, transparent 76%)",
   thumb:"background-color:var(--surface-2);background-image:radial-gradient(var(--border-strong) 1px, transparent 1px);background-size:8px 8px"},
  {id:"contour", name:"Contour", cat:"Abstract",
   css:"background:repeating-radial-gradient(circle at 30% 110%, transparent 0 22px, var(--border) 22px 23px);mask-image:radial-gradient(80% 70% at 40% 80%, #000, transparent 78%);-webkit-mask-image:radial-gradient(80% 70% at 40% 80%, #000, transparent 78%)",
   thumb:"background:repeating-radial-gradient(circle at 26% 116%, var(--surface-2) 0 9px, var(--border-strong) 9px 10px)"},
  {id:"weave", name:"Weave", cat:"Abstract",
   css:"background:repeating-linear-gradient(48deg, transparent 0 16px, var(--border) 16px 17px), repeating-linear-gradient(-48deg, transparent 0 16px, var(--border) 16px 17px);opacity:.7",
   thumb:"background-color:var(--surface-2);background-image:repeating-linear-gradient(48deg, transparent 0 7px, var(--border-strong) 7px 8px), repeating-linear-gradient(-48deg, transparent 0 7px, var(--border-strong) 7px 8px)"},
  {id:"halo", name:"Halo", cat:"Abstract",
   css:"background:repeating-radial-gradient(circle at 50% 50%, transparent 0 46px, var(--accent-line) 46px 47px);mask-image:radial-gradient(60% 60% at 50% 50%, #000, transparent 72%);-webkit-mask-image:radial-gradient(60% 60% at 50% 50%, #000, transparent 72%)",
   thumb:"background:repeating-radial-gradient(circle at 50% 50%, var(--surface-2) 0 11px, var(--accent-line) 11px 12px)"},
  {id:"drift", name:"Drift", cat:"Abstract",
   css:"background:conic-gradient(from 210deg at 32% 38%, var(--bloom-b), transparent 38%), conic-gradient(from 20deg at 76% 70%, var(--bloom-a), transparent 34%);filter:blur(30px);opacity:.6",
   thumb:"background:conic-gradient(from 210deg at 32% 38%, var(--bloom-b), transparent 38%), conic-gradient(from 20deg at 76% 70%, var(--bloom-a), transparent 34%), var(--surface-2)"},
  {id:"scan", name:"Scanlines", cat:"Abstract",
   css:"background:repeating-linear-gradient(0deg, var(--border) 0 1px, transparent 1px 7px);mask-image:linear-gradient(180deg, #000, transparent 88%);-webkit-mask-image:linear-gradient(180deg, #000, transparent 88%)",
   thumb:"background-color:var(--surface-2);background-image:repeating-linear-gradient(0deg, var(--border-strong) 0 1px, transparent 1px 5px)"}
];

const THEMES = [
  {id:"light", label:"Rathmines light", group:"Light", bg:"#f5f7f9", surface:"#ffffff", ink:"#18252d", accent:"#087fad"},
  {id:"harbour", label:"Rathmines dark", group:"Dark", bg:"#10171d", surface:"#182229", ink:"#e8eff3", accent:"#58b9e0"}
];

const ADMIN_ICONS = {
  people:"M12 12.5a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2Z M5 20.2c.9-3.1 3.6-4.9 7-4.9s6.1 1.8 7 4.9",
  teams:"M9 12a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 12Z M16.5 12.5a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z M2.6 19.6c.8-2.8 3.2-4.4 6.4-4.4s5.6 1.6 6.4 4.4 M17 15.4c2.2.4 3.7 1.8 4.3 4.2",
  structure:"M4.5 20V6.4A1.4 1.4 0 0 1 5.9 5h6.2a1.4 1.4 0 0 1 1.4 1.4V20 M13.5 10.5h4.6A1.4 1.4 0 0 1 19.5 12v8 M3 20h18 M7.5 8.5h2.5 M7.5 12h2.5",
  shield:"M12 3.6 19.5 6v6.1c0 4-3.1 6.9-7.5 8.3-4.4-1.4-7.5-4.3-7.5-8.3V6L12 3.6Z M9.2 12.2l2 2 3.6-3.7",
  agent:"M2 12h4l2.5-6 3.5 12 3-8 2 2h5",
  flow:"M18.5 8.5A5 5 0 0 0 8.9 7.3 3.8 3.8 0 0 0 6 14.6 M8 17.5l3.2 3.2 M11.2 20.7l3.2-3.2 M11.2 20.7V9.6",
  plug:"M9 3.5v5 M15 3.5v5 M6.5 8.5h11v3a5.5 5.5 0 0 1-11 0v-3Z M12 17v3.5",
  modules:"M6.6 4.4h10.8a2.2 2.2 0 0 1 2.2 2.2v10.8a2.2 2.2 0 0 1-2.2 2.2H6.6a2.2 2.2 0 0 1-2.2-2.2V6.6a2.2 2.2 0 0 1 2.2-2.2Z M4.4 9.6h15.2 M9.6 19.6V9.6",
  health:"M3 12.5h3.4l2-5 3 10 2.2-5H21",
  lock:"M6.5 10.5h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5Z M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3",
  audit:"M8 3.5h8l3.5 3.5v13a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 6 3.5h2Z M9 12h6 M9 16h4",
  brand:"M12 3.5 14.6 9l6.4.6-4.8 4.2 1.4 6.2-5.6-3.3-5.6 3.3 1.4-6.2L3 9.6 9.4 9 12 3.5Z",
  bell:"M6 8.5a6 6 0 0 1 12 0c0 6.5 2.6 8.5 2.6 8.5H3.4S6 15 6 8.5Z M10.3 20.5a1.94 1.94 0 0 0 3.4 0",
  data:"M4.5 7.5c0-1.7 3.4-3 7.5-3s7.5 1.3 7.5 3-3.4 3-7.5 3-7.5-1.3-7.5-3Z M4.5 7.5v9c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-9 M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3"
};

const ADMIN_CARDS = [
  {id:"people", group:"ORGANISATION", title:"People & access", icon:"people", tint:"#6ad0f0",
   blurb:"Demo accounts for the office, the glaziers and the workshop. Nobody is invited or emailed.",
   tags:["8 people","3 teams","2 sites"],
   listLabel:"WHAT YOU CONTROL HERE", rows:[]},
  {id:"teams", group:"ORGANISATION", title:"Roles & permissions", icon:"shield", tint:"var(--accent)",
   blurb:"Who may approve, send and sign off.",
   tags:["4 roles","3 scopes"],
   heroLabel:"THE QUESTION THIS ANSWERS", heroAction:"Show me what someone can access",
   heroText:"Pick a person to see what their demo role lets them view, edit and approve.",
   listLabel:"WHO MAY DO WHAT",
   rows:[["Send a quotation","Office managers"],["Approve a dispatch plan","Office managers"],["Pass quality check","Workshop lead"],
     ["Submit measurements","Glaziers"],["See what each person can access",""]]},
  {id:"structure", group:"ORGANISATION", title:"Company structure", icon:"structure", tint:"#f0c04b",
   blurb:"Brands, sites and working hours.",
   tags:["3 brands","2 sites","EUR"],
   listLabel:"WHAT YOU CONTROL HERE",
   rows:[["Company details","Rathmines Glass"],["Brands",Object.values(BRANDS).map((b) => b.name).join(" · ")],
     ["Sites","Rathmines office and studio · Dublin 22 workshop"],["Working hours","08:30 to 17:30, Monday to Friday"],
     ["Default currency and timezone","EUR · Europe/Dublin"]]},

  {id:"agents", group:"CONTROL", title:"Agents & AI controls", icon:"agent", tint:"var(--accent)",
   blurb:"What agents may read, what they may draft, and where they stop.",
   tags:["5 agents and Helios"],
   heroLabel:"WHERE AGENTS STOP",
   heroText:"Agents read records and prepare drafts. Sending a message or dispatching a crew needs an office approval, and no agent can start a payment.",
   listLabel:"RULES IN THIS DEMO",
   rows:[["Customer messages","Drafted, then approved by the office"],["Emergency dispatch","Proposed, then approved by the office"],
     ["Quotations","Drafted from approved measurements"],["Payments","Recorded by a person only"]]},
  {id:"notif", group:"CONTROL", title:"Notifications", icon:"bell", tint:"#f0c04b",
   blurb:"What reaches you in Pulse. Email and text notifications are not connected in this demo.",
   tags:["In Pulse only"],
   listLabel:"WHAT YOU CONTROL HERE",
   rows:[["Default notification settings","inbox only"],["Escalation rules","after 1 hour unread"],["Quiet hours","18:00 to 08:00"],["Daily summary","07:00 daily"]]},

  {id:"integrations", group:"SYSTEMS", title:"Integrations", icon:"plug", tint:"#5fe0a8",
   blurb:"The tools Pulse would connect to, and what still has to be checked. Everything is simulated in this demo.",
   tags:["2 simulated","2 proposed"], listLabel:"CONNECTIONS", rows:[]},
  {id:"vat", group:"SYSTEMS", title:"VAT rate", icon:"flow", tint:"#6ad0f0",
   blurb:"The rate applied to new draft quotations. Check the correct rate for each service with your accountant.",
   tags:["Applies to new quotations"], listLabel:"RATE", rows:[]},
  {id:"modules", group:"SYSTEMS", title:"Modules", icon:"modules", tint:"var(--accent)",
   blurb:"The operational pages in this workspace.",
   tags:["9 operational pages"],
   listLabel:"IN THE SIDE RAIL",
   rows:[["Control Centre","Exceptions and stages"],["Customer Desk","Calls, emails and callbacks"],["Jobs","Every job and its history"],
     ["Scheduling","Shared diary and dispatch"],["Measurements","Capture and review"],["Quotes and payments","Drafts, deposits and balances"],
     ["Manufacturing","Dublin 22 work orders"],["Suppliers","Bought-in components"],["Performance","Turnaround and capacity"]]},

  {id:"audit", group:"GOVERNANCE", title:"Audit log", icon:"audit", tint:"#f0c04b",
   blurb:"The latest changes written to the demo records.",
   tags:["Held in this browser"],
   listLabel:"RECENT ACTIVITY",
   get rows(){ return db().activity.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10).map((a) => [a.text, a.actor + " · " + fmtWhen(a.at)]); }},
  {id:"datamgmt", group:"GOVERNANCE", title:"Demo data", icon:"data", tint:"#6ad0f0",
   blurb:"Records live in this browser only. There is no server copy and no backup.",
   get tags(){ const d = db(); return [plural(liveJobs(d).length, "live job"), plural(d.customers.length, "customer")]; },
   listLabel:"DEMO RECORDS", rows:[]},

  {id:"brand", group:"EXPERIENCE", title:"Branding", icon:"brand", tint:"var(--accent)",
   blurb:"The names customers see on quotations and drafts.",
   tags:["3 brands"],
   listLabel:"BRANDS",
   rows:Object.values(BRANDS).map((b) => [b.name, "On its own quotations and messages"])},
  {id:"appearance", group:"EXPERIENCE", title:"Appearance & themes", icon:"brand", tint:"#6ad0f0",
   blurb:"Pick a light or dark theme for how Pulse looks to you.",
   tags:["1 light","1 dark"],
   listLabel:"THEMES", rows:[]}
];

/* How each Settings row is changed, keyed by the row's label in ADMIN_CARDS.
   A list = pick one from a menu (include the row's current value). "text" = type it in.
   A row with no entry here is shown as a fact and can't be edited. */
const ADMIN_CHOICES = {
  "Company details": "text",
  "Working hours": "text",
  "Default currency and timezone": ["EUR · Europe/Dublin", "GBP · Europe/London"],
  "Default notification settings": ["inbox only", "urgent items only"],
  "Escalation rules": ["after 1 hour unread", "after 4 hours unread", "after 1 day unread", "never"],
  "Quiet hours": ["18:00 to 08:00", "19:00 to 07:00", "off"],
  "Daily summary": ["07:00 daily", "08:00 daily", "off"]
};

const ADMIN_GROUPS = [
  ["ORGANISATION", "repeat(3,1fr)"],
  ["CONTROL", "repeat(3,1fr)"],
  ["SYSTEMS", "repeat(3,1fr)"],
  ["GOVERNANCE", "repeat(3,1fr)"],
  ["EXPERIENCE", "repeat(3,1fr)"]
];

/* ---- sources the org chart and records name ---- */
const SRC_TINT = {Pulse:"var(--accent)", Xero:"#6ad0f0", Square:"#8fa6ff", Email:"#f07a9d", Phone:"#5fe0a8", Agent:"var(--accent)"};
const SRC_ABBR = {Pulse:"PL", Xero:"XR", Square:"SQ", Email:"EM", Phone:"PH", Agent:"AI"};


/* The side rail. Order is locked (PulseLogic puts it back): Home, Briefing, then the Dashboards
   group (Overview, one dashboard per ASPECT_DEFS area, then any added with Add dashboard), then
   the Workspace group (Agents, Approvals, Records, Work, Activity). Re-skin the labels, icons and
   the two group titles here. Records and Work nest their own tabs from REC_SECTIONS and WORK_SECTIONS. */
const NAV = [
  {label:"Home", icon:"helios", page:"Home"},
  {label:"Briefing", icon:"brief", page:"Brief"},
  {section:"Operations"},
  {label:"Overview", icon:"navDash", page:"Dashboard"},
  {section:"Workspace"},
  {label:"Agents", icon:"navAgents", page:"Agents"},
  {label:"Approvals", icon:"approvals", page:"Approvals"},
  {label:"Records", icon:"navRecords", page:"Records"},
  {label:"Work", icon:"navWork", page:"Work"},
  {label:"Activity", icon:"pulseLine", page:"Activity", live:true}
];

/* The signed-in owner: the rail card and the top bar read this. While they are
   Away, delegate takes their approvals. */
const OWNER = {name:"Ali", initials:"AL", role:"Office Manager", org:"Rathmines Glass", delegate:"Danielle"};

/* The top-bar island and its Today card.
   needs: what only the office can do, most important first. key = an ITEMS key.
   subject names the record in short. raised = minutes ago. stat is the one number that matters.
   act.run opens the record or runs the real store action; nothing is marked done by pressing it.
   live() says whether the need is still true in the records, so it leaves once the work is done.
   updates: for your information. They never badge the island.
   arrival: one live update the island shows once, delay seconds after the app opens.
   `by` on a need is the AGENT_DEFS id of the agent that raised it: its face shows on the item. */
const depositDue = () => db().invoices.find((i) => i.jobId === "RG-1044" && i.kind === "deposit");
const NOTIFY = {
  needs: [
    {key:"callback", by:"enquiry", subject:"RG-1058", title:"Orla Dempsey is waiting for a call", meta:"RG-1058, Slim Glaze Heritage. The callback was due Tuesday at 16:00.",
     tone:"warn", raised:1020, stat:{n:"2", u:"days late"},
     act:{label:"Open the job", run:() => openJob("RG-1058", "comms")},
     live:() => db().enquiries.some((e) => e.id === "E-306" && (e.status === "new" || e.status === "callback"))},
    {key:"quote", by:"quotation", subject:"RG-1042", title:"Cedar Lane Dental has no quotation yet", meta:"RG-1042 was measured on 7 November and they have emailed to ask.",
     tone:"warn", raised:65, stat:{n:"5", u:"days waiting"},
     act:{label:"Draft quotation", busy:"Pricing from the approved measurements", run:() => { if (actions.prepareQuote("RG-1042")) openJob("RG-1042", "money"); }},
     live:() => !quoteOf(db(), "RG-1042")},
    {key:"deposit", by:"comms", subject:"RG-1044", title:"O'Neill deposit is overdue", meta:"RG-1044, €2,010 requested on 2 November. A reminder is drafted and waiting for you.",
     tone:"warn", raised:120, stat:{n:"€2,010", u:"unpaid"},
     act:{label:"Review reminder", run:() => openJob("RG-1044", "comms")},
     live:() => depositDue()?.status === "requested"},
    {key:"supplier", by:"operations", subject:"RG-1048", title:"Oakfield pane has not arrived", meta:"SO-501 from the Specialist Toughening Partner was due yesterday.",
     tone:"warn", raised:955, stat:{n:"1", u:"day late"},
     act:{label:"Open supplier order", run:() => openJob("RG-1048", "make")},
     live:() => db().supplierOrders.some((s) => s.id === "SO-501" && s.status !== "received")}
  ],
  updates: [
    {id:"u-beacon", who:"Phil", person:"phil", text:"submitted measurements for the Beacon Court balustrade (RG-1061)", ago:1060,
     open:{page:"Dashboard", extra:{aspect:"measure"}}},
    {id:"u-corrigan", who:"Quotation Agent", text:"drafted the Corrigan quotation (RG-1054). It needs office approval.", ago:990,
     open:{page:"Dashboard", extra:{aspect:"quotes"}}},
    {id:"u-brief", who:"Operations Agent", text:"posted the morning briefing.", at:"07:00",
     open:{page:"Brief"}}
  ],
  arrival: {id:"u-mark", who:"Mark Doyle", person:"mark", text:"The RG-1043 kitchen unit is on the bench for quality check.",
    delay:40, open:{page:"Dashboard", extra:{aspect:"workshop"}}}
};

/* Top-bar presence: who is working today. who = a CAL_PEOPLE key (calendarData.js),
   seen = minutes since they were last active in Pulse, where = where they are today.
   Each person's next commitment comes from the calendar seed. */
const TEAM_TODAY = [
  {who:"ali", role:"Office manager", where:"Rathmines office", seen:1},
  {who:"danielle", role:"Office manager", where:"Rathmines office", seen:4},
  {who:"phil", role:"Lead glazier", where:"Rathgar", seen:22},
  {who:"sean", role:"Glazier", where:"Drimnagh", seen:37},
  {who:"aoife", role:"Glazier and surveyor", where:"Portobello", seen:48},
  {who:"niamh", role:"Stained-glass studio", where:"Rathmines studio", seen:75},
  {who:"mark", role:"Workshop lead", where:"Dublin 22 workshop", seen:9},
  {who:"liam", role:"Glass production", where:"Dublin 22 workshop", seen:31}
];

/* Real places for the maps, as [lat, lng].
   places: the two sites. sites: this week's visits per area, [name, lat, lng, moving]. */
const AREA_AT = {
  Rathgar:[53.3150,-6.2740], Terenure:[53.3098,-6.2850], Rathmines:[53.3225,-6.2654], Ranelagh:[53.3262,-6.2553],
  Tallaght:[53.2878,-6.3731], Blackrock:[53.3016,-6.1778], "Dublin 8":[53.3380,-6.2850], Portobello:[53.3300,-6.2650],
  Walkinstown:[53.3220,-6.3300], Sandymount:[53.3330,-6.2150], Drimnagh:[53.3300,-6.3180], Crumlin:[53.3210,-6.3120],
  Rathfarnham:[53.2980,-6.2840], "Harold's Cross":[53.3270,-6.2780], Kimmage:[53.3210,-6.2980], Sandyford:[53.2750,-6.2150],
  Templeogue:[53.2960,-6.3080], Firhouse:[53.2830,-6.3390], Inchicore:[53.3370,-6.3180]
};
const GEO = {
  places: {
    "Rathmines office and studio": [53.3217,-6.2657],
    "Dublin 22 workshop": [53.3256,-6.3977]
  },
  get sites(){
    const d = db();
    const rows = d.appointments.filter((a) => a.status !== "cancelled" && a.date >= "2026-11-09" && a.date <= "2026-11-15").map((a) => {
      const j = jobOf(d, a.jobId);
      const at = j && AREA_AT[propertyOf(d, j).area.split(",")[0]];
      return at ? [who(d, j) + ", " + propertyOf(d, j).area.split(",")[0], at[0], at[1], a.status === "onsite"] : null;
    }).filter(Boolean);
    return {"Rathmines office and studio": rows, "Dublin 22 workshop": []};
  }
};

/* Inbox items: what happened, why it matters, what I can do. */
const ITEMS = {
  callback:{kind:"Task", importance:"high", icon:ICONS.bell, age:"2d",
    title:"Orla Dempsey is waiting for a call (RG-1058)",
    why:"Callback due Tuesday 10 November at 16:00. She has rung again.",
    detail:"Front door fanlight at Harold's Cross. Photos are still missing and no studio date has been given.",
    actionLabel:"Open the job", secondaryLabel:"Later", group:"Work",
    fields:[{k:"Enquiry",v:"E-306"},{k:"Job",v:"RG-1058"},{k:"Owner",v:"Ali"}],
    history:[{when:"2 Nov 16:20",text:"Enquiry became RG-1058"},{when:"10 Nov 09:30",text:"Customer rang to chase a survey date"}]},
  quote:{kind:"Task", importance:"high", icon:ICONS.work, age:"5d",
    title:"Cedar Lane Dental quotation is overdue (RG-1042)",
    why:"Measurements are approved and the customer emailed this morning asking for the price.",
    detail:"Wall mirrors for three surgeries, estimate €3,180 including VAT. Drafting it does not send it.",
    actionLabel:"Draft quotation", secondaryLabel:"Later", group:"Work",
    fields:[{k:"Job",v:"RG-1042"},{k:"Estimate",v:"€3,180"},{k:"Owner",v:"Ali"}],
    history:[{when:"7 Nov 11:40",text:"Measurements submitted"},{when:"12 Nov 07:55",text:"Customer emailed for an update"}]},
  deposit:{kind:"Approval", importance:"normal", icon:ICONS.approvals, age:"3d",
    title:"O'Neill deposit overdue (RG-1044)",
    why:"€2,010 requested on 2 November is still unpaid. Production waits for it.",
    detail:"A reminder email is drafted. It is only marked sent when you approve it, and the send is simulated.",
    actionLabel:"Review reminder", secondaryLabel:"Later", group:"Approvals",
    fields:[{k:"Job",v:"RG-1044"},{k:"Invoice",v:"INV-1044D"},{k:"Draft",v:"MSG-3"}],
    history:[{when:"2 Nov 10:20",text:"Quotation accepted"},{when:"12 Nov 07:00",text:"Reminder drafted by the Customer Communications Agent"}]},
  supplier:{kind:"Alert", importance:"normal", icon:ICONS.health, age:"1d",
    title:"Oakfield toughened pane is late (SO-501)",
    why:"It was due on 11 November and RG-1048 is blocked until it arrives.",
    detail:"Ring the Specialist Toughening Partner, then record a new date or mark the pane received.",
    actionLabel:"Open supplier order", secondaryLabel:"Later", group:"Alerts",
    fields:[{k:"Job",v:"RG-1048"},{k:"Order",v:"SO-501"},{k:"Value",v:"€940"}],
    history:[{when:"2 Nov 09:00",text:"Pane ordered"},{when:"11 Nov 17:05",text:"Required-by date passed"}]}
};
const ORDER = ["callback","quote","deposit","supplier"];

/* ---- Helios answers, read from the records each time. An action is
   [label, primary, run?]; without run it asks the label as a question. ---- */
const openIt = (id, tab) => [`Open ${id}`, 0, () => openJob(id, tab)];
const page = (label, id, focus) => [label, 0, () => goModule(id, focus)];
const jobRows = (d, list) => list.slice(0, 5).map((j) => [j.id, who(d, j), STAGE_LABEL[j.stage], health(d, j).label]);
const JOB_COLS = ["Job", "Customer", "Stage", "Status"];
const read = (text, extra) => ({tool:"pulse_records", effect:"read", text, actions:[], ...extra});

function jobAnswer(d, j){
  const h = health(d, j), q = quoteOf(d, j.id), a = nextAppt(d, j.id);
  return read(`${j.id} is ${who(d, j)}, ${j.title.toLowerCase()}. It is at ${STAGE_LABEL[j.stage].toLowerCase()} and ${h.label.toLowerCase()}: ${h.reason}. Next: ${j.nextAction}. Owner ${personName(j.ownerId)}.`
    + (q ? ` Quotation ${q.xeroRef} is ${q.status}, ${money(quoteTotals(q).total)} including VAT.` : ` No quotation yet, estimate ${money(j.estimate)}.`)
    + (a ? ` Booked ${fmtDay(a.date)} ${a.start} with ${crewOf(a)}.` : ""),
    {actions:[[`Open ${j.id}`, 1, () => openJob(j.id)], page("Open Jobs", "jobs")]});
}
const ANSWERS = {
  today(d){
    const items = briefing(d);
    return read(items.length ? `${plural(items.length, "thing")} to deal with, most urgent first.` : "Nothing is waiting on the office.",
      {cols:["What", "Who"], rows:items.slice(0, 6).map((b) => [b.title, b.detail]), actions:[page("Open Control Centre", "control"), page("Open the diary", "schedule", {id:TODAY})]});
  },
  quotes(d){
    const waiting = forgottenQuotes(d), drafts = draftQuotes(d), list = waiting.concat(drafts);
    const first = waiting[0];
    return {tool:"pulse_quotations", effect: first ? "write" : "read",
      text: list.length ? `${plural(waiting.length, "measured job")} without a quotation and ${plural(drafts.length, "draft")} waiting for approval.` + (first ? ` Start with ${first.id}, ${who(d, first)}.` : "")
        : "No quotation is waiting to be prepared or approved.",
      cols:JOB_COLS, rows:jobRows(d, list),
      actions:(first ? [[`Draft ${first.id}`, 1, () => { if (actions.prepareQuote(first.id)) openJob(first.id, "money"); }]] : [])
        .concat(drafts[0] ? [openIt(drafts[0].id, "money")] : []).concat([page("Open Quotes and payments", "quotes")])};
  },
  money(d){
    const rows = outstandingRows(d), total = rows.reduce((t, r) => t + r.invoice.amount, 0);
    return read(rows.length ? `${money(total)} is requested and unpaid across ${plural(rows.length, "invoice")}.` : "No invoice is outstanding.",
      {cols:["Job", "Customer", "Kind", "Amount"], rows:rows.slice(0, 6).map((r) => [r.job.id, who(d, r.job), r.invoice.kind, money(r.invoice.amount)]),
       actions:(rows[0] ? [openIt(rows[0].job.id, "money")] : []).concat([page("Open Quotes and payments", "quotes")])});
  },
  calls(d){
    const list = unanswered(d), late = list.filter(lateCall);
    return read(list.length ? `${plural(list.length, "enquiry", "enquiries")} unanswered, ${late.length} past the callback time.` : "Every enquiry has been answered.",
      {cols:["Enquiry", "Who", "About", "Due"], rows:list.slice(0, 6).map((e) => [e.id, e.name, e.subject, e.callbackDue ? fmtWhen(e.callbackDue) : "Not set"]),
       actions:(list[0] ? [[`Open ${list[0].id}`, 1, () => goModule("desk", {id:list[0].id})]] : []).concat([["Record an enquiry", 0, () => setUi({enquiryForm:true})]])});
  },
  diary(d){
    const list = dayAppts(d, TODAY), loose = unscheduled(d);
    return read(`${plural(list.length, "visit")} today and ${plural(loose.length, "job")} waiting for a slot.`,
      {cols:["Time", "Job", "Visit", "Crew"], rows:list.map((a) => [a.start, a.jobId + " " + who(d, jobOf(d, a.jobId)), VISIT_LABEL[a.type], crewOf(a)]),
       actions:[page("Open the diary", "schedule", {id:TODAY})].concat(loose[0] ? [openIt(loose[0].id, "visits")] : [])});
  },
  workshop(d){
    const late = lateSupplier(d), blocked = liveJobs(d).filter((j) => j.blocked);
    return read(`${plural(openSupplier(d).length, "supplier order")} open, ${late.length} past the expected date. ${plural(blocked.length, "job")} blocked.`
      + (late[0] ? ` ${late[0].id} for ${late[0].jobId} was expected ${dayInText(late[0].expected)}.` : ""),
      {cols:["Order", "Job", "Item", "Expected"], rows:openSupplier(d).slice(0, 6).map((s) => [s.id, s.jobId, s.item, fmtDay(s.expected)]),
       actions:(late[0] ? [openIt(late[0].jobId, "make")] : []).concat([page("Open Manufacturing", "workshop"), page("Open Suppliers", "supply")])});
  },
  urgent(d){
    const x = exceptions(d);
    return read(x.length ? `${plural(x.length, "exception")}: overdue, blocked or urgent.` : "Nothing is overdue or blocked.",
      {cols:["Record", "What", "Why"], rows:x.slice(0, 7).map((e) => [e.jobId || e.enquiryId, e.title, e.detail]),
       actions:(x[0]?.jobId ? [openIt(x[0].jobId)] : []).concat([page("Review urgent jobs", "control", {ids:x.map((e) => e.jobId).filter(Boolean), label:"Urgent and blocked jobs"})])});
  },
  approvals(d){
    const list = approvals(d);
    return read(list.length ? `${plural(list.length, "decision")} waiting on the office. Nothing goes out until you approve it.` : "No approvals are waiting.",
      {cols:["Job", "Decision"], rows:list.slice(0, 6).map((a) => [a.jobId || "", a.title]),
       actions:list[0]?.jobId ? [openIt(list[0].jobId)] : []});
  },
  turnaround(d){
    return read("Average days between stages for recent jobs, against target.",
      {cols:["Stage", "Days", "Target"], rows:turnaround(d).map((t) => [t.label, String(t.days), String(t.target)]), actions:[page("Open Performance", "performance")]});
  },
  fallback(){
    return read("I can answer from the records in this demo: today's briefing, quotations, deposits, enquiries, the diary, suppliers, exceptions and approvals. Name a job number or a customer and I will pull it up.",
      {actions:[["What needs me today?", 0], ["Which quotations are waiting?", 0], ["What is on the diary?", 0]]});
  }
};

/* A new dashboard from a plain name: it gathers the live jobs whose records match
   the words. No invented figures; if nothing matches it shows every live job and says so. */
const SKIP = ["the","and","for","work","jobs","job","with","all","our","outstanding"];
function synthesizeCustomArea(name){
  const label = (name || "").trim();
  if (!label) return null;
  const d = db(), low = label.toLowerCase();
  const words = low.split(/[^a-z0-9']+/).filter((w) => w.length > 2 && !SKIP.includes(w)).map((w) => w.replace(/s$/, ""));
  let list;
  if (/deposit/.test(low)) list = owedDeposits(d);
  else if (/balance/.test(low)) list = liveJobs(d).filter((j) => j.stage === "balance");
  else if (/emergenc|urgent/.test(low)) list = liveJobs(d).filter((j) => j.urgency !== "standard");
  else if (/overdue|late|blocked/.test(low)) list = liveJobs(d).filter((j) => health(d, j).light === "red");
  else list = words.length ? liveJobs(d).filter((j) => {
    const p = propertyOf(d, j);
    const hay = [j.title, j.service, j.description, BRANDS[j.brand].name, who(d, j), p.address, p.area].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  }) : [];
  const matched = list.length > 0 || /deposit|balance|emergenc|urgent|overdue|late|blocked/.test(low);
  const jobs = (matched ? list : liveJobs(d)).slice().sort(byUrgency(d));
  return {id:label, label, color:"var(--accent)", owner:"Ali", matched, jobIds:jobs.map((j) => j.id),
    value:jobs.reduce((t, j) => t + jobValue(d, j), 0),
    description: matched ? `Live jobs matching "${label}".` : `No record matches "${label}" yet, so every live job is shown.`};
}

function pickAnswer(q){
  const d = db(), s = String(q || "").toLowerCase();
  const id = /rg[- ]?(\d{3,4})/.exec(s);
  const byId = id && jobOf(d, "RG-" + id[1]);
  if (byId) return jobAnswer(d, byId);
  const named = d.jobs.filter(isLive).find((j) => {
    const n = who(d, j).toLowerCase(), last = n.split(" ").pop();
    return s.includes(n) || (last.length > 4 && !/dental|clinic|interiors|pharmacy|studio|yoga|developments|café/.test(last) && s.includes(last)) || (n.split(" ").length > 2 && s.includes(n.split(" ").slice(0, 2).join(" ")));
  });
  if (named) return jobAnswer(d, named);
  const is = (re) => re.test(s);
  if (is(/approv|waiting on me|sign.?off/)) return ANSWERS.approvals(d);
  if (is(/quot|price|forgot/)) return ANSWERS.quotes(d);
  if (is(/deposit|balance|owe|unpaid|money|invoice|cash/)) return ANSWERS.money(d);
  if (is(/call|enquir|missed|ring|email/)) return ANSWERS.calls(d);
  if (is(/diary|schedul|visit|measure|glazier|today's jobs|fitting|install/)) return ANSWERS.diary(d);
  if (is(/supplier|workshop|manufactur|production|deliver/)) return ANSWERS.workshop(d);
  if (is(/urgent|overdue|late|blocked|emergenc|risk/)) return ANSWERS.urgent(d);
  if (is(/turnaround|how long|performance/)) return ANSWERS.turnaround(d);
  if (is(/today|brief|morning|changed|need|attention|know/)) return ANSWERS.today(d);
  return ANSWERS.fallback();
}


/* [name, type, requested and unpaid, oldest, status] for customers with money owing. */
const ORGS = outstandingRows(db()).map((r) => [who(db(), r.job), customerOf(db(), r.job).type, money(r.invoice.amount),
  plural(Math.max(0, daysBetween(r.invoice.issuedAt)), "day"), "requested"])
  .concat(SUPPLIERS.map((s) => [s, "Supplier", money(0), "None", "active"]));

/* ---- the five agents. Helios, the orchestrator, is ORCH in orgData.js.
   preview and thread are read from the records each time. Agents only propose. ---- */
const line = (k, v) => ({k, v});
const said = (text, lines) => (lines && lines.length ? {kind:"agent", text, lines} : {kind:"agent", text});
const ran = (time, routine) => [{kind:"stamp", text:"Today " + time}, {kind:"routine", text:"Ran routine", routine}];
const waits = (agent) => (approvals(db()).some((a) => a.agent === agent) ? "waiting" : "complete");

const AGENT_DEFS = [
  {id:"enquiry", name:"Enquiry Agent", shape:"crown-pebble", tint:"#1b2430", state:"working", when:"09:00",
   role:"Sorts calls, emails and missed calls, flags emergencies and lines up callbacks",
   get preview(){ const l = unanswered(db()); return l.length ? `${plural(l.length, "enquiry", "enquiries")} unanswered, ${l.filter(lateCall).length} past the callback time.` : "Every enquiry has been answered."; },
   get thread(){ const l = unanswered(db()); return [...ran("07:45", "Enquiry sweep"),
     said(l.length ? "These still need a person." : "Nothing is waiting for a reply.", l.slice(0, 6).map((e) => line(e.id, `${e.name}: ${e.subject}${lateCall(e) ? " (callback overdue)" : ""}`))),
     said("I classify and assign. I do not ring or reply to anyone; the office does that.")]; }},
  {id:"operations", name:"Operations Agent", shape:"shield", tint:"#241b2e", state:"thinking", when:"07:00",
   role:"Watches deadlines, blockers and the workshop, and writes the morning briefing",
   get preview(){ const b = briefing(db()); return b.length ? b[0].title + (b[1] ? " and " + b[1].title.toLowerCase() : "") + "." : "Nothing is waiting on the office."; },
   get thread(){ const d = db(); const x = exceptions(d); return [...ran("07:00", "Morning briefing"),
     said("This morning, most urgent first.", briefing(d).slice(0, 6).map((b) => line(b.title, [b.jobIds.concat(b.enquiryIds).slice(0, 3).join(", "), b.detail].filter(Boolean).join(": ")))),
     said(x.length ? `${plural(x.length, "exception")} open. ${x[0].jobId || x[0].enquiryId}: ${x[0].detail}.` : "No exceptions open.")]; }},
  {id:"dispatch", name:"Dispatch Agent", shape:"low-dome", tint:"#2b1b1e", when:"Yesterday",
   get state(){ return waits("dispatch"); },
   role:"Checks the diary, finds free crews and proposes emergency dispatch plans",
   get preview(){ const d = db(); const p = d.plans.filter((x) => x.status === "proposed"); return p.length ? `${plural(p.length, "dispatch plan")} waiting for approval.` : `${plural(dayAppts(d, TODAY).length, "visit")} today, ${unscheduled(d).length} jobs waiting for a slot.`; },
   get thread(){ const d = db(); const loose = unscheduled(d); return [...ran("09:00", "Tomorrow's dispatch check"),
     said("Today in the diary.", dayAppts(d, TODAY).map((a) => line(a.start, `${a.jobId} ${who(d, jobOf(d, a.jobId))}, ${VISIT_LABEL[a.type].toLowerCase()}, ${crewOf(a)}`))),
     said(loose.length ? `${plural(loose.length, "job")} still need a slot.` : "Every job that needs a slot has one.", loose.slice(0, 4).map((j) => line(j.id, `${who(d, j)}: ${j.nextAction}`))),
     said("I propose. Nothing moves and nobody is dispatched until the office approves.")]; }},
  {id:"quotation", name:"Quotation Agent", shape:"executive-capsule", tint:"#2a2118", when:"Yesterday",
   get state(){ return waits("quotation"); },
   role:"Drafts quotations from approved measurements and tracks answers and deposits",
   get preview(){ const d = db(); return `${plural(forgottenQuotes(d).length, "quotation")} to prepare, ${draftQuotes(d).length} to approve.`; },
   get thread(){ const d = db(); const w = forgottenQuotes(d), q = draftQuotes(d); return [...ran("16:30", "Quotation drafts"),
     said(w.length ? "Measured and approved, still without a quotation." : "No measured job is missing a quotation.", w.map((j) => line(j.id, `${who(d, j)}, estimate ${money(j.estimate)}, measured ${plural(daysBetween(j.at.measured), "day")} ago`))),
     said(q.length ? "Drafts waiting for your approval." : "No drafts waiting.", q.map((j) => line(j.id, `${who(d, j)}, ${money(quoteTotals(quoteOf(d, j.id)).total)} including VAT`))),
     said("A draft is never sent by me.")]; }},
  {id:"comms", name:"Customer Communications Agent", shape:"offset-pebble", tint:"#10282a", when:"07:00",
   get state(){ return waits("comms"); },
   role:"Writes reminders, updates and delay notices for the office to approve",
   get preview(){ const n = draftMessages(db()).length; return n ? `${plural(n, "draft")} waiting. Nothing sent.` : "No drafts waiting."; },
   get thread(){ const d = db(); const m = draftMessages(d), late = lateSupplier(d)[0]; return [...ran("07:00", "Customer update drafts"),
     said(m.length ? "Drafted and parked for you." : "No drafts waiting.", m.slice(0, 6).map((x) => line(x.jobId || x.id, x.subject))),
     said(late ? `${late.jobId} is waiting on a late supplier. I can draft a delay notice from the job.` : "No supplier delay needs a notice."),
     said("Sending is simulated, and only after you approve it.")]; }}
];

/* Add dashboard: one-tap ideas, named the way the office talks. Each is built by synthesizeCustomArea. */
const DASHBOARD_IDEAS = ["Slim Glaze Heritage", "Mirrors Dublin", "Shopfront", "Emergency glazing", "Deposits outstanding"];
/* The template's area dashboards are replaced by the nine operational pages (src/ops/modules.js). */
const ASPECT_DEFS = [];

/* ---- routines the agents run, and where each one must stop ---- */
const OPS_DEFS = [
  {id:"o1", name:"Morning briefing", owner:"Operations Agent", runs:[["Today 07:00","simulated","ok","Briefing prepared"]],
   steps:[["Trigger","Weekdays at 07:00"],["Find","Overdue, blocked and unanswered records"],["Draft","Write the briefing"]]},
  {id:"o2", name:"Enquiry sweep", owner:"Enquiry Agent", runs:[["Today 07:45","simulated","ok","Callbacks assigned"]],
   steps:[["Trigger","Weekdays at 07:45"],["Find","New, missed and overflow enquiries"],["Check","Match existing customers"],["Approval","Office rings or replies","gate"]]},
  {id:"o3", name:"Tomorrow's dispatch check", owner:"Dispatch Agent", runs:[["Yesterday 15:00","simulated","ok","Diary checked"]],
   steps:[["Trigger","Weekdays at 15:00"],["Check","Clashes, skills and absences"],["Approval","Office approves any move","gate"]]},
  {id:"o4", name:"Customer update drafts", owner:"Customer Communications Agent", runs:[["Today 07:00","simulated","ok","Drafts parked"]],
   steps:[["Trigger","Weekdays at 15:30"],["Draft","Reminders, updates and delay notices"],["Approval","Office approves each one","gate"],["Send","Simulated send","external"]]},
  {id:"o5", name:"Quotation drafts", owner:"Quotation Agent", runs:[["Yesterday 16:30","simulated","ok","Draft prepared for RG-1054"]],
   steps:[["Trigger","Weekdays at 16:30"],["Find","Approved measurements without a quotation"],["Draft","Price from the price book"],["Approval","Office reviews and sends","gate"]]}
];

const WORK_SECTIONS = [
  {id:"tasks", label:"Tasks", blurb:"Callbacks, reviews and follow-ups across the office.",
   views:["All tasks","Due tasks","Review","Done"], filters:["Due date","Any status","Anyone","Any due date"]},
  {id:"canvas", label:"Canvas", blurb:"Pages, sheets, trackers and files in one place, filed by client and team.",
   views:[], filters:[]},
  {id:"signatures", label:"Signatures", blurb:"Prepare a PDF, place the fields and follow it through. Sending is simulated.",
   views:[], filters:[]},
  {id:"schedules", label:"Calendar", blurb:"Visits, agent routines and time blocked for tasks, beside the list of what is next.",
   views:[], filters:[]}
];

const WORKFLOWS = OPS_DEFS.map((o) => ({name:o.name, state:"live", trigger:o.steps[0][1],
  actions: o.steps.some((s) => s[2] === "external") ? [["message.draft","write"],["message.send (simulated)","external"]] : [["records.read","read"],["tasks.create","write"]],
  lastRun:o.runs[0][0], result:"ok", resultKind:"ok", runSummary:"all ok (simulated)",
  runs:["ok","ok","ok","ok","ok","ok","ok","ok","ok","ok","ok","ok","ok","ok"]}));

const SCHEDULES = [
  {id:"s1", name:"Morning briefing", cadence:"Weekdays · 07:00", next:"Tomorrow 07:00", owner:"Operations Agent", on:true, day:1},
  {id:"s2", name:"Enquiry sweep", cadence:"Weekdays · 07:45", next:"Tomorrow 07:45", owner:"Enquiry Agent", on:true, day:1},
  {id:"s3", name:"Tomorrow's dispatch check", cadence:"Weekdays · 15:00", next:"Today 15:00", owner:"Dispatch Agent", on:true, day:3},
  {id:"s4", name:"Customer update drafts", cadence:"Weekdays · 15:30", next:"Today 15:30", owner:"Customer Communications Agent", on:true, day:3},
  {id:"s5", name:"Quotation drafts", cadence:"Weekdays · 16:30", next:"Today 16:30", owner:"Quotation Agent", on:true, day:3}
];

const WIDGET_DEFS = [["brief","Morning brief"],["inbox","Agents"],["work","My work"],["activity","Activity"],["kpi","Today's numbers"],["visits","Today's visits"]];
const PERSONALITIES = ["Straight-talking","Warm","Formal","Dry"];
const ANSWER_STYLES = ["Short answers","Show the working","Ask before acting"];
const SKILL_DEFS = [
  ["Search records","read"],["Summarise activity","read"],["Read invoices","read"],
  ["Read the diary","read"],["Check permissions","read"],
  ["Draft email","write"],["Create task","write"],["Propose a booking","write"],
  ["Draft quotation","write"],["Raise approval","write"],
  ["Send email (simulated)","external"],["Send text (simulated)","external"],["Post to Xero (simulated)","external"]
];
/* The two questions the agent asks back once it knows the job. */
const TRAIN_PHASES = [
  ["Reading the ontology", "demo records"],
  ["Learning how this business words things", "job, measure-up, fitting"],
  ["Reading the glazing price book", "illustrative prices"],
  ["Writing its own instructions", "preview only"]
];
const BRIEF_QUESTIONS = [
  {title:"What should it cover?", sub:"Pick as many as you like. You can refine later.",
   options:[["Diary","Visits and what is coming up"],["Enquiries","Calls and emails waiting for a reply"],
            ["Jobs","What moved or stalled since yesterday"],["Money","Deposits, balances and anything overdue"],
            ["Something else","Tell me in the next message"]]},
  {title:"When should it land?", sub:"One is enough to start.",
   options:[["Every morning 07:30","Before the crews leave"],["Weekdays 08:00","Monday to Friday only"],
            ["Only when something changes","Event-driven, no noise"],["On demand","When you ask for it"]]}
];

/* The words under a name, keyed to the same state the face lights with. */
const STATE_LABELS = {working:"working", thinking:"thinking", waiting:"waiting on you",
  complete:"up to date", attention:"needs you", idle:"idle"};

/* Every agent is a ball with two eyes (components/AgentFace.tsx); this picks its eyes.
   The ids are the ones agents already store, from when they named an outline. */
const FACE_SHAPES = [
  ["crown-pebble","Steady eyes"],["executive-capsule","Round eyes"],["shield","Keen eyes"],
  ["glass-visor","Visor"],["control-cube","Square eyes"],["low-dome","Smiling eyes"],
  ["offset-pebble","Soft eyes"],["rim-capsule","Narrow eyes"],["wide-eyed","Wide eyes"],
  ["precision-brow","Lidded eyes"],["tall-unit","Small eyes"],["soft-asymmetric","One eye"]
];
/* Agent colours. Each pair is [deep, name, shell]: the shell is the bright body
   every theme shows, the deep tone draws the eyes. The first value is the id an
   agent stores. The badge on the shoulder keeps the state, cut out from the body. */
const FACE_TINTS = [
  ["#191c1f","Lemon","#ffd35c"],["#1b2430","Sky","#5eaefc"],["#241b2e","Violet","#a98bff"],
  ["#2a2118","Tangerine","#ff9f5a"],["#16241f","Mint","#4fdaa0"],["#2b1b1e","Coral","#ff7b8f"],
  ["#10282a","Teal","#38cfd0"],["#1f2a10","Lime","#b5e655"]
];

/* ---- ontology graph: generation, Dijkstra traversal, canvas render ---- */
const CLUSTERS = [
  ["Customers",     "#c8f04b", 0.00, 0.62, 46],
  ["People",        "#6ad0f0", 0.90, 0.70, 52],
  ["Documents",     "#b06cf0", 1.75, 0.66, 58],
  ["Jobs",          "#f0c04b", 2.55, 0.72, 44],
  ["Payments",      "#f0567f", 3.35, 0.60, 38],
  ["Appointments",  "#5fe0a8", 4.15, 0.70, 40],
  ["Properties",    "#f0803a", 4.95, 0.64, 30],
  ["Approvals",     "#5f7cf0", 5.65, 0.72, 34]
];


function mulberry(seed){
  return function(){
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* Hub-and-spoke clusters around a dense phyllotaxis core, in unit space
   (-1..1 on both axes) so the layout is resolution independent. */
const _hexCache = {};
function hexRGB(hex){
  if (_hexCache[hex]) return _hexCache[hex];
  const h = hex.replace("#", "");
  const v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  _hexCache[hex] = v;
  return v;
}


function buildGraph(){
  const rnd = mulberry(20260902);
  const nodes = [], edges = [], adj = [];
  const add = (x, y, z, r, cluster, kind) => {
    nodes.push({x, y, z, r, cluster, kind}); adj.push([]); return nodes.length - 1;
  };
  const link = (a, b) => {
    const dx = nodes[a].x - nodes[b].x, dy = nodes[a].y - nodes[b].y, dz = nodes[a].z - nodes[b].z;
    const w = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.004;
    const id = edges.length;
    edges.push({a, b, w});
    adj[a].push([b, w, id]); adj[b].push([a, w, id]);
  };

  // the core is a filled sphere on a Fibonacci lattice, not a disc
  const CORE = 880, coreIds = [];
  for (let i = 0; i < CORE; i++){
    const t = (i + 0.5) / CORE;
    const phi = Math.acos(1 - 2 * t);
    const theta = i * 2.39996;
    const shell = 0.16 + 0.28 * Math.pow(rnd(), 0.5);
    const grade = rnd();
    coreIds.push(add(
      Math.sin(phi) * Math.cos(theta) * shell * 1.04,
      Math.cos(phi) * shell * 0.96,
      Math.sin(phi) * Math.sin(theta) * shell,
      grade < 0.06 ? 3.4 + rnd() * 1.4 : grade < 0.3 ? 2.1 + rnd() * 0.7 : 1.0 + rnd() * 0.8, 0, "core"));
  }
  // lattice neighbours plus a mesh of chords, so the sphere reads as a volume
  for (let i = 1; i < coreIds.length; i++){
    link(coreIds[i], coreIds[i - 1]);
    if (i >= 13) link(coreIds[i], coreIds[i - 13]);
    if (i >= 21 && i % 2 === 0) link(coreIds[i], coreIds[i - 21]);
    if (i >= 34 && i % 3 === 0) link(coreIds[i], coreIds[i - 34]);
    if (i >= 55 && i % 4 === 0) link(coreIds[i], coreIds[i - 55]);
    if (i >= 89 && i % 5 === 0) link(coreIds[i], coreIds[i - 89]);
    if (i % 6 === 0) link(coreIds[i], coreIds[Math.floor(rnd() * coreIds.length)]);
  }

  // a mid shell between the nucleus and the lobes: the layer that makes it
  // read as a network rather than a ball with satellites
  const MID = 560, midIds = [];
  for (let i = 0; i < MID; i++){
    const t = (i + 0.5) / MID;
    const phi = Math.acos(1 - 2 * t), theta = i * 2.39996 + 0.7;
    const d = 0.52 + 0.16 * Math.pow(rnd(), 0.6);
    const g2 = rnd();
    midIds.push(add(
      Math.sin(phi) * Math.cos(theta) * d * 1.02,
      Math.cos(phi) * d * 0.96,
      Math.sin(phi) * Math.sin(theta) * d,
      g2 < 0.05 ? 2.6 + rnd() * 1.0 : g2 < 0.3 ? 1.6 + rnd() * 0.6 : 0.8 + rnd() * 0.7, 0, "core"));
  }
  for (let i = 0; i < midIds.length; i++){
    if (i >= 1) link(midIds[i], midIds[i - 1]);
    if (i >= 17) link(midIds[i], midIds[i - 17]);
    if (i >= 29 && i % 2 === 0) link(midIds[i], midIds[i - 29]);
    // radial spokes tying the shell to the nucleus
    if (i % 2 === 0) link(midIds[i], coreIds[Math.floor(rnd() * coreIds.length)]);
    if (i % 9 === 0) link(midIds[i], coreIds[Math.floor(rnd() * coreIds.length)]);
  }

  // clusters ride a sphere: each hub gets its own latitude as well as longitude
  const hubs = [], clusterLeaves = [];
  const onSphere = (lon, lat, d0) => { const d = d0 * 1.22;
    return [Math.cos(lat) * Math.cos(lon) * d * 1.02, Math.sin(lat) * d * 0.96, Math.cos(lat) * Math.sin(lon) * d]; };
  CLUSTERS.forEach((c, ci) => {
    const [, , ang, dist, leaves] = c;
    const lat = (ci % 2 ? 1 : -1) * (0.26 + rnd() * 0.5);
    const wob = 1.06 + rnd() * 0.16;
    const hp = onSphere(ang, lat, dist * wob);
    const hub = add(hp[0], hp[1], hp[2], 5.4, ci, "hub");
    hubs.push(hub);
    const mine = [];
    clusterLeaves.push(mine);
    for (let k = 0; k < 3; k++) link(hub, coreIds[Math.floor(rnd() * coreIds.length)]);
    for (let k = 0; k < 5; k++) link(hub, midIds[Math.floor(rnd() * midIds.length)]);

    const subs = 5 + Math.floor(rnd() * 4);
    const subIds = [];
    for (let s = 0; s < subs; s++){
      const sa = ang + (rnd() - 0.5) * 0.52, sl = lat + (rnd() - 0.5) * 0.3;
      const sd = dist + 0.08 + rnd() * 0.18;
      const sp = onSphere(sa, sl, sd);
      const sub = add(sp[0], sp[1], sp[2], 3.2, ci, "sub");
      subIds.push(sub);
      link(sub, hub);
      if (s > 0 && rnd() < 0.7) link(sub, subIds[s - 1]);
      const fan = Math.floor((leaves * 7.4) / subs);
      const spread = 0.17 + rnd() * 0.2;
      let prev = -1;
      for (let l = 0; l < fan; l++){
        const la = sa + (rnd() - 0.5) * spread * 2 + (rnd() - 0.5) * 0.06;
        const ll = sl + (rnd() - 0.5) * spread * 1.1;
        const ld = sd + 0.03 + Math.pow(rnd(), 0.8) * 0.17;
        const lp = onSphere(la, ll, ld);
        const lg = rnd();
        const leaf = add(lp[0], lp[1], lp[2],
          lg < 0.08 ? 2.8 + rnd() * 1.2 : lg < 0.34 ? 1.8 + rnd() * 0.6 : 1.0 + rnd() * 0.7, ci, "leaf");
        link(leaf, sub);
        mine.push(leaf);
        if (rnd() < 0.14) link(leaf, hub);
        if (prev >= 0 && rnd() < 0.34) link(leaf, prev);
        if (rnd() < 0.16) link(leaf, midIds[Math.floor(rnd() * midIds.length)]);
        prev = leaf;
      }
    }
  });
  // far satellites hanging off the outer leaves
  CLUSTERS.forEach((c, ci) => {
    const [, , ang, dist] = c;
    for (let s = 0; s < 7; s++){
      const sa = ang + (rnd() - 0.5) * 1.5, sl = (rnd() - 0.5) * 1.3;
      const sd = dist + 0.42 + rnd() * 0.22;
      const ap = onSphere(sa, sl, sd);
      const anchor = add(ap[0], ap[1], ap[2], 2.4, ci, "sub");
      link(anchor, hubs[ci]);
      const n = 14 + Math.floor(rnd() * 18);
      for (let l = 0; l < n; l++){
        const la = sa + (rnd() - 0.5) * 0.9, ll = sl + (rnd() - 0.5) * 0.7;
        const ld = sd + 0.02 + Math.pow(rnd(), 0.8) * 0.18;
        const p = onSphere(la, ll, ld);
        const leaf = add(p[0], p[1], p[2], 0.8 + rnd() * 0.9, ci, "leaf");
        link(leaf, anchor);
        clusterLeaves[ci].push(leaf);
      }
    }
  });

  // two hub rings and long chords across the sphere
  hubs.forEach((h, i) => {
    link(h, hubs[(i + 1) % hubs.length]);
    link(h, hubs[(i + 2) % hubs.length]);
    if (i % 3 === 0) link(h, hubs[(i + 4) % hubs.length]);
  });
  // neighbouring clusters share records, so their leaves cross-link
  for (let ci = 0; ci < clusterLeaves.length; ci++){
    const a = clusterLeaves[ci], b = clusterLeaves[(ci + 1) % clusterLeaves.length];
    const n = 26 + Math.floor(rnd() * 16);
    for (let k = 0; k < n; k++){
      link(a[Math.floor(rnd() * a.length)], b[Math.floor(rnd() * b.length)]);
    }
    // and a good number reach right across to the far side
    for (let k = 0; k < 12; k++){
      const far = clusterLeaves[(ci + 3) % clusterLeaves.length];
      link(a[Math.floor(rnd() * a.length)], far[Math.floor(rnd() * far.length)]);
    }
    for (let k = 0; k < 8; k++){
      const far = clusterLeaves[(ci + 4) % clusterLeaves.length];
      link(a[Math.floor(rnd() * a.length)], far[Math.floor(rnd() * far.length)]);
    }
  }

  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const n of nodes){
    if (n.x < minX) minX = n.x; if (n.x > maxX) maxX = n.x;
    if (n.y < minY) minY = n.y; if (n.y > maxY) maxY = n.y;
    if (n.z < minZ) minZ = n.z; if (n.z > maxZ) maxZ = n.z;
  }
  const bounds = {minX, maxX, minY, maxY, cx:(minX + maxX) / 2, cy:(minY + maxY) / 2,
    cz:(minZ + maxZ) / 2, w:maxX - minX, h:maxY - minY, d:maxZ - minZ,
    radius: Math.max(maxX - minX, maxY - minY, maxZ - minZ) / 2,
    reach: nodes.reduce((m, n) => Math.max(m, Math.sqrt(n.x * n.x + n.y * n.y + n.z * n.z)), 0)};
  return {nodes, edges, adj, hubs, coreIds, bounds};
}


export {
  INK,
  BODY,
  DIM,
  FAINT,
  LIME,
  GREEN,
  AMBER,
  RED,
  NEUTRAL,
  MONO,
  ICONS,
  REC_SECTIONS,
  CONTACTS,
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
  INTEGRATIONS,
  BG_DEFS,
  THEMES,
  ADMIN_ICONS,
  ADMIN_CARDS,
  ADMIN_GROUPS,
  ADMIN_CHOICES,
  SRC_TINT,
  SRC_ABBR,
  NAV,
  OWNER,
  NOTIFY,
  TEAM_TODAY,
  GEO,
  ITEMS,
  ORDER,
  synthesizeCustomArea,
  pickAnswer,
  ORGS,
  AGENT_DEFS,
  ASPECT_DEFS,
  DASHBOARD_IDEAS,
  OPS_DEFS,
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
  _hexCache,
  hexRGB,
  buildGraph
};
