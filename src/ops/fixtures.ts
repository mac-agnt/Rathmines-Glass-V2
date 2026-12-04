/* Rathmines Glass demonstration records. Every customer, property, job, amount
   and event here is fictional and illustrative. Company, brand and location facts
   come from the public websites and the 11 November discovery call. */
import { addDays, addWorkdays, fromMs, isWorkday, ms, TODAY, type Iso } from "./clock";
import type {
  Appointment, ArtKind, BrandId, Customer, Enquiry, GlassUnit, Job, Measurement, Message, OpsData, Person,
  PersonId, ProductionOrder, Property, Quote, QuoteLine, Skill, Stage, SupplierOrder, Task, Urgency, Invoice,
  Payment, Activity,
} from "./types";

export const DATA_VERSION = 1;
export const VAT = 0.135;

export const BRANDS: Record<BrandId, { name: string; short: string; colour: string }> = {
  RG: { name: "Rathmines Glass", short: "Rathmines Glass", colour: "#087fad" },
  MD: { name: "Mirrors Dublin", short: "Mirrors Dublin", colour: "#7a6fc4" },
  SG: { name: "Slim Glaze Heritage", short: "Slim Glaze", colour: "#2f8f7a" },
};

export const PEOPLE: Person[] = [
  { id: "ali", name: "Ali", role: "Office manager", kind: "office", initials: "AL", tint: "#087fad", skills: [] },
  { id: "danielle", name: "Danielle", role: "Office manager", kind: "office", initials: "DA", tint: "#8b6fc0", skills: [] },
  { id: "phil", name: "Phil", role: "Lead glazier", kind: "glazier", initials: "PH", tint: "#c07a2c", skills: ["survey", "glazing", "shopfront", "mirror"] },
  { id: "sean", name: "Sean Byrne", role: "Glazier", kind: "glazier", initials: "SB", tint: "#2f8f7a", skills: ["survey", "glazing", "shopfront", "mirror"] },
  { id: "aoife", name: "Aoife Kelly", role: "Glazier and surveyor", kind: "glazier", initials: "AK", tint: "#b4546a", skills: ["survey", "glazing", "heritage", "mirror"] },
  { id: "niamh", name: "Niamh Ryan", role: "Stained-glass studio", kind: "glazier", initials: "NR", tint: "#6a7f2c", skills: ["survey", "stained", "heritage"] },
  { id: "mark", name: "Mark Doyle", role: "Workshop lead", kind: "workshop", initials: "MD", tint: "#4a6fa5", skills: ["workshop"] },
  { id: "liam", name: "Liam Walsh", role: "Glass production", kind: "workshop", initials: "LW", tint: "#7d7468", skills: ["workshop"] },
];
export const PERSON = Object.fromEntries(PEOPLE.map((p) => [p.id, p])) as Record<PersonId, Person>;
export const FIELD: PersonId[] = ["phil", "sean", "aoife", "niamh"];
export const OFFICE: PersonId[] = ["ali", "danielle"];

export const SUPPLIERS = ["Specialist Toughening Partner", "Bevel and Edge Workshop", "Heritage Unit Supplier"];

/* Illustrative price book, ex VAT, cents. */
export const PRICE = {
  glassPerM2: {
    "Clear float": 9500, "Low-E double glazed": 18500, "Slim heritage double glazed": 36000, "Toughened": 16500,
    "Laminated": 19500, "Mirror 6 mm": 14000, "Bevelled mirror": 21000, "Stained / leaded": 42000,
  } as Record<string, number>,
  minUnit: 9000,
  labourPerHour: 7200,
  materialsPct: 0.1,
};

export const GLASS_TYPES = Object.keys(PRICE.glassPerM2);
export const THICKNESSES = ["4 mm", "6 mm", "6.4 mm", "8 mm", "10 mm", "12 mm", "14 mm slim unit", "24 mm unit", "28 mm unit"];
export const CONFIGS = ["Single pane", "4 / 16 / 4 argon", "4 / 20 / 4 argon", "4 / 6 / 4 slim", "6.4 laminated", "Toughened single"];
export const SPACERS = ["None", "Warm edge, black", "Warm edge, white", "Aluminium", "Slim heritage"];
export const EDGES = ["Cut edge", "Arrissed", "Flat polished", "25 mm bevel"];
export const SHAPES = ["Rectangle", "Arched head", "Raked", "Template supplied"];

const E = (euro: number) => Math.round(euro * 100);
const unit = (id: string, ref: string, width: number, height: number, qty: number, o: Partial<GlassUnit> = {}): GlassUnit => ({
  id, ref, width, height, qty, thickness: "24 mm unit", glass: "Low-E double glazed", config: "4 / 16 / 4 argon",
  spacer: "Warm edge, black", edge: "Cut edge", shape: "Rectangle", notes: "", ...o,
});

type J = {
  id: string; brand: BrandId; cust: [string, Customer["type"], string, string]; prop: [string, string, string];
  title: string; service: string; desc: string; stage: Stage; urgency?: Urgency; owner: PersonId; glaziers?: PersonId[];
  next: string; due: Iso; at: Partial<Record<Stage, Iso>>; est: number; mins?: number; crew?: number; skills?: Skill[];
  equip?: string[]; route?: Job["route"]; art: ArtKind; missing?: string[]; blocked?: string;
};

const d = (s: string) => `2026-${s}` as Iso;

