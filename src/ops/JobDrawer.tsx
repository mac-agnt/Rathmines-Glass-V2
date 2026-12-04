/* The one job workspace (and customer view), openable from anywhere. */
import { useState } from "react";
import { Btn, Chip, Drawer, Empty, Tabs } from "../components/ui";
import { fmtDay, fmtWhen, TODAY } from "./clock";
import { BRANDS } from "./fixtures";
import { actions, closeDrawer, goModule, openCustomer, openJob, setUi, useOps } from "./store";
import {
  apptEnd, apptsOf, byId, customerOf, depositPaid, invoicesOf, jobOf, jobValue, latestMeasurement, measurementsOf, money, outstanding,
  paidTotal, paymentsOf, personName, plural, propertyOf, quoteOf, quoteTotals, STAGES, stageAge, stageIndex, suppliersOf, VISIT_LABEL, workOrders,
} from "./selectors";
import {
  BrandTag, bookingType, cx, Field, GlassArt, JobRow, Messages, OfficeSelect, QuoteSheet, Rag, Sim, SlotPicker, SpecTable, StageChip, stageStep, Timeline,
} from "./ui";
import type { Job, OpsData } from "./types";

const TABS = [
  { id: "overview", label: "Overview" }, { id: "specs", label: "Measurements" }, { id: "money", label: "Quote and payments" },
  { id: "make", label: "Manufacturing" }, { id: "visits", label: "Appointments" }, { id: "comms", label: "Messages" }, { id: "history", label: "Tasks and history" },
];

export default function OpsDrawer() {
  const { data: d, ui } = useOps();
  if (!ui.drawer) return null;
  if (ui.drawer.type === "customer") return <CustomerSheet id={ui.drawer.id} />;
  const j = jobOf(d, ui.drawer.id);
  if (!j) return null;
  const c = customerOf(d, j), step = stageStep(d, j);
  return (
    <Drawer open onClose={closeDrawer} width={860} title={c.name} sub={`${j.id} · ${j.title}`}>
      <div className="op-job">
        <div className="op-btns">
          <StageChip job={j} />
          <Rag d={d} job={j} />
          <BrandTag brand={j.brand} />
          {j.urgency === "emergency" && <Chip tone="bad">Emergency</Chip>}
        </div>
        <ol className="op-steps" aria-label="Job lifecycle">
          {STAGES.map((s, i) => <li key={s.id} className={cx(i < stageIndex(j.stage) && "is-done", s.id === j.stage && "is-now")} title={j.at[s.id] ? fmtWhen(j.at[s.id]!) : undefined}><i />{s.short}</li>)}
        </ol>
        <div className={cx("op-callout", j.blocked && "is-bad")}>
          <div>
            <b>{j.cancelled ? "Cancelled" : j.nextAction}</b>
            <p>{j.cancelled || (j.stage === "complete" ? `Completed ${fmtDay(j.at.complete!)}` : `${personName(j.ownerId)} · due ${fmtWhen(j.nextDue)} · ${plural(stageAge(j), "day")} in this stage`)}</p>
            {j.blocked && <p>{j.blocked}</p>}
            {step?.why && <p className="op-dim">{step.why}</p>}
          </div>
          {step && <Btn variant="primary" onClick={step.run}>{step.label}</Btn>}
        </div>
        <Tabs label="Job sections" items={TABS} value={ui.drawerTab} onPick={(t) => setUi({ drawerTab: t })} />
        {ui.drawerTab === "overview" && <Overview d={d} j={j} />}
        {ui.drawerTab === "specs" && <Specs d={d} j={j} />}
        {ui.drawerTab === "money" && <Money d={d} j={j} />}
        {ui.drawerTab === "make" && <Make d={d} j={j} />}
        {ui.drawerTab === "visits" && <Visits d={d} j={j} />}
        {ui.drawerTab === "comms" && <Messages d={d} jobId={j.id} />}
        {ui.drawerTab === "history" && <History d={d} j={j} />}
      </div>
    </Drawer>
  );
}

