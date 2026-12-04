/* The shared record shapes. Every module, role view and agent reads these.
   Money is integer euro cents. Times are local "YYYY-MM-DDTHH:MM". */
import type { Iso } from "./clock";

export type BrandId = "RG" | "MD" | "SG";
export type PersonId = "ali" | "danielle" | "phil" | "sean" | "aoife" | "niamh" | "mark" | "liam";
export type PersonKind = "office" | "glazier" | "workshop";
export type Skill = "survey" | "glazing" | "shopfront" | "mirror" | "heritage" | "stained" | "workshop";

export interface Person {
  id: PersonId;
  name: string;
  role: string;
  kind: PersonKind;
  initials: string;
  tint: string;
  skills: Skill[];
}

export interface Customer {
  id: string;
  name: string;
  type: "Homeowner" | "Retail" | "Hospitality" | "Office" | "Contractor" | "Heritage";
  contact: string;
  phone: string;
  email: string;
}

export interface Property {
  id: string;
  customerId: string;
  address: string;
  area: string;
  access: string;
}

/** The job lifecycle, in order. `cancelled` is a flag, not a stage. */
export type Stage =
  | "enquiry"
  | "measure"
  | "measured"
  | "quoted"
  | "accepted"
  | "deposit"
  | "production"
  | "qc"
  | "ready"
  | "install"
  | "balance"
  | "complete";

export type Urgency = "emergency" | "urgent" | "standard";

export interface Job {
  id: string;
  brand: BrandId;
  customerId: string;
  propertyId: string;
  title: string;
  service: string;
  description: string;
  stage: Stage;
  urgency: Urgency;
  ownerId: PersonId;
  glaziers: PersonId[];
  nextAction: string;
  nextDue: Iso;
  /** When the job reached each stage. Drives ages and turnaround figures. */
  at: Partial<Record<Stage, Iso>>;
  /** Estimate until a quote exists. Inc. VAT, cents. */
  estimate: number;
  visitMins: number;
  crew: number;
  skills: Skill[];
  equipment: string[];
  route: "in-house" | "supplier";
  art: ArtKind;
  missing: string[];
  blocked?: string;
  cancelled?: string;
  /** Office approved releasing this to the workshop without a deposit. Emergency only. */
  releaseException?: { by: PersonId; at: Iso; reason: string };
  fittingTarget?: string;
  remakeCost?: number;
  history?: boolean;
}

export type ArtKind = "shopfront" | "dgu" | "sash" | "mirror" | "stained" | "tabletop" | "balustrade";

export interface GlassUnit {
  id: string;
  ref: string;
  width: number;
  height: number;
  qty: number;
  thickness: string;
  glass: string;
  config: string;
  spacer: string;
  edge: string;
  shape: string;
  notes: string;
}

export interface Measurement {
  id: string;
  jobId: string;
  rev: number;
  units: GlassUnit[];
  installNotes: string;
  equipment: string[];
  photos: number;
  by: PersonId;
  at: Iso;
  status: "submitted" | "approved" | "rejected" | "superseded";
  reviewedBy?: PersonId;
  reviewedAt?: Iso;
  reason?: string;
}

export type LineKind = "glass" | "labour" | "materials" | "external";
export interface QuoteLine {
  desc: string;
  kind: LineKind;
  qty: number;
  /** ex VAT, cents */
  unit: number;
}

export interface Quote {
  id: string;
  jobId: string;
  status: "draft" | "sent" | "accepted" | "declined";
  lines: QuoteLine[];
  vat: number;
  specRev: number;
  xeroRef: string;
  createdAt: Iso;
  sentAt?: Iso;
  acceptedAt?: Iso;
  approvedBy?: PersonId;
}

export interface Invoice {
  id: string;
  jobId: string;
  kind: "deposit" | "balance";
  amount: number;
  status: "requested" | "paid";
  issuedAt: Iso;
  due: Iso;
  xeroRef: string;
  paidAt?: Iso;
}

export interface Payment {
  id: string;
  jobId: string;
  invoiceId: string;
  amount: number;
  method: "Square" | "Bank transfer";
  at: Iso;
  ref: string;
}

export type VisitType = "measure" | "install" | "emergency" | "remeasure";

export interface Appointment {
  id: string;
  jobId: string;
  type: VisitType;
  date: string;
  start: string;
  mins: number;
  crew: PersonId[];
  status: "booked" | "onsite" | "done" | "cancelled";
  note?: string;
}

export interface Absence {
  personId: PersonId;
  date: string;
  label: string;
}

export interface QcCheck {
  label: string;
  ok: boolean | null;
}

export interface ProductionOrder {
  id: string;
  jobId: string;
  status: "queued" | "making" | "qc" | "complete" | "rejected";
  due: string;
  specRev: number;
  units: { id: string; label: string; size: string; material: string; qty: number; done: boolean; rejected?: string }[];
  checks: QcCheck[];
  materials: string[];
  releasedAt: Iso;
  startedAt?: Iso;
  completedAt?: Iso;
  /** the order this one remakes */
  remakeOf?: string;
  reason?: string;
}

export interface SupplierOrder {
  id: string;
  jobId: string;
  supplier: string;
  item: string;
  spec: string;
  qty: number;
  cost: number;
  status: "to_order" | "ordered" | "confirmed" | "received";
  requiredBy: string;
  expected: string;
  orderedAt?: Iso;
  receivedAt?: Iso;
}

export type Channel = "phone" | "email" | "missed" | "overflow";

export interface Enquiry {
  id: string;
  channel: Channel;
  brand: BrandId;
  name: string;
  phone: string;
  email: string;
  location: string;
  service: string;
  urgency: Urgency;
  availability: string;
  body: string;
  at: Iso;
  status: "new" | "callback" | "converted" | "linked" | "closed";
  ownerId: PersonId;
  customerId?: string;
  jobId?: string;
  subject: string;
  callbackDue?: Iso;
  /** what the overflow assistant (a proposed enhancement) would capture */
  captured?: [string, string][];
}

export interface Message {
  id: string;
  jobId?: string;
  enquiryId?: string;
  customerId?: string;
  direction: "in" | "out";
  channel: "email" | "sms" | "phone";
  to: string;
  subject: string;
  body: string;
  at: Iso;
  status: "received" | "draft" | "sent" | "discarded";
  by: string;
}

export interface Task {
  id: string;
  title: string;
  ownerId: PersonId;
  due: Iso;
  jobId?: string;
  enquiryId?: string;
  status: "open" | "done";
  source: string;
  kind: "callback" | "quote" | "deposit" | "fitting" | "balance" | "remake" | "review" | "general";
}

export interface DispatchPlan {
  id: string;
  jobId: string;
  date: string;
  start: string;
  mins: number;
  crew: PersonId[];
  reason: string;
  moves: { apptId: string; date: string; start: string; crew: PersonId[] }[];
  status: "proposed" | "approved" | "rejected";
  createdAt: Iso;
}

export interface Activity {
  id: string;
  at: Iso;
  actor: string;
  kind: "person" | "agent" | "automation";
  text: string;
  jobId?: string;
}

export interface OpsData {
  version: number;
  customers: Customer[];
  properties: Property[];
  jobs: Job[];
  measurements: Measurement[];
  quotes: Quote[];
  invoices: Invoice[];
  payments: Payment[];
  appointments: Appointment[];
  absences: Absence[];
  production: ProductionOrder[];
  supplierOrders: SupplierOrder[];
  enquiries: Enquiry[];
  messages: Message[];
  tasks: Task[];
  plans: DispatchPlan[];
  activity: Activity[];
  vatRate: number;
  seq: number;
  clock: number;
}