const JOBS: J[] = [
  { id: "RG-1041", brand: "RG", cust: ["Emma Murphy", "Homeowner", "Emma Murphy", "087 000 4121"], prop: ["14 Orwell Gardens", "Rathgar, Dublin 6", "Side gate to the rear. Key under the planter."],
    title: "3 misted double-glazed units", service: "Double glazing", desc: "Three sealed units misted at the back of the house. Frames sound.", stage: "measure", owner: "ali", glaziers: ["phil"],
    next: "Phil to measure at 11:00 and submit from site", due: d("11-12T11:00"), at: { enquiry: d("11-04T10:12"), measure: d("11-05T09:30") }, est: E(2400), mins: 180, crew: 2, skills: ["glazing"],
    equip: ["Laser measure", "Step ladder", "Suction lifters"], art: "dgu" },
  { id: "RG-1042", brand: "MD", cust: ["Cedar Lane Dental", "Office", "Practice manager", "01 000 7702"], prop: ["3 Cedar Lane", "Terenure, Dublin 6W", "Three surgeries. Work after 17:30 or Saturday."],
    title: "Wall mirrors for 3 surgeries", service: "Mirrors", desc: "Full-width mirrors behind each surgery worktop.", stage: "measured", owner: "ali", glaziers: ["aoife"],
    next: "Prepare quotation from the approved measurements", due: d("11-09T17:00"), at: { enquiry: d("10-28T12:00"), measure: d("10-30T09:00"), measured: d("11-07T11:40") }, est: E(3180), mins: 240, crew: 2, skills: ["mirror"],
    equip: ["Mirror adhesive", "Suction lifters"], art: "mirror" },
  { id: "RG-1043", brand: "RG", cust: ["Ruth Brennan", "Homeowner", "Ruth Brennan", "086 000 3390"], prop: ["22 Grosvenor Place", "Rathmines, Dublin 6", "Kitchen side window, reached from the lane."],
    title: "Kitchen double-glazed unit", service: "Double glazing", desc: "Failed seal on the kitchen side window.", stage: "qc", owner: "danielle", glaziers: ["sean"],
    next: "Run the quality checklist", due: d("11-12T12:00"), at: { enquiry: d("10-27T15:30"), measure: d("10-29T10:00"), measured: d("11-02T10:30"), quoted: d("11-02T16:00"), accepted: d("11-03T09:00"), deposit: d("11-04T11:00"), production: d("11-06T08:00"), qc: d("11-11T16:10") }, est: E(520), mins: 90, crew: 1, skills: ["glazing"],
    equip: ["Step ladder"], art: "dgu" },
  { id: "RG-1044", brand: "SG", cust: ["Brian O'Neill", "Heritage", "Brian O'Neill", "085 000 2205"], prop: ["8 Belgrave Road", "Ranelagh, Dublin 6", "Front elevation, three sashes. Protected structure."],
    title: "Slim double glazing, 3 sashes", service: "Heritage slim glazing", desc: "Retain original sashes, fit slim units.", stage: "accepted", owner: "danielle",
    next: "Chase the €2,010 deposit", due: d("11-09T12:00"), at: { enquiry: d("10-05T10:00"), measure: d("10-14T09:00"), measured: d("10-22T09:30"), quoted: d("10-28T15:00"), accepted: d("11-02T10:20") }, est: E(4020), mins: 300, crew: 2, skills: ["heritage"],
    equip: ["Sash tools", "Putty"], art: "sash" },
  { id: "RG-1045", brand: "RG", cust: ["Declan Moran", "Homeowner", "Declan Moran", "083 000 9154"], prop: ["41 Kilnamanagh Road", "Tallaght, Dublin 24", "Bungalow, side access."],
    title: "4 double-glazed units", service: "Double glazing", desc: "Four failed units, front of bungalow.", stage: "accepted", owner: "ali",
    next: "Collect the deposit by card", due: d("11-13T12:00"), at: { enquiry: d("10-22T09:20"), measure: d("10-27T10:00"), measured: d("11-02T10:00"), quoted: d("11-05T12:00"), accepted: d("11-11T14:05") }, est: E(2140), mins: 150, crew: 2, skills: ["glazing"], equip: ["Step ladder"], art: "dgu" },
  { id: "RG-1046", brand: "MD", cust: ["Studio Ten Yoga", "Hospitality", "Studio owner", "01 000 1810"], prop: ["Unit 4, Main Street", "Blackrock, Co. Dublin", "First floor. Fit Sunday or before 07:00."],
    title: "6 m mirror wall", service: "Mirrors", desc: "Continuous mirror wall in four panels.", stage: "quoted", owner: "ali",
    next: "Follow up the quotation", due: d("11-10T10:00"), at: { enquiry: d("10-23T19:00"), measure: d("10-28T09:00"), measured: d("11-03T08:00"), quoted: d("11-06T11:00") }, est: E(2880), mins: 240, crew: 2, skills: ["mirror"], equip: ["Mirror adhesive", "Suction lifters"], art: "mirror" },
  { id: "RG-1047", brand: "SG", cust: ["Sinéad Kavanagh", "Heritage", "Sinéad Kavanagh", "087 000 6643"], prop: ["5 Highfield Road", "Rathgar, Dublin 6", "Six sashes, ground and first floor."],
    title: "Slim double glazing, 6 sashes", service: "Heritage slim glazing", desc: "Slim units into restored timber sashes.", stage: "production", owner: "danielle",
    next: "Finish 6 slim units", due: d("11-13T17:00"), at: { enquiry: d("10-08T11:00"), measure: d("10-16T10:00"), measured: d("10-27T10:00"), quoted: d("10-30T10:00"), accepted: d("11-02T15:00"), deposit: d("11-04T09:00"), production: d("11-09T08:00") }, est: E(5400), mins: 360, crew: 2, skills: ["heritage"], equip: ["Sash tools", "Putty"], art: "sash" },
  { id: "RG-1048", brand: "RG", cust: ["Oakfield Interiors", "Retail", "Shop owner", "01 000 4460"], prop: ["112 Thomas Street", "Dublin 8", "Shopfront. Lane access for the van."],
    title: "Toughened shopfront unit", service: "Shopfront glazing", desc: "Large toughened unit, ordered in from a toughening supplier.", stage: "production", owner: "ali",
    next: "Chase the toughened unit, due yesterday", due: d("11-11T17:00"), at: { enquiry: d("10-20T09:00"), measure: d("10-23T08:30"), measured: d("10-26T12:00"), quoted: d("10-27T10:00"), accepted: d("10-29T11:00"), deposit: d("10-30T15:00"), production: d("11-02T08:00") }, est: E(3650), mins: 180, crew: 2, skills: ["shopfront"], equip: ["Glass rack van", "Suction lifters"], route: "supplier", art: "shopfront", blocked: "Toughened unit not delivered by the supplier" },
  { id: "RG-1049", brand: "RG", cust: ["Karen Foley", "Homeowner", "Karen Foley", "086 000 7012"], prop: ["9 Firhouse Road", "Firhouse, Dublin 24", "Rear patio doors."],
    title: "3 double-glazed units", service: "Double glazing", desc: "Patio door and side units.", stage: "deposit", owner: "ali",
    next: "Workshop to start the order", due: d("11-13T10:00"), at: { enquiry: d("10-28T15:00"), measure: d("11-02T10:00"), measured: d("11-04T11:00"), quoted: d("11-05T09:00"), accepted: d("11-09T16:00"), deposit: d("11-11T10:15") }, est: E(1560), mins: 120, crew: 2, skills: ["glazing"], equip: ["Step ladder"], art: "dgu" },
  { id: "RG-1050", brand: "MD", cust: ["Joe Fennelly", "Homeowner", "Joe Fennelly", "085 000 5521"], prop: ["77 Tyrconnell Road", "Inchicore, Dublin 8", "Living room alcove."],
    title: "Alcove mirror and glass shelves", service: "Mirrors", desc: "Bevelled mirror ordered in, shelves cut in house.", stage: "production", owner: "ali",
    next: "Bevelled mirror due tomorrow, then assemble", due: d("11-13T17:00"), at: { enquiry: d("10-26T12:30"), measure: d("10-30T14:00"), measured: d("11-03T14:00"), quoted: d("11-04T10:00"), accepted: d("11-05T09:00"), deposit: d("11-05T15:00"), production: d("11-09T11:00") }, est: E(940), mins: 90, crew: 1, skills: ["mirror"], equip: ["Shelf brackets"], route: "supplier", art: "mirror" },
  { id: "RG-1051", brand: "RG", cust: ["Walkinstown Pharmacy", "Retail", "Pharmacist on duty", "01 000 2931"], prop: ["58 Walkinstown Avenue", "Walkinstown, Dublin 12", "Fit before the 09:00 opening."],
    title: "Laminated shop window", service: "Specialist glass", desc: "Replace cracked window with a laminated pane.", stage: "production", owner: "danielle",
    next: "Finish edging and send to quality check", due: d("11-12T16:00"), at: { enquiry: d("10-29T10:45"), measure: d("11-02T08:00"), measured: d("11-02T12:00"), quoted: d("11-03T10:00"), accepted: d("11-04T08:30"), deposit: d("11-04T14:00"), production: d("11-10T08:00") }, est: E(1380), mins: 120, crew: 2, skills: ["shopfront"], equip: ["Glass rack van", "Suction lifters"], art: "shopfront" },
  { id: "RG-1052", brand: "MD", cust: ["Gráinne Hughes", "Homeowner", "Gráinne Hughes", "087 000 8038"], prop: ["31 Cypress Grove", "Templeogue, Dublin 6W", "Upstairs bathroom. Dog in the house, call ahead."],
    title: "Bevelled bathroom mirror", service: "Mirrors", desc: "Mirror and splashback, ready on the rack.", stage: "ready", owner: "ali",
    next: "Book the fitting", due: d("11-12T12:00"), at: { enquiry: d("10-21T11:05"), measure: d("10-27T14:00"), measured: d("10-28T09:00"), quoted: d("10-29T11:00"), accepted: d("10-30T10:00"), deposit: d("10-30T16:00"), production: d("11-04T08:00"), qc: d("11-10T12:00"), ready: d("11-10T15:00") }, est: E(680), mins: 90, crew: 1, skills: ["mirror"], equip: ["Mirror adhesive"], art: "mirror" },
  { id: "RG-1053", brand: "RG", cust: ["Kimmage Physio Clinic", "Office", "Practice manager", "01 000 5120"], prop: ["210 Kimmage Road Lower", "Kimmage, Dublin 12", "Ground floor. Fit between appointments."],
    title: "Frosted glass partition", service: "Specialist glass", desc: "Two toughened frosted panels.", stage: "ready", owner: "ali", glaziers: ["aoife", "sean"],
    next: "Fit today at 14:00", due: d("11-12T16:30"), at: { enquiry: d("10-19T09:40"), measure: d("10-22T13:00"), measured: d("10-26T10:00"), quoted: d("10-28T09:00"), accepted: d("10-29T09:00"), deposit: d("10-29T17:00"), production: d("11-03T08:00"), qc: d("11-09T10:00"), ready: d("11-09T13:00") }, est: E(1950), mins: 150, crew: 2, skills: ["glazing"], equip: ["Suction lifters", "Channel section"], art: "balustrade" },
  { id: "RG-1054", brand: "SG", cust: ["Michael Corrigan", "Heritage", "Michael Corrigan", "086 000 4477"], prop: ["16 Sandymount Avenue", "Sandymount, Dublin 4", "Protected structure. Original sashes."],
    title: "Slim double glazing, 4 sashes", service: "Heritage slim glazing", desc: "Slim heritage units for four front sashes.", stage: "quoted", owner: "danielle", glaziers: ["aoife"],
    next: "Review and approve the draft quotation", due: d("11-12T17:00"), at: { enquiry: d("10-27T09:00"), measure: d("11-03T10:00"), measured: d("11-05T10:00"), quoted: d("11-11T16:30") }, est: E(3860), mins: 240, crew: 2, skills: ["heritage"], equip: ["Sash tools", "Putty"], art: "sash" },
  { id: "RG-1055", brand: "MD", cust: ["Aisling Ward", "Homeowner", "Aisling Ward", "083 000 2246"], prop: ["Apt 12, Galtymore Road", "Drimnagh, Dublin 12", "Second floor, lift available."],
    title: "Sliding wardrobe mirror doors", service: "Mirrors", desc: "Two mirrored sliding doors on a new track.", stage: "install", owner: "ali", glaziers: ["sean"],
    next: "Sean on site, record completion", due: d("11-12T11:30"), at: { enquiry: d("10-16T18:10"), measure: d("10-21T15:00"), measured: d("10-22T10:00"), quoted: d("10-23T10:00"), accepted: d("10-26T10:00"), deposit: d("10-26T15:00"), production: d("11-02T08:00"), qc: d("11-06T10:00"), ready: d("11-06T12:00"), install: d("11-12T09:00") }, est: E(1240), mins: 120, crew: 1, skills: ["mirror"], equip: ["Track kit"], art: "mirror" },
  { id: "RG-1056", brand: "RG", cust: ["Tom Gallagher", "Homeowner", "Tom Gallagher", "085 000 3318"], prop: ["64 Sundrive Road", "Crumlin, Dublin 12", "Semi-detached, front bedrooms."],
    title: "4 misted units replaced", service: "Double glazing", desc: "Installed last week. Balance still open.", stage: "balance", owner: "ali", glaziers: ["phil"],
    next: "Follow up the €860 balance", due: d("11-09T12:00"), at: { enquiry: d("10-12T13:15"), measure: d("10-15T09:30"), measured: d("10-16T10:00"), quoted: d("10-19T09:00"), accepted: d("10-20T12:00"), deposit: d("10-21T09:00"), production: d("10-27T08:00"), qc: d("11-02T09:00"), ready: d("11-02T12:00"), install: d("11-05T09:00"), balance: d("11-05T12:00") }, est: E(1720), mins: 120, crew: 2, skills: ["glazing"], equip: ["Step ladder"], art: "dgu" },
  { id: "RG-1057", brand: "RG", cust: ["Paula Keogh", "Homeowner", "Paula Keogh", "087 000 1150"], prop: ["3 Ballyroan Road", "Rathfarnham, Dublin 14", "Stair window, lead panel bowed."],
    title: "Stained-glass stair panel repair", service: "Stained glass", desc: "Bowed leaded panel for studio assessment.", stage: "measure", owner: "ali", glaziers: ["niamh"],
    next: "Studio survey Friday 10:00", due: d("11-13T10:00"), at: { enquiry: d("11-09T10:00"), measure: d("11-09T12:00") }, est: E(900), mins: 90, crew: 1, skills: ["stained"], equip: ["Studio survey kit"], art: "stained" },
  { id: "RG-1058", brand: "SG", cust: ["Orla Dempsey", "Heritage", "Orla Dempsey", "086 000 8821"], prop: ["19 Leinster Road West", "Harold's Cross, Dublin 6W", "Front door fanlight."],
    title: "Fanlight restoration", service: "Heritage glazing", desc: "Restore fanlight and add secondary glazing.", stage: "enquiry", owner: "ali",
    next: "Call back with a survey date", due: d("11-10T16:00"), at: { enquiry: d("11-02T16:20") }, est: E(1250), mins: 60, crew: 1, skills: ["stained"], equip: ["Studio survey kit"], art: "stained", missing: ["Photos of the fanlight"] },
  { id: "RG-1059", brand: "SG", cust: ["Ciarán Lynch", "Heritage", "Ciarán Lynch", "083 000 6190"], prop: ["27 Fortfield Terrace", "Terenure, Dublin 6W", "Victorian sashes, first floor."],
    title: "Slim glazing, 2 Victorian sashes", service: "Heritage slim glazing", desc: "Wants slim units keeping the original frames.", stage: "enquiry", owner: "danielle",
    next: "Book the heritage survey", due: d("11-13T12:00"), at: { enquiry: d("11-09T14:30") }, est: E(3100), mins: 90, crew: 1, skills: ["heritage"], equip: ["Sash profile gauge"], art: "sash", missing: ["Preferred times"] },
  { id: "RG-1060", brand: "RG", cust: ["Rowan Street Café", "Hospitality", "Café manager", "01 000 9071"], prop: ["12 Rowan Street", "Portobello, Dublin 8", "Loading bay outside until 11:00."],
    title: "Toughened tabletops, 8 off", service: "Tabletops", desc: "Replacement toughened tops for outdoor tables.", stage: "measure", owner: "ali", glaziers: ["aoife"],
    next: "Aoife to measure at 12:00", due: d("11-12T12:00"), at: { enquiry: d("11-06T09:40"), measure: d("11-06T11:00") }, est: E(1120), mins: 60, crew: 1, skills: ["survey"], equip: ["Laser measure", "Template card"], art: "tabletop" },
  { id: "RG-1061", brand: "RG", cust: ["Beacon Court Developments", "Contractor", "Site manager", "01 000 3350"], prop: ["Block C, Beacon Court", "Sandyford, Dublin 18", "Live site. Induction needed."],
    title: "Glass balustrade, 2nd floor", service: "Balustrades", desc: "Toughened laminated balustrade panels.", stage: "measured", owner: "danielle", glaziers: ["phil"],
    next: "Review the submitted measurements", due: d("11-12T15:00"), at: { enquiry: d("10-30T09:00"), measure: d("11-04T09:00"), measured: d("11-11T15:20") }, est: E(6400), mins: 420, crew: 2, skills: ["glazing"], equip: ["Edge protection", "Suction lifters"], route: "supplier", art: "balustrade" },
  { id: "RG-1062", brand: "RG", cust: ["Aoibheann Daly", "Homeowner", "Aoibheann Daly", "087 000 7295"], prop: ["45 Rathgar Avenue", "Rathgar, Dublin 6", "Street parking."],
    title: "Cracked pane, rear door", service: "Repair", desc: "Small crack in a rear door pane. Secure, not urgent.", stage: "enquiry", owner: "ali",
    next: "Offer a measuring slot", due: d("11-13T17:00"), at: { enquiry: d("11-11T11:10") }, est: E(240), mins: 45, crew: 1, skills: ["survey"], equip: ["Laser measure"], art: "dgu", missing: ["Photo of the crack"] },
];

