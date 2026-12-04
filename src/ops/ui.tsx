/* Shared pieces for every operational module and role view. Built on the Pulse
   primitives (components/ui.tsx) and the theme tokens. Styles: styles/ops.css. */
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "../styles/ops.css";
import { Btn, Chip, Empty, IconBtn } from "../components/ui";
import { dateOf, fmtDay, fmtWhen, rel, TODAY, timeOf } from "./clock";
import { BRANDS, FIELD, PEOPLE } from "./fixtures";
import { getState, actions, closeDrawer, goModule, setUi, useOps } from "./store";
import {
  apptEnd, approvedSpec, byId, currentOrder, customerOf, findSlots, health, jobOf, money, nextAppt, pendingSpec, personName, plural,
  propertyOf, quoteOf, quoteTotals, STAGE_LABEL, VISIT_LABEL, type Slot,
} from "./selectors";
import type { ArtKind, BrandId, GlassUnit, Job, OpsData, PersonId, Quote, VisitType } from "./types";

export const cx = (...x: (string | false | null | undefined)[]) => x.filter(Boolean).join(" ");

export function Icon({ d, size = 15 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}>
      <path d={d} />
    </svg>
  );
}
export const ICON = {
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
  missed: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2 M15 3l6 6 M21 3l-6 6",
  mail: "M4 6h16v12H4z M4 7l8 6 8-6",
  overflow: "M8.2 6.5h7.6A2.2 2.2 0 0 1 18 8.7v5.1a2.2 2.2 0 0 1-2.2 2.2H8.2A2.2 2.2 0 0 1 6 13.8V8.7a2.2 2.2 0 0 1 2.2-2.2Z M9.9 10.6v1.4 M14.1 10.6v1.4 M12 3v3.5",
  alert: "M12 8v5 M12 16.5v.5 M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z",
  check: "M5 12.5l4.5 4.5L19 7.5",
  plus: "M12 5v14 M5 12h14",
  arrow: "M5 12h14 M13 6l6 6-6 6",
  pin: "M12 21s6.5-5.6 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21Z M12 12.8a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z",
  camera: "M4 8h3l2-3h6l2 3h3v11H4z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  calendar: "M8 4v3 M16 4v3 M4.5 9.5h15 M6.4 6h11.2A1.9 1.9 0 0 1 19.5 8v10a1.9 1.9 0 0 1-1.9 1.9H6.4A1.9 1.9 0 0 1 4.5 18V8A1.9 1.9 0 0 1 6.4 6Z",
  ruler: "M3 17 17 3l4 4L7 21z M7 13l2 2 M10 10l2 2 M13 7l2 2",
  x: "M6 6l12 12 M18 6 6 18",
};

/* ── status ───────────────────────────────────────────────────────────── */

const TONE = { red: "bad", amber: "warn", green: "ok" } as const;
/** Traffic light, always with a word beside the colour. */
export function Rag({ d, job, detail }: { d: OpsData; job: Job; detail?: boolean }) {
  const h = health(d, job);
  return (
    <span className="op-rag" title={h.reason}>
      <Chip tone={TONE[h.light]} dot>{h.label}</Chip>
      {detail && <span className="op-rag-why">{h.reason}</span>}
    </span>
  );
}
export const StageChip = ({ job }: { job: Job }) => <Chip tone={job.cancelled ? "neutral" : "accent"}>{job.cancelled ? "Cancelled" : STAGE_LABEL[job.stage]}</Chip>;
export function BrandTag({ brand }: { brand: BrandId }) {
  return (
    <span className="op-brand">
      <i style={{ background: BRANDS[brand].colour }} />
      {BRANDS[brand].short}
    </span>
  );
}
export const Sim = ({ children = "Simulated" }: { children?: ReactNode }) => <span className="op-sim">{children}</span>;