function Overview({ d, j }: { d: OpsData; j: Job }) {
  const c = customerOf(d, j), p = propertyOf(d, j);
  const [next, setNext] = useState(j.nextAction);
  const [due, setDue] = useState(j.nextDue);
  const [issue, setIssue] = useState("");
  const [cancel, setCancel] = useState<string | null>(null);
  return (
    <div className="op-stack">
      <div className="op-job-top">
        <GlassArt kind={j.art} caption />
        <dl className="op-kv">
          <div><dt>Customer</dt><dd><button type="button" className="op-link" onClick={() => openCustomer(c.id)}>{c.name}</button></dd></div>
          <div><dt>Contact</dt><dd>{c.contact}<br />{c.phone}</dd></div>
          <div><dt>Property</dt><dd>{p.address}<br />{p.area}</dd></div>
          <div><dt>Access</dt><dd>{p.access || "No notes"}</dd></div>
          <div><dt>Brand and service</dt><dd>{BRANDS[j.brand].name}<br />{j.service}</dd></div>
          <div><dt>Value inc VAT</dt><dd>{money(jobValue(d, j))}{!quoteOf(d, j.id) && " estimate"}</dd></div>
          <div><dt>Paid</dt><dd>{money(paidTotal(d, j.id))}</dd></div>
          <div><dt>Outstanding</dt><dd>{money(outstanding(d, j))}</dd></div>
        </dl>
      </div>
      <p className="op-body">{j.description}</p>
      {j.missing.map((m) => (
        <div key={m} className="op-callout is-warn"><div><b>Missing: {m}</b></div><Btn size="sm" onClick={() => actions.resolveMissing(j.id, m)}>Mark received</Btn></div>
      ))}
      {j.blocked && !/Remake/.test(j.blocked) && <Btn size="sm" onClick={() => actions.unblock(j.id, "Resume the job")}>Clear blocker</Btn>}
      {!j.cancelled && j.stage !== "complete" && (
        <div className="op-section">
          <h4>Ownership and next action</h4>
          <div className="op-form">
            <Field label="Owner"><OfficeSelect value={j.ownerId} onChange={(o) => actions.assignOwner(j.id, o)} /></Field>
            <Field label="Deadline"><input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
            <Field label="Next action" wide><input value={next} onChange={(e) => setNext(e.target.value)} /></Field>
          </div>
          <div className="op-btns" style={{ marginTop: 10 }}>
            <Btn size="sm" onClick={() => actions.setNextAction(j.id, next, due)} disabled={next === j.nextAction && due === j.nextDue}>Save next action</Btn>
          </div>
        </div>
      )}
      <div className="op-section">
        <h4>Equipment and crew</h4>
        <p className="op-body">{j.equipment.join(", ") || "None listed"}. {plural(j.crew, "person", "people")}, about {j.visitMins} minutes on site.{j.glaziers.length ? ` Assigned: ${j.glaziers.map(personName).join(", ")}.` : " No glazier assigned yet."}</p>
      </div>
      {!j.cancelled && j.stage !== "complete" && (
        <div className="op-section">
          <h4>Exceptions</h4>
          <div className="op-form is-inline">
            <Field label="Report a problem"><input value={issue} onChange={(e) => setIssue(e.target.value)} placeholder="What went wrong" /></Field>
            <Btn size="sm" onClick={() => { if (actions.reportIssue(j.id, issue)) setIssue(""); }} disabled={!issue.trim()}>Raise</Btn>
            {j.urgency === "emergency" && <Btn size="sm" onClick={() => { actions.proposeEmergency(j.id); goModule("schedule"); }}>Re-plan dispatch</Btn>}
            {cancel === null ? <Btn size="sm" variant="ghost" onClick={() => setCancel("")}>Cancel job</Btn> : (
              <>
                <Field label="Why cancelled"><input autoFocus value={cancel} onChange={(e) => setCancel(e.target.value)} /></Field>
                <Btn size="sm" variant="danger" disabled={!cancel.trim()} onClick={() => actions.cancelJob(j.id, cancel)}>Confirm cancellation</Btn>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Specs({ d, j }: { d: OpsData; j: Job }) {
  const list = measurementsOf(d, j.id);
  const [open, setOpen] = useState(latestMeasurement(d, j.id)?.id || "");
  const [reason, setReason] = useState("");
  const [wrong, setWrong] = useState<{ unitId: string; dimension: "width" | "height"; found: number; note: string } | null>(null);
  const approved = list.find((m) => m.status === "approved");
  if (!list.length) return <Empty title="No measurements yet" sub="The glazier submits them from site, or the office can enter them." action={<Btn variant="primary" onClick={() => goModule("measure", { id: j.id })}>Open measurement form</Btn>} />;
  const m = byId(list, open) || list[0];
  return (
    <div className="op-stack">
      <div className="op-btns">
        {list.map((r) => <Btn key={r.id} size="sm" on={r.id === m.id} onClick={() => setOpen(r.id)}>Revision {r.rev} · {r.status}</Btn>)}
        <Btn size="sm" variant="dashed" onClick={() => goModule("measure", { id: j.id })}>New revision</Btn>
      </div>
      <p className="op-dim">Taken by {personName(m.by)} {fmtWhen(m.at)}. {m.photos} photo{m.photos === 1 ? "" : "s"} attached (simulated).{m.reviewedBy ? ` Reviewed by ${personName(m.reviewedBy)}.` : ""}{m.reason ? ` Sent back: ${m.reason}` : ""}</p>
      {m.status === "submitted" && approved && <div className="op-callout is-warn"><div><b>Revision {approved.rev} is still the manufacturing specification.</b><p>This revision does nothing until someone approves it.</p></div></div>}
      <SpecTable units={m.units} />
      {m.installNotes && <p className="op-body">{m.installNotes}</p>}
      {m.status === "submitted" && (
        <div className="op-form is-inline">
          <Btn variant="primary" onClick={() => actions.approveSpec(m.id)}>Approve revision {m.rev}</Btn>
          <Field label="Or send back"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What to check" /></Field>
          <Btn onClick={() => actions.rejectSpec(m.id, reason)} disabled={!reason.trim()}>Send back</Btn>
        </div>
      )}
      {approved && stageIndex(j.stage) >= stageIndex("deposit") && j.stage !== "complete" && (
        wrong === null ? <div><Btn variant="danger" size="sm" onClick={() => setWrong({ unitId: approved.units[0].id, dimension: "width", found: 0, note: "" })}>Report incorrect measurement</Btn></div> : (
          <div className="op-section">
            <h4>Incorrect measurement</h4>
            <div className="op-form">
              <Field label="Unit"><select value={wrong.unitId} onChange={(e) => setWrong({ ...wrong, unitId: e.target.value })}>{approved.units.map((u) => <option key={u.id} value={u.id}>{u.ref} ({u.width} x {u.height})</option>)}</select></Field>
              <Field label="Wrong dimension"><select value={wrong.dimension} onChange={(e) => setWrong({ ...wrong, dimension: e.target.value as "width" })}><option value="width">Width</option><option value="height">Height</option></select></Field>
              <Field label="Correct size, mm"><input type="number" inputMode="numeric" value={wrong.found || ""} onChange={(e) => setWrong({ ...wrong, found: +e.target.value })} /></Field>
              <Field label="What happened"><input value={wrong.note} onChange={(e) => setWrong({ ...wrong, note: e.target.value })} /></Field>
            </div>
            <div className="op-btns" style={{ marginTop: 10 }}>
              <Btn variant="danger" onClick={() => { if (actions.reportIncorrect(j.id, { ...wrong, by: j.glaziers[0] || "mark" })) setWrong(null); }}>Create remake</Btn>
              <Btn variant="ghost" onClick={() => setWrong(null)}>Cancel</Btn>
            </div>
          </div>
        )
      )}
    </div>
  );
}

function Money({ d, j }: { d: OpsData; j: Job }) {
  const q = quoteOf(d, j.id);
  const invs = invoicesOf(d, j.id);
  const [why, setWhy] = useState("");
  return (
    <div className="op-stack">
      <div className="op-btns"><Sim>Xero and Square simulated</Sim>{q && <Btn size="sm" onClick={() => goModule("quotes", { id: j.id })}>Open in Quotations</Btn>}</div>
      {!q && <Empty title="No quotation yet" sub={j.at.measured ? "Prepare it from the approved measurements." : "It needs approved measurements first."} action={<Btn variant="primary" onClick={() => actions.prepareQuote(j.id)}>Prepare quotation</Btn>} />}
      {invs.length > 0 && (
        <table className="op-table">
          <thead><tr><th>Invoice</th><th>Type</th><th>Amount</th><th>Status</th><th /></tr></thead>
          <tbody>{invs.map((i) => (
            <tr key={i.id}>
              <td><b>{i.xeroRef}</b></td><td>{i.kind === "deposit" ? "50% deposit" : "Balance"}</td><td>{money(i.amount)}</td>
              <td>{i.status === "paid" ? <Chip tone="ok">Paid {fmtDay(i.paidAt!)}</Chip> : <Chip tone="warn">Requested, due {fmtDay(i.due)}</Chip>}</td>
              <td>{i.status === "requested" && <div className="op-btns"><Btn size="sm" variant="primary" onClick={() => actions.confirmPayment(i.id, "Square")}>Square paid</Btn><Btn size="sm" onClick={() => actions.confirmPayment(i.id, "Bank transfer")}>Bank paid</Btn></div>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      {paymentsOf(d, j.id).length > 0 && <p className="op-dim">Payments: {paymentsOf(d, j.id).map((p) => `${money(p.amount)} by ${p.method} ${fmtDay(p.at)}`).join("; ")}.</p>}
      {j.urgency === "emergency" && !depositPaid(d, j.id) && !j.releaseException && (
        <div className="op-form is-inline">
          <Field label="Emergency release without deposit"><input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Reason for the record" /></Field>
          <Btn onClick={() => actions.approveEmergencyRelease(j.id, why)} disabled={!why.trim()}>Approve exception</Btn>
        </div>
      )}
      {j.releaseException && <div className="op-callout is-warn"><div><b>Released without deposit</b><p>{personName(j.releaseException.by)}: {j.releaseException.reason}</p></div></div>}
      {q && <QuoteSheet d={d} quote={q} />}
      {q && <p className="op-dim">Total {money(quoteTotals(q).total)}, deposit {money(quoteTotals(q).deposit)}.</p>}
    </div>
  );
}

function Make({ d, j }: { d: OpsData; j: Job }) {
  const orders = workOrders(d, j.id), sup = suppliersOf(d, j.id);
  if (!orders.length && !sup.length) return <Empty title="Not released to the workshop" sub="A confirmed deposit releases the work order. Emergency work needs a recorded exception." />;
  return (
    <div className="op-stack">
      {orders.map((o) => (
        <div key={o.id} className="op-callout">
          <div>
            <b>{o.id} · {o.status === "rejected" ? "Rejected" : o.status === "qc" ? "At quality check" : o.status === "making" ? "In production" : o.status === "queued" ? "Queued" : "Complete"}</b>
            <p>Specification revision {o.specRev} · due {fmtDay(o.due)}{o.remakeOf ? ` · remake of ${o.remakeOf}` : ""}</p>
            <p>{o.units.map((u) => `${u.label} ${u.size} x${u.qty}${u.done ? " (made)" : ""}${u.rejected ? " (rejected)" : ""}`).join("; ")}</p>
            {o.reason && <p className="op-bad-text">{o.reason}</p>}
          </div>
          <Btn size="sm" onClick={() => goModule("workshop", { id: o.id })}>Open</Btn>
        </div>
      ))}
      {sup.map((s) => (
        <div key={s.id} className="op-callout">
          <div><b>{s.item}</b><p>{s.supplier} · {s.status.replace("_", " ")} · expected {fmtDay(s.expected)}</p></div>
          <Btn size="sm" onClick={() => goModule("supply", { id: s.id })}>Open order</Btn>
        </div>
      ))}
      {j.remakeCost ? <p className="op-warn-text">Illustrative remake cost on this job: {money(j.remakeCost)}.</p> : null}
    </div>
  );
}

function Visits({ d, j }: { d: OpsData; j: Job }) {
  const list = apptsOf(d, j.id);
  return (
    <div className="op-stack">
      {list.map((a) => (
        <div key={a.id} className="op-callout">
          <div><b>{VISIT_LABEL[a.type]} · {fmtDay(a.date)} {a.start} to {apptEnd(a)}</b><p>{a.crew.map(personName).join(" and ")} · {a.status}{a.note ? " · " + a.note : ""}</p></div>
          {a.status === "booked" && <div className="op-btns"><Btn size="sm" onClick={() => goModule("schedule", { id: a.id })}>Move</Btn><Btn size="sm" variant="ghost" onClick={() => actions.cancelAppointment(a.id)}>Cancel</Btn></div>}
        </div>
      ))}
      {!list.length && <p className="op-dim">No appointments yet.</p>}
      {!j.cancelled && ["enquiry", "measure", "measured", "ready"].includes(j.stage) && (
        <div className="op-section"><h4>{list.some((a) => a.type === bookingType(j) && a.status === "booked") ? "Rebook, replaces the booked visit" : "Earliest available"}</h4><SlotPicker job={j} type={bookingType(j)} /></div>
      )}
      {!["enquiry", "measure", "measured", "ready"].includes(j.stage) && j.stage !== "complete" && <p className="op-dim">Fitting can be booked once the quality check passes.</p>}
    </div>
  );
}

function History({ d, j }: { d: OpsData; j: Job }) {
  const [note, setNote] = useState("");
  const [title, setTitle] = useState("");
  const tasks = d.tasks.filter((t) => t.jobId === j.id);
  return (
    <div className="op-stack">
      <div className="op-section">
        <h4>Tasks</h4>
        {tasks.map((t) => (
          <label key={t.id} className="op-task"><input type="checkbox" checked={t.status === "done"} onChange={() => actions.toggleTask(t.id)} /><span className={cx(t.status === "done" && "is-done")}>{t.title}</span><em>{personName(t.ownerId)} · {fmtWhen(t.due)}</em></label>
        ))}
        <div className="op-form is-inline" style={{ marginTop: 8 }}>
          <Field label="New task"><input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Btn size="sm" disabled={!title.trim()} onClick={() => { if (actions.addTask({ title, ownerId: j.ownerId, due: `${TODAY}T17:00`, jobId: j.id })) setTitle(""); }}>Add</Btn>
        </div>
      </div>
      <div className="op-form is-inline">
        <Field label="Note on the record"><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Btn size="sm" disabled={!note.trim()} onClick={() => { if (actions.addNote(j.id, note)) setNote(""); }}>Add note</Btn>
      </div>
      <Timeline d={d} jobId={j.id} />
    </div>
  );
}

function CustomerSheet({ id }: { id: string }) {
  const { data: d } = useOps();
  const c = byId(d.customers, id);
  if (!c) return null;
  const jobs = d.jobs.filter((j) => j.customerId === id);
  const props = d.properties.filter((p) => p.customerId === id);
  const enquiries = d.enquiries.filter((e) => e.customerId === id);
  const msgs = d.messages.filter((m) => m.customerId === id && m.status !== "discarded");
  const pays = d.payments.filter((p) => jobs.some((j) => j.id === p.jobId));
  const brands = [...new Set(jobs.map((j) => j.brand))];
  return (
    <Drawer open onClose={closeDrawer} width={760} title={c.name} sub={`${c.type} · ${c.phone}${c.email ? " · " + c.email : ""}`}>
      <div className="op-job">
        <div className="op-btns">{brands.map((b) => <BrandTag key={b} brand={b} />)}<Chip>One record across brands</Chip></div>
        <dl className="op-kv">
          <div><dt>Jobs</dt><dd>{jobs.length}</dd></div>
          <div><dt>Paid to date</dt><dd>{money(pays.reduce((t, p) => t + p.amount, 0))}</dd></div>
          <div><dt>Outstanding</dt><dd>{money(jobs.reduce((t, j) => t + (j.stage === "complete" || j.cancelled ? 0 : outstanding(d, j)), 0))}</dd></div>
          <div><dt>Open actions</dt><dd>{d.tasks.filter((t) => t.status === "open" && jobs.some((j) => j.id === t.jobId)).length}</dd></div>
        </dl>
        <div className="op-section"><h4>Properties</h4>{props.map((p) => <p key={p.id} className="op-body">{p.address}, {p.area}{p.access ? ". " + p.access : ""}</p>)}</div>
        <div className="op-section"><h4>Jobs and quotations</h4><div className="op-list">{jobs.map((j) => <JobRow key={j.id} d={d} job={j} onOpen={() => openJob(j.id)} meta={`${j.id} · ${j.title} · ${money(jobValue(d, j))}`} />)}</div></div>
        <div className="op-section"><h4>Enquiries and communications</h4>
          {!enquiries.length && !msgs.length && <p className="op-dim">Nothing recorded.</p>}
          {enquiries.map((e) => <p key={e.id} className="op-body">{fmtWhen(e.at)} · {e.channel} · {e.subject}</p>)}
          {msgs.map((m) => <p key={m.id} className="op-body">{fmtWhen(m.at)} · {m.direction === "in" ? "Received" : m.status === "draft" ? "Draft" : "Sent (simulated)"} · {m.subject}</p>)}
        </div>
        <div className="op-section"><h4>Payments</h4>{pays.length ? pays.map((p) => <p key={p.id} className="op-body">{fmtDay(p.at)} · {money(p.amount)} · {p.method} · {p.jobId}</p>) : <p className="op-dim">None yet.</p>}</div>
      </div>
    </Drawer>
  );
}