/* ── completed history: eight weeks of finished work, generated once ─────── */

function prng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const SURNAMES = ["Nolan", "Keane", "Sheridan", "Maguire", "Tierney", "Cullen", "Hanley", "Whelan", "Devane", "Mulvey", "Roche", "Quigley", "Larkin", "Boylan", "Egan", "Costello", "Furlong", "Madigan", "Reddy", "Scanlon"];
const STREETS = ["Mountpleasant Avenue", "Castlewood Park", "Effra Road", "Clareville Road", "Wainsfort Drive", "Ashdale Road", "Palmerston Road", "Mount Drummond Square"];
const SERVICES: [string, BrandId, ArtKind, number][] = [
  ["Double glazing", "RG", "dgu", 1450], ["Emergency glazing", "RG", "shopfront", 980], ["Mirrors", "MD", "mirror", 760],
  ["Heritage slim glazing", "SG", "sash", 3900], ["Tabletops", "RG", "tabletop", 420], ["Stained glass", "RG", "stained", 1150], ["Balustrades", "RG", "balustrade", 4200],
];

function history() {
  const r = prng(4121);
  const jobs: Job[] = [];
  const customers: Customer[] = [];
  const properties: Property[] = [];
  const invoices: Invoice[] = [];
  const payments: Payment[] = [];
  for (let i = 0; i < 56; i++) {
    const s = SERVICES[Math.floor(r() * r() * SERVICES.length)];
    const done = addDays(TODAY, -(1 + Math.floor((i / 56) * 55)));
    const day = isWorkday(done) ? done : addDays(done, -2);
    const total = E(Math.round((s[3] * (0.7 + r() * 0.8)) / 10) * 10);
    const wait = 7 + Math.floor(r() * 12);
    const quoteLag = 2 + Math.floor(r() * 5);
    const prod = 4 + Math.floor(r() * 4);
    const t = (back: number, hm: string) => `${addDays(day, -back)}T${hm}` as Iso;
    const fit = 3 + Math.floor(r() * 3);
    const total_ = fit + prod + 3 + quoteLag + 1 + wait;
    const at: Job["at"] = {
      enquiry: t(total_, "10:00"), measure: t(total_ - 1, "11:00"), measured: t(total_ - wait, "10:00"),
      quoted: t(total_ - wait - quoteLag, "15:00"), accepted: t(fit + prod + 3, "09:00"), deposit: t(fit + prod + 2, "14:00"),
      production: t(fit + prod, "08:00"), qc: t(fit, "10:00"), ready: t(fit, "14:00"), install: t(1, "09:00"), balance: t(1, "12:00"), complete: `${day}T15:00`,
    };
    const name = `${SURNAMES[i % SURNAMES.length]} ${["household", "residence", "family"][i % 3]}${i >= 20 ? " " + (Math.floor(i / 20) + 1) : ""}`;
    const id = `RG-${900 + i}`;
    const c: Customer = { id: `C-H${i}`, name, type: "Homeowner", contact: name, phone: `01 000 ${String(1000 + i)}`, email: `job${900 + i}@example.ie` };
    const p: Property = { id: `P-H${i}`, customerId: c.id, address: `${3 + ((i * 7) % 90)} ${STREETS[i % STREETS.length]}`, area: ["Dublin 6", "Dublin 6W", "Dublin 8", "Dublin 12"][i % 4], access: "" };
    customers.push(c);
    properties.push(p);
    jobs.push({
      id, brand: s[1], customerId: c.id, propertyId: p.id, title: `${s[0]}`, service: s[0], description: "Completed job.", stage: "complete", urgency: s[0] === "Emergency glazing" ? "emergency" : "standard",
      ownerId: i % 2 ? "ali" : "danielle", glaziers: [FIELD[i % 3]], nextAction: "None. Job complete.", nextDue: at.complete!, at, estimate: total, visitMins: 120, crew: 1, skills: ["glazing"],
      equipment: [], route: i % 6 === 0 ? "supplier" : "in-house", art: s[2], missing: [], history: true, remakeCost: i % 17 === 5 ? E(180 + (i % 5) * 45) : undefined,
    });
    const half = Math.round(total / 2);
    (["deposit", "balance"] as const).forEach((kind, k) => {
      const amount = k ? total - half : half;
      const when = k ? at.complete! : at.deposit!;
      const inv = `INV-${3000 + i * 2 + k}`;
      invoices.push({ id: inv, jobId: id, kind, amount, status: "paid", issuedAt: when, due: when, xeroRef: inv, paidAt: when });
      payments.push({ id: `PAY-${3000 + i * 2 + k}`, jobId: id, invoiceId: inv, amount, method: i % 3 ? "Square" : "Bank transfer", at: when, ref: `SIM-${7000 + i * 2 + k}` });
    });
  }
  return { jobs, customers, properties, invoices, payments };
}