/** Illustrative line drawing of the kind of glazing on a job. */
export function GlassArt({ kind, className, caption }: { kind: ArtKind; className?: string; caption?: boolean }) {
  const shapes: Record<ArtKind, ReactNode> = {
    shopfront: <><rect x="8" y="14" width="104" height="62" /><path d="M8 24h104 M44 24v52 M80 24v52" /><rect x="83" y="34" width="26" height="42" /><path className="g" d="M14 32l16 -6 M16 46l22 -16 M50 40l18 -12" /></>,
    dgu: <><rect x="22" y="12" width="62" height="64" /><rect x="29" y="19" width="48" height="50" /><path d="M84 12l12 7v64l-12-7 M22 76l12 7h62" /><path className="g" d="M34 40l18-16 M36 54l30-26" /></>,
    sash: <><path d="M30 14h60v62H30z M30 45h60 M45 14v62 M60 14v62 M75 14v62" /><path d="M26 76h68 M52 49h6" /><path className="g" d="M33 34l8-10 M63 66l9-12" /></>,
    mirror: <><rect x="28" y="12" width="64" height="64" rx="2" /><rect x="34" y="18" width="52" height="52" /><path className="g" d="M40 52l28-28 M48 62l30-30" /></>,
    stained: <><path d="M36 76V36a24 24 0 0 1 48 0v40z M60 12v64 M36 46h48 M36 36l48 40 M84 36L36 76" /><circle cx="60" cy="36" r="9" /></>,
    tabletop: <><ellipse cx="60" cy="34" rx="46" ry="15" /><path d="M14 34v5c0 8 21 15 46 15s46-7 46-15v-5 M60 54v22 M40 78h40" /><path className="g" d="M34 36l20-10" /></>,
    balustrade: <><path d="M8 22h104 M14 28h28v44H14z M46 28h28v44H46z M78 28h28v44H78z M8 78h104" /><path className="g" d="M20 56l14-18 M52 56l14-18 M84 56l14-18" /></>,
  };
  return (
    <figure className={cx("op-art", className)}>
      <svg viewBox="0 0 120 90" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">{shapes[kind]}</svg>
      {caption && <figcaption>Illustrative drawing</figcaption>}
    </figure>
  );
}

/** A unit drawn to its own proportions with the dimensions marked. */
export function UnitDiagram({ u, size = 120 }: { u: Pick<GlassUnit, "width" | "height" | "shape" | "edge">; size?: number }) {
  const w = u.width || 600, h = u.height || 900;
  const k = Math.min(78 / w, 70 / h);
  const W = Math.max(14, w * k), H = Math.max(14, h * k), x = 56 - W / 2, y = 44 - H / 2;
  const arch = u.shape === "Arched head", rake = u.shape === "Raked";
  const path = arch ? `M${x} ${y + H}V${y + H * 0.25}Q${x + W / 2} ${y - H * 0.12} ${x + W} ${y + H * 0.25}V${y + H}Z` : rake ? `M${x} ${y + H}V${y + H * 0.28}L${x + W} ${y}V${y + H}Z` : `M${x} ${y}h${W}v${H}h${-W}Z`;
  return (
    <svg className="op-unit-svg" width={size} height={(size * 100) / 112} viewBox="0 0 112 100" aria-label={`${u.width} by ${u.height} millimetres`}>
      <path d={path} className="pane" />
      {u.edge === "25 mm bevel" && <rect x={x + 4} y={y + 4} width={Math.max(0, W - 8)} height={Math.max(0, H - 8)} className="bevel" />}
      <text x={56} y={y + H + 12} textAnchor="middle">{u.width || "?"}</text>
      <text x={x - 4} y={44} textAnchor="middle" transform={`rotate(-90 ${x - 4} 44)`}>{u.height || "?"}</text>
    </svg>
  );
}

export function SpecTable({ units }: { units: GlassUnit[] }) {
  return (
    <div className="op-units">
      {units.map((u) => (
        <div key={u.id} className="op-unit">
          <UnitDiagram u={u} size={104} />
          <div>
            <b>{u.ref}</b> <span className="op-dim">x {u.qty}</span>
            <p className="op-num">{u.width} x {u.height} mm</p>
            <p>{u.glass}, {u.thickness}</p>
            <p className="op-dim">{[u.config, u.spacer !== "None" && u.spacer + " spacer", u.edge, u.shape !== "Rectangle" && u.shape].filter(Boolean).join(" · ")}</p>
            {u.notes && <p className="op-warn-text">{u.notes}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The branded quotation as the customer would see it. */
export function QuoteSheet({ d, quote }: { d: OpsData; quote: Quote }) {
  const j = jobOf(d, quote.jobId)!;
  const c = customerOf(d, j), p = propertyOf(d, j), t = quoteTotals(quote);
  return (
    <div className="op-paper">
      <header>
        <div>
          <Logo brand={j.brand} />
          <p>Roseview, Robinhood Road, Dublin 22</p>
        </div>
        <div className="op-paper-ref">
          <b>Quotation {quote.xeroRef}</b>
          <p>{fmtDay(quote.createdAt)} · valid 30 days</p>
          <p>{quote.status === "draft" ? "Draft, not sent" : quote.status === "sent" ? "Sent to customer" : quote.status}</p>
        </div>
      </header>
      <div className="op-paper-to">
        <b>{c.name}</b>
        <p>{p.address}, {p.area}</p>
        <p>{j.title}</p>
      </div>
      <table>
        <thead><tr><th>Description</th><th>Qty</th><th>Unit</th><th>Amount</th></tr></thead>
        <tbody>
          {quote.lines.map((l, i) => (
            <tr key={i}><td>{l.desc}</td><td>{l.qty}</td><td>{money(l.unit)}</td><td>{money(Math.round(l.qty * l.unit))}</td></tr>
          ))}
        </tbody>
      </table>
      <dl>
        <div><dt>Net</dt><dd>{money(t.net)}</dd></div>
        <div><dt>VAT {(quote.vat * 100).toFixed(1)}%</dt><dd>{money(t.vat)}</dd></div>
        <div className="is-total"><dt>Total</dt><dd>{money(t.total)}</dd></div>
        <div><dt>Deposit, 50% to order</dt><dd>{money(t.deposit)}</dd></div>
        <div><dt>Balance on completion</dt><dd>{money(t.balance)}</dd></div>
      </dl>
      <footer>Illustrative demonstration pricing. Xero remains the accounting record.</footer>
    </div>
  );
}

/** Demo rendition of the mark (clock tower and blue wordmark). Not the official asset. */
export function Mark({ size = 36 }: { size?: number }) {
  return (
    <svg className="op-mark" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="10" fill="#087fad" />
      <g fill="none" stroke="#fff" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
        <path d="M20 4.5v4 M14 15l6-6.5 6 6.5 M14.5 15h11v7h-11z M16 22v13 M24 22v13 M11 35h18 M18.5 35v-5.5a1.5 1.5 0 0 1 3 0V35" />
        <circle cx="20" cy="18.5" r="2.4" />
      </g>
    </svg>
  );
}
export function Logo({ brand = "RG" }: { brand?: BrandId }) {
  return (
    <span className="op-logo">
      <Mark size={34} />
      <b>{BRANDS[brand].name}</b>
    </span>
  );
}

/* ── lists ────────────────────────────────────────────────────────────── */

export function JobRow({ d, job, onOpen, right, meta }: { d: OpsData; job: Job; onOpen: () => void; right?: ReactNode; meta?: ReactNode }) {
  return (
    <div className="op-row" role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => e.key === "Enter" && onOpen()}>
      <i className={"op-light is-" + health(d, job).light} />
      <div className="op-row-main">
        <b>{customerOf(d, job).name}</b>
        <span>{meta ?? `${job.id} · ${job.title}`}</span>
      </div>
      <div className="op-row-right">{right ?? <Rag d={d} job={job} />}</div>
    </div>
  );
}

/** A banner that says a page arrived filtered, with one way back to everything. */
/* A focus lasts as long as its page is open, so coming back later starts clean. */
const openPages: Record<string, number> = {};
export function useFocus(page: string) {
  const { ui } = useOps();
  const f = ui.focus?.page === page ? ui.focus : null;
  useEffect(() => {
    openPages[page] = (openPages[page] || 0) + 1;
    return () => {
      openPages[page]--;
      // Deferred so a remount in the same tick keeps the focus.
      setTimeout(() => { if (!openPages[page] && getState().ui.focus?.page === page) setUi({ focus: null }); }, 0);
    };
  }, [page]);
  const banner = f?.label ? (
    <div className="op-focus">
      <span>Showing: <b>{f.label}</b></span>
      <Btn size="sm" variant="ghost" onClick={() => setUi({ focus: null })}>Show everything</Btn>
    </div>
  ) : null;
  return { focus: f, banner };
}

export function Modal({ title, sub, onClose, children, width = 620, footer }: { title: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode; width?: number; footer?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return createPortal(
    <div className="op-modal" role="dialog" aria-modal="true">
      <div className="ui-scrim" onClick={onClose} />
      <div className="op-modal-box" style={{ maxWidth: width }}>
        <header>
          <div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>
          <IconBtn label="Close" onClick={onClose}><Icon d={ICON.x} /></IconBtn>
        </header>
        <div className="op-modal-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>,
    document.querySelector("[data-theme]") || document.body,
  );
}

export const Field = ({ label, children, hint, error, wide }: { label: string; children: ReactNode; hint?: string; error?: string; wide?: boolean }) => (
  <label className={cx("op-field", wide && "is-wide")}>
    <span>{label}</span>
    {children}
    {error ? <em className="op-bad-text">{error}</em> : hint ? <em>{hint}</em> : null}
  </label>
);

/* ── booking ──────────────────────────────────────────────────────────── */

export function bookingType(job: Job): VisitType {
  return job.stage === "ready" || job.stage === "install" ? "install" : "measure";
}
export function slotNeed(job: Job, type: VisitType) {
  return type === "install" ? { mins: job.visitMins, crew: job.crew, skills: job.skills } : { mins: 60, crew: 1, skills: job.skills.includes("heritage") || job.skills.includes("stained") ? job.skills : (["survey"] as Job["skills"]) };
}
/** Earliest realistic slots, so the office can answer a caller there and then. */
export function SlotPicker({ job, type, onBooked }: { job: Job; type: VisitType; onBooked?: () => void }) {
  const { data: d } = useOps();
  const need = slotNeed(job, type);
  const slots = findSlots(d, need, 4);
  const [manual, setManual] = useState<{ date: string; start: string; crew: PersonId } | null>(null);
  const book = (s: Slot) => actions.book(job.id, { type, date: s.date, start: s.start, mins: need.mins, crew: s.crew }) && onBooked?.();
  return (
    <div className="op-slots">
      <p className="op-dim">{VISIT_LABEL[type]} · {need.mins} min · {plural(need.crew, "person", "people")} · {need.skills.join(", ")}</p>
      {slots.length === 0 && <p className="op-bad-text">No qualified crew free in the next 60 days.</p>}
      {slots.map((s, i) => (
        <button key={s.date + s.start} type="button" className="op-slot" onClick={() => book(s)}>
          <b>{fmtDay(s.date)} {s.start}</b>
          <span>{s.crew.map(personName).join(" and ")}</span>
          {i === 0 && <Chip tone="ok">Earliest</Chip>}
        </button>
      ))}
      {manual ? (
        <div className="op-form is-inline">
          <Field label="Date"><input type="date" min={TODAY} value={manual.date} onChange={(e) => setManual({ ...manual, date: e.target.value })} /></Field>
          <Field label="Start"><input type="time" step={900} value={manual.start} onChange={(e) => setManual({ ...manual, start: e.target.value })} /></Field>
          <Field label="Glazier"><select value={manual.crew} onChange={(e) => setManual({ ...manual, crew: e.target.value as PersonId })}>{FIELD.map((p) => <option key={p} value={p}>{personName(p)}</option>)}</select></Field>
          <Btn variant="primary" size="sm" onClick={() => book({ date: manual.date, start: manual.start, crew: [manual.crew] })}>Book</Btn>
        </div>
      ) : (
        <Btn size="sm" variant="ghost" onClick={() => setManual({ date: slots[0]?.date || TODAY, start: slots[0]?.start || "09:00", crew: slots[0]?.crew[0] || "phil" })}>Choose another time</Btn>
      )}
    </div>
  );
}

/* ── the one next step for a job ──────────────────────────────────────── */

export interface StageStep { label: string; run: () => void; why?: string }
export function stageStep(d: OpsData, j: Job): StageStep | null {
  if (j.cancelled) return null;
  const po = currentOrder(d, j.id), spec = pendingSpec(d, j.id), q = quoteOf(d, j.id);
  const inv = (kind: "deposit" | "balance") => d.invoices.find((i) => i.jobId === j.id && i.kind === kind && i.status === "requested");
  const plan = d.plans.find((p) => p.jobId === j.id && p.status === "proposed");
  if (plan) return { label: "Review dispatch plan", run: () => goModule("schedule", { id: plan.id }) };
  if (spec) return { label: `Review measurements, revision ${spec.rev}`, run: () => goModule("measure", { id: j.id }) };
  if (j.urgency === "emergency" && j.stage === "enquiry") return { label: "Prepare dispatch plan", run: () => { actions.proposeEmergency(j.id); goModule("schedule"); } };
  switch (j.stage) {
    case "enquiry": return { label: "Book the measure-up", run: () => setUi({ drawer: { type: "job", id: j.id }, drawerTab: "visits" }) };
    case "measure": return { label: "Open measurement form", run: () => goModule("measure", { id: j.id }) };
    case "measured": return approvedSpec(d, j.id) ? (q ? null : { label: "Prepare quotation", run: () => { if (actions.prepareQuote(j.id)) goModule("quotes", { id: j.id }); } }) : { label: "Re-measure needed", run: () => setUi({ drawer: { type: "job", id: j.id }, drawerTab: "visits" }) };
    case "quoted": return q?.status === "draft" ? { label: "Review and send quotation", run: () => goModule("quotes", { id: j.id }) } : q ? { label: "Record customer acceptance", run: () => actions.acceptQuote(q.id) } : null;
    case "accepted": return inv("deposit") ? { label: `Confirm ${money(inv("deposit")!.amount)} deposit (Square)`, run: () => actions.confirmPayment(inv("deposit")!.id, "Square") } : null;
    case "deposit":
    case "production":
    case "qc": return po ? { label: po.status === "queued" ? "Start work order in the workshop" : po.status === "qc" ? "Open quality check" : "Open work order", run: () => goModule("workshop", { id: po.id }) } : null;
    case "ready": {
      const a = nextAppt(d, j.id);
      return a ? { label: a.date > TODAY ? "Demo: skip to fitting day, record arrival" : "Record glazier arrival", run: () => actions.arrive(a.id) } : { label: "Book the fitting", run: () => setUi({ drawer: { type: "job", id: j.id }, drawerTab: "visits" }) };
    }
    case "install": {
      const a = d.appointments.find((x) => x.jobId === j.id && x.status === "onsite");
      return a ? { label: "Record installation complete", run: () => actions.completeInstall(a.id, 2, "Confirmed by phone"), why: "Records two completion photos as received from the glazier." } : null;
    }
    case "balance": return inv("balance") ? { label: `Confirm ${money(inv("balance")!.amount)} balance (Square)`, run: () => actions.confirmPayment(inv("balance")!.id, "Square") } : null;
    default: return null;
  }
}

export function Timeline({ d, jobId, limit }: { d: OpsData; jobId?: string; limit?: number }) {
  const list = d.activity.filter((a) => !jobId || a.jobId === jobId).slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit || 200);
  if (!list.length) return <Empty title="Nothing recorded yet" />;
  return (
    <ol className="op-timeline">
      {list.map((a) => (
        <li key={a.id} className={"is-" + a.kind}>
          <i />
          <div>
            <p>{a.text}</p>
            <span>{a.actor}{a.kind === "automation" ? " automation" : ""} · {fmtWhen(a.at)}{!jobId && a.jobId ? ` · ${a.jobId}` : ""}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function Messages({ d, jobId }: { d: OpsData; jobId: string }) {
  const list = d.messages.filter((m) => m.jobId === jobId && m.status !== "discarded").slice().reverse();
  return (
    <div className="op-stack">
      <div className="op-btns">
        <Btn size="sm" onClick={() => actions.draftFor(jobId, "update")}>Draft update</Btn>
        <Btn size="sm" onClick={() => actions.draftFor(jobId, "reminder")}>Draft reminder</Btn>
        <Btn size="sm" onClick={() => actions.draftFor(jobId, "delay")}>Draft delay notice</Btn>
      </div>
      {!list.length && <Empty title="No messages on this job" sub="Drafts appear here for approval. Nothing is really sent." />}
      {list.map((m) => <MessageCard key={m.id} id={m.id} />)}
    </div>
  );
}
export function MessageCard({ id }: { id: string }) {
  const { data: d } = useOps();
  const m = byId(d.messages, id)!;
  const [body, setBody] = useState(m.body);
  useEffect(() => setBody(m.body), [m.body]);
  const isDraft = m.status === "draft";
  return (
    <div className={cx("op-msg", isDraft && "is-draft", m.direction === "in" && "is-in")}>
      <header>
        <b>{m.subject}</b>
        <span>{m.direction === "in" ? "From " + m.by : (m.channel === "sms" ? "Text" : "Email") + " to " + m.to} · {rel(m.at)}</span>
        {isDraft ? <Chip tone="warn">Draft</Chip> : m.status === "sent" ? <Chip tone="ok">Sent (simulated)</Chip> : null}
      </header>
      {isDraft ? <textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Message body" /> : <p>{m.body}</p>}
      {isDraft && (
        <div className="op-btns">
          <Btn size="sm" variant="primary" onClick={() => actions.sendMessage(m.id, body)}>Approve and send</Btn>
          <Btn size="sm" onClick={() => actions.editMessage(m.id, body)} disabled={body === m.body}>Save</Btn>
          <Btn size="sm" variant="ghost" onClick={() => actions.discardMessage(m.id)}>Discard</Btn>
        </div>
      )}
    </div>
  );
}

export function Toasts() {
  const { ui } = useOps();
  return (
    <div className="op-toasts" aria-live="polite">
      {ui.toasts.map((t) => <div key={t.id} className={"op-toast is-" + t.tone}>{t.text}</div>)}
    </div>
  );
}

export const OfficeSelect = ({ value, onChange, label = "Owner" }: { value: PersonId; onChange: (p: PersonId) => void; label?: string }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as PersonId)}>
    {PEOPLE.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
  </select>
);

export { closeDrawer, dateOf, timeOf, apptEnd };