/* ── seed ────────────────────────────────────────────────────────────── */

export const splitLines = (incVat: number, rows: [string, QuoteLine["kind"], number, number][], vat = VAT): QuoteLine[] => {
  const ex = Math.round(incVat / (1 + vat));
  const used = rows.slice(0, -1).reduce((t, r) => t + r[2] * r[3], 0);
  return rows.map((r, i) => ({ desc: r[0], kind: r[1], qty: r[2], unit: i === rows.length - 1 ? Math.round((ex - used) / r[2]) : r[3] }));
};

export function seed(): OpsData {
  const h = history();
  const customers: Customer[] = [];
  const properties: Property[] = [];
  const jobs: Job[] = [];
  JOBS.forEach((x) => {
    const n = x.id.slice(3);
    const c: Customer = { id: `C-${n}`, name: x.cust[0], type: x.cust[1], contact: x.cust[2], phone: x.cust[3], email: `${x.cust[0].toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "")}@example.ie` };
    const p: Property = { id: `P-${n}`, customerId: c.id, address: x.prop[0], area: x.prop[1], access: x.prop[2] };
    customers.push(c);
    properties.push(p);
    jobs.push({
      id: x.id, brand: x.brand, customerId: c.id, propertyId: p.id, title: x.title, service: x.service, description: x.desc, stage: x.stage, urgency: x.urgency || "standard",
      ownerId: x.owner, glaziers: x.glaziers || [], nextAction: x.next, nextDue: x.due, at: x.at, estimate: x.est, visitMins: x.mins || 90, crew: x.crew || 1, skills: x.skills || ["glazing"],
      equipment: x.equip || [], route: x.route || "in-house", art: x.art, missing: x.missing || [], blocked: x.blocked,
    });
  });
  // The same customer asking through a second brand stays one record.
  const emma = jobs.find((j) => j.id === "RG-1041")!;
  const emmaMirror = h.jobs[3];
  // Drop the stand-in record that job came with, so no empty customer remains.
  h.customers.splice(h.customers.findIndex((c) => c.id === emmaMirror.customerId), 1);
  h.properties.splice(h.properties.findIndex((p) => p.id === emmaMirror.propertyId), 1);
  emmaMirror.customerId = emma.customerId;
  emmaMirror.propertyId = emma.propertyId;
  emmaMirror.brand = "MD";
  emmaMirror.service = emmaMirror.title = "Mirrors";
  emmaMirror.art = "mirror";

  const measurements: Measurement[] = [];
  const quotes: Quote[] = [];
  const invoices: Invoice[] = [];
  const payments: Payment[] = [];
  const production: ProductionOrder[] = [];

  const UNITS: Record<string, GlassUnit[]> = {
    "RG-1042": [unit("u1", "Surgery 1", 2400, 1100, 1, { glass: "Mirror 6 mm", thickness: "6 mm", config: "Single pane", spacer: "None", edge: "Flat polished" }),
      unit("u2", "Surgery 2", 2150, 1100, 1, { glass: "Mirror 6 mm", thickness: "6 mm", config: "Single pane", spacer: "None", edge: "Flat polished" }),
      unit("u3", "Surgery 3", 1900, 1100, 1, { glass: "Mirror 6 mm", thickness: "6 mm", config: "Single pane", spacer: "None", edge: "Flat polished", notes: "Socket cut-out, 90 x 90" })],
    "RG-1043": [unit("u1", "Kitchen side", 862, 1040, 1)],
    "RG-1044": [unit("u1", "Sash upper", 820, 760, 3, { glass: "Slim heritage double glazed", thickness: "14 mm slim unit", config: "4 / 6 / 4 slim", spacer: "Slim heritage" }), unit("u2", "Sash lower", 820, 780, 3, { glass: "Slim heritage double glazed", thickness: "14 mm slim unit", config: "4 / 6 / 4 slim", spacer: "Slim heritage" })],
    "RG-1045": [unit("u1", "Front bedrooms", 910, 1180, 4)],
    "RG-1046": [unit("u1", "Wall panel", 1500, 2000, 4, { glass: "Mirror 6 mm", thickness: "6 mm", config: "Single pane", spacer: "None", edge: "Flat polished" })],
    "RG-1047": [unit("u1", "Ground floor", 880, 820, 6, { glass: "Slim heritage double glazed", thickness: "14 mm slim unit", config: "4 / 6 / 4 slim", spacer: "Slim heritage" })],
    "RG-1048": [unit("u1", "Shopfront main", 2380, 2140, 1, { glass: "Toughened", thickness: "10 mm", config: "Toughened single", spacer: "None", edge: "Arrissed" })],
    "RG-1049": [unit("u1", "Patio door", 780, 1980, 2), unit("u2", "Side light", 420, 1980, 1)],
    "RG-1050": [unit("u1", "Alcove mirror", 940, 1500, 1, { glass: "Bevelled mirror", thickness: "6 mm", config: "Single pane", spacer: "None", edge: "25 mm bevel" }), unit("u2", "Shelf", 900, 240, 3, { glass: "Toughened", thickness: "8 mm", config: "Toughened single", spacer: "None", edge: "Flat polished" })],
    "RG-1051": [unit("u1", "Front window", 1820, 1460, 1, { glass: "Laminated", thickness: "6.4 mm", config: "6.4 laminated", spacer: "None", edge: "Arrissed" })],
    "RG-1052": [unit("u1", "Bathroom mirror", 900, 700, 1, { glass: "Bevelled mirror", thickness: "6 mm", config: "Single pane", spacer: "None", edge: "25 mm bevel" })],
    "RG-1053": [unit("u1", "Partition panel", 980, 2100, 2, { glass: "Toughened", thickness: "10 mm", config: "Toughened single", spacer: "None", edge: "Flat polished" })],
    "RG-1054": [unit("u1", "Front sashes", 760, 700, 8, { glass: "Slim heritage double glazed", thickness: "14 mm slim unit", config: "4 / 6 / 4 slim", spacer: "Slim heritage" })],
    "RG-1055": [unit("u1", "Wardrobe door", 900, 2200, 2, { glass: "Mirror 6 mm", thickness: "6 mm", config: "Single pane", spacer: "None", edge: "Arrissed" })],
    "RG-1056": [unit("u1", "Bedroom units", 840, 1020, 4)],
    "RG-1061": [unit("u1", "Balustrade panel", 1450, 1100, 6, { glass: "Laminated", thickness: "12 mm", config: "6.4 laminated", spacer: "None", edge: "Flat polished" })],
  };

  jobs.forEach((j) => {
    const units = UNITS[j.id];
    if (units && j.at.measured) {
      const approved = j.id !== "RG-1061";
      measurements.push({ id: `M-${j.id.slice(3)}-1`, jobId: j.id, rev: 1, units, installNotes: "", equipment: j.equipment, photos: 3, by: j.glaziers[0] || "aoife", at: j.at.measured,
        status: approved ? "approved" : "submitted", reviewedBy: approved ? "danielle" : undefined, reviewedAt: approved ? j.at.measured : undefined });
    }
    if (j.at.quoted) {
      const lines = splitLines(j.estimate, [["Glass units, made to measure", "glass", 1, Math.round(j.estimate * 0.46)], ["Fitting and site labour", "labour", 1, Math.round(j.estimate * 0.27)], ["Seals, beads, fixings and disposal", "materials", 1, 0]]);
      const status: Quote["status"] = j.at.accepted ? "accepted" : j.id === "RG-1054" ? "draft" : "sent";
      quotes.push({ id: `Q-${j.id.slice(3)}`, jobId: j.id, status, lines, vat: VAT, specRev: 1, xeroRef: `QU-${j.id.slice(3)}`, createdAt: j.at.quoted, sentAt: status === "draft" ? undefined : j.at.quoted, acceptedAt: j.at.accepted, approvedBy: status === "draft" ? undefined : "danielle" });
    }
    if (j.at.accepted) {
      const half = Math.round(j.estimate / 2);
      const paid = !!j.at.deposit;
      invoices.push({ id: `INV-${j.id.slice(3)}D`, jobId: j.id, kind: "deposit", amount: half, status: paid ? "paid" : "requested", issuedAt: j.at.accepted, due: `${addWorkdays(j.at.accepted.slice(0, 10), 3)}T17:00`, xeroRef: `INV-${j.id.slice(3)}D`, paidAt: j.at.deposit });
      if (paid) payments.push({ id: `PAY-${j.id.slice(3)}D`, jobId: j.id, invoiceId: `INV-${j.id.slice(3)}D`, amount: half, method: "Square", at: j.at.deposit!, ref: `SIM-${j.id.slice(3)}1` });
      if (j.at.balance) invoices.push({ id: `INV-${j.id.slice(3)}B`, jobId: j.id, kind: "balance", amount: j.estimate - half, status: "requested", issuedAt: j.at.balance, due: j.nextDue, xeroRef: `INV-${j.id.slice(3)}B` });
    }
    if (j.at.deposit) {
      const stage = j.stage;
      const status: ProductionOrder["status"] = stage === "deposit" ? "queued" : stage === "production" ? "making" : stage === "qc" ? "qc" : "complete";
      const us = (units || []).map((u) => ({ id: u.id, label: u.ref, size: `${u.width} x ${u.height}`, material: `${u.glass}, ${u.thickness}`, qty: u.qty, done: status === "qc" || status === "complete" }));
      if (j.id === "RG-1047" && us[0]) us[0] = { ...us[0] };
      production.push({ id: `WO-${j.id.slice(3)}`, jobId: j.id, status, due: addWorkdays(j.at.deposit.slice(0, 10), 6), specRev: 1, units: us,
        checks: qcChecks(status === "complete" ? true : null), materials: [...new Set((units || []).map((u) => `${u.glass}, ${u.thickness}`))], releasedAt: j.at.deposit, startedAt: j.at.production, completedAt: j.at.ready });
    }
  });

  const supplierOrders: SupplierOrder[] = [
    { id: "SO-501", jobId: "RG-1048", supplier: SUPPLIERS[0], item: "Toughened shopfront pane", spec: "2380 x 2140, 10 mm toughened", qty: 1, cost: E(940), status: "confirmed", requiredBy: "2026-11-11", expected: "2026-11-11", orderedAt: d("11-02T09:00") },
    { id: "SO-502", jobId: "RG-1050", supplier: SUPPLIERS[1], item: "Bevelled mirror", spec: "940 x 1500, 25 mm bevel", qty: 1, cost: E(260), status: "confirmed", requiredBy: "2026-11-13", expected: "2026-11-13", orderedAt: d("11-06T10:00") },
    { id: "SO-503", jobId: "RG-1051", supplier: SUPPLIERS[0], item: "Laminated blank", spec: "1850 x 1490, 6.4 mm laminated", qty: 1, cost: E(310), status: "received", requiredBy: "2026-11-10", expected: "2026-11-10", orderedAt: d("11-04T15:00"), receivedAt: d("11-10T09:20") },
    { id: "SO-504", jobId: "RG-1047", supplier: SUPPLIERS[2], item: "Slim heritage spacer bar", spec: "6 mm slim, 6 units", qty: 6, cost: E(184), status: "received", requiredBy: "2026-11-09", expected: "2026-11-06", orderedAt: d("11-04T10:00"), receivedAt: d("11-06T12:00") },
  ];

  const appointments: Appointment[] = [
    { id: "A-01", jobId: "RG-1055", type: "install", date: TODAY, start: "09:00", mins: 120, crew: ["sean"], status: "onsite" },
    { id: "A-02", jobId: "RG-1041", type: "measure", date: TODAY, start: "11:00", mins: 60, crew: ["phil"], status: "booked" },
    { id: "A-03", jobId: "RG-1060", type: "measure", date: TODAY, start: "12:00", mins: 60, crew: ["aoife"], status: "booked" },
    { id: "A-04", jobId: "RG-1053", type: "install", date: TODAY, start: "14:00", mins: 150, crew: ["aoife", "sean"], status: "booked" },
    { id: "A-05", jobId: "RG-1057", type: "measure", date: "2026-11-13", start: "10:00", mins: 90, crew: ["niamh"], status: "booked" },
    { id: "A-06", jobId: "RG-1056", type: "install", date: "2026-11-05", start: "09:00", mins: 120, crew: ["phil"], status: "done" },
  ];
  /* A full diary: this is why measure-ups are booking two to three weeks out. */
  const fillers: [string, string, number, PersonId[]][] = [
    ["2026-11-13", "09:00", 240, ["phil", "sean"]], ["2026-11-13", "14:00", 180, ["phil"]], ["2026-11-13", "09:00", 420, ["aoife"]],
    ["2026-11-16", "09:00", 480, ["phil", "sean"]], ["2026-11-16", "09:00", 300, ["aoife"]], ["2026-11-17", "09:00", 360, ["phil"]], ["2026-11-17", "08:30", 480, ["sean", "aoife"]],
    ["2026-11-18", "09:00", 480, ["phil", "aoife"]], ["2026-11-18", "09:00", 240, ["sean"]], ["2026-11-19", "09:00", 420, ["phil", "sean"]],
  ];
  // Holds go on jobs the booked crew is qualified for: shopfront work only for shopfront crews.
  const holdJobs = (crew: PersonId[]) => (crew.includes("aoife") ? ["RG-1049", "RG-1050", "RG-1043"] : ["RG-1048", "RG-1051", "RG-1049", "RG-1050"]);
  fillers.forEach((f, i) => appointments.push({ id: `A-${20 + i}`, jobId: holdJobs(f[3])[i % holdJobs(f[3]).length], type: "install", date: f[0], start: f[1], mins: f[2], crew: f[3], status: "booked", note: "Provisional fitting hold" }));

  const enquiries: Enquiry[] = [
    { id: "E-301", channel: "missed", brand: "RG", name: "Fiona Hartley", phone: "087 000 5512", email: "", location: "Rathmines, Dublin 6", service: "Double glazing", urgency: "standard", availability: "", subject: "Missed call, 08:41", body: "Missed call during the morning rush. No voicemail left.", at: d("11-12T08:41"), status: "new", ownerId: "ali", callbackDue: d("11-12T10:00") },
    { id: "E-302", channel: "overflow", brand: "RG", name: "Gerard Phelan", phone: "086 000 2278", email: "", location: "Crumlin, Dublin 12", service: "Repair", urgency: "standard", availability: "After 16:00", subject: "Overflow capture: cracked porch panel", body: "Caller reports a crack across a porch side panel. Glass is in place and secure.", at: d("11-12T08:22"), status: "callback", ownerId: "ali", callbackDue: d("11-12T12:00"),
      captured: [["Damage", "Crack across porch side panel"], ["Glass missing", "No"], ["Property secure", "Yes"], ["Suggested class", "Standard repair, not an emergency"], ["Best time", "After 16:00"]] },
    { id: "E-303", channel: "email", brand: "MD", name: "Cedar Lane Dental", phone: "01 000 7702", email: "cedar.lane.dental@example.ie", location: "Terenure, Dublin 6W", service: "Mirrors", urgency: "urgent", availability: "", subject: "Any update on our mirror quote?", body: "Hi, we had the measure last Saturday and have not seen a price yet. We have a painter booked and need to confirm. Can you let us know today?", at: d("11-12T07:55"), status: "new", ownerId: "ali", customerId: "C-1042", jobId: "RG-1042" },
    { id: "E-304", channel: "email", brand: "SG", name: "Deirdre Mac Eoin", phone: "085 000 9902", email: "deirdre.maceoin@example.ie", location: "Rathgar, Dublin 6", service: "Heritage slim glazing", urgency: "standard", availability: "Tuesdays and Thursdays", subject: "Slim glazing for a 1910 terrace", body: "We would like to keep our original sashes and upgrade the glass. Five windows. What is the process and how soon could someone measure?", at: d("11-11T19:12"), status: "new", ownerId: "ali" },
    { id: "E-305", channel: "phone", brand: "RG", name: "Aoibheann Daly", phone: "087 000 7295", email: "", location: "Rathgar, Dublin 6", service: "Repair", urgency: "standard", availability: "Mornings", subject: "Small crack in rear door pane", body: "Minor crack. Pane secure. Happy to wait for the next measuring slot.", at: d("11-11T11:10"), status: "converted", ownerId: "ali", customerId: "C-1062", jobId: "RG-1062" },
    { id: "E-306", channel: "phone", brand: "SG", name: "Orla Dempsey", phone: "086 000 8821", email: "orla.dempsey@example.ie", location: "Harold's Cross, Dublin 6W", service: "Heritage glazing", urgency: "standard", availability: "", subject: "Chasing a survey date", body: "Rang again. Was told someone would call with a studio date.", at: d("11-10T09:30"), status: "callback", ownerId: "ali", customerId: "C-1058", jobId: "RG-1058", callbackDue: d("11-10T16:00") },
  ];

  const messages: Message[] = [
    { id: "MSG-1", jobId: "RG-1042", enquiryId: "E-303", customerId: "C-1042", direction: "in", channel: "email", to: "office", subject: "Any update on our mirror quote?", body: enquiries[2].body, at: enquiries[2].at, status: "received", by: "Cedar Lane Dental" },
    { id: "MSG-2", jobId: "RG-1046", customerId: "C-1046", direction: "out", channel: "email", to: "studio.ten.yoga@example.ie", subject: "Your quotation from Mirrors Dublin", body: "Hi, your quotation for the mirror wall is attached.", at: d("11-06T11:00"), status: "sent", by: "Danielle" },
    { id: "MSG-3", jobId: "RG-1044", customerId: "C-1044", direction: "draft" as never, channel: "email", to: "brian.o.neill@example.ie", subject: "Deposit for your sash windows", body: "Hi Brian, just a reminder that the deposit of €2,010 lets us book your units into the workshop. You can pay by card over the phone.", at: d("11-12T07:00"), status: "draft", by: "Customer Communications Agent" },
  ];
  messages[2].direction = "out";

  const tasks: Task[] = [
    { id: "T-01", title: "Call Fiona Hartley back (missed call)", ownerId: "ali", due: d("11-12T10:00"), enquiryId: "E-301", status: "open", source: "Missed enquiry automation", kind: "callback" },
    { id: "T-02", title: "Call Gerard Phelan back about the porch panel", ownerId: "ali", due: d("11-12T12:00"), enquiryId: "E-302", status: "open", source: "Overflow capture", kind: "callback" },
    { id: "T-03", title: "Call Orla Dempsey with a studio survey date", ownerId: "ali", due: d("11-10T16:00"), jobId: "RG-1058", enquiryId: "E-306", status: "open", source: "Phone", kind: "callback" },
    { id: "T-04", title: "Prepare the Cedar Lane Dental quotation", ownerId: "ali", due: d("11-09T17:00"), jobId: "RG-1042", status: "open", source: "Measurements approved automation", kind: "quote" },
    { id: "T-05", title: "Book the Hughes mirror fitting", ownerId: "ali", due: d("11-12T12:00"), jobId: "RG-1052", status: "open", source: "Quality check automation", kind: "fitting" },
    { id: "T-06", title: "Review Beacon Court balustrade measurements", ownerId: "danielle", due: d("11-12T15:00"), jobId: "RG-1061", status: "open", source: "Measurements submitted", kind: "review" },
    { id: "T-07", title: "Chase O'Neill deposit", ownerId: "danielle", due: d("11-09T12:00"), jobId: "RG-1044", status: "open", source: "Deposit requested automation", kind: "deposit" },
    { id: "T-08", title: "Follow up Gallagher balance", ownerId: "ali", due: d("11-09T12:00"), jobId: "RG-1056", status: "open", source: "Installation completed automation", kind: "balance" },
    { id: "T-09", title: "Ring the toughening supplier about the Oakfield pane", ownerId: "danielle", due: d("11-12T10:30"), jobId: "RG-1048", status: "open", source: "Operations Agent", kind: "general" },
  ];

  const activity: Activity[] = [
    { id: "AC-1", at: d("11-11T15:20"), actor: "Phil", kind: "person", text: "Submitted measurements for the Beacon Court balustrade", jobId: "RG-1061" },
    { id: "AC-2", at: d("11-11T16:10"), actor: "Mark Doyle", kind: "person", text: "Kitchen unit made, moved to quality check", jobId: "RG-1043" },
    { id: "AC-3", at: d("11-11T16:30"), actor: "Quotation Agent", kind: "agent", text: "Drafted the Corrigan quotation from approved measurements", jobId: "RG-1054" },
    { id: "AC-4", at: d("11-11T17:05"), actor: "Pulse", kind: "automation", text: "Exception raised: supplier delivery for Oakfield passed its required-by date", jobId: "RG-1048" },
    { id: "AC-5", at: d("11-12T07:00"), actor: "Operations Agent", kind: "agent", text: "Cedar Lane Dental has waited 5 days for a quotation since the measure-up", jobId: "RG-1042" },
    { id: "AC-6", at: d("11-12T08:22"), actor: "Enquiry Agent", kind: "agent", text: "Captured an overflow call (proposed assistant, simulated) and created a callback" },
    { id: "AC-7", at: d("11-12T08:41"), actor: "Pulse", kind: "automation", text: "Missed call from Fiona Hartley: callback task assigned to Ali" },
  ];

  // Keep dates that only exist in the diary inside the scenario.
  void ms; void fromMs;

  return {
    version: DATA_VERSION, customers: customers.concat(h.customers), properties: properties.concat(h.properties), jobs: jobs.concat(h.jobs),
    measurements, quotes, invoices: invoices.concat(h.invoices), payments: payments.concat(h.payments), appointments,
    absences: [{ personId: "niamh", date: TODAY, label: "Studio day" }, { personId: "sean", date: "2026-11-20", label: "Annual leave" }, { personId: "liam", date: "2026-11-13", label: "Training" }],
    production, supplierOrders, enquiries, messages, tasks, plans: [], activity, vatRate: VAT, seq: 100, clock: 0,
  };
}

export function qcChecks(ok: boolean | null = null) {
  return ["Dimensions match the approved specification", "Glass type and thickness correct", "Edges and finish free of damage", "Seals, spacer and markings correct"].map((label) => ({ label, ok }));
}
