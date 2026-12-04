/* Suppliers and materials: what each job needs, what has been ordered from
   whom, when it lands, and which work it holds up. Orders are simulated. */
import { useEffect, useState } from "react";
import "../../styles/ops-office.css";
import { Btn, Chip, Empty, PageHead, SectionHead, Seg, type Tone } from "../../components/ui";
import { addWorkdays, fmtDate, fmtDay, fmtWhen, isWorkday, TODAY } from "../clock";
import {
  approvedSpec, byId, currentOrder, customerOf, health, jobOf, liveJobs, money, personName, plural, STAGE_LABEL, suppliersOf, waitingSupplier,
} from "../selectors";
import { actions, getState, goModule, openJob, useOps } from "../store";
import type { Job, OpsData, SupplierOrder } from "../types";
import { BrandTag, cx, Field, MessageCard, Modal, Rag, Sim, StageChip, Timeline, useFocus } from "../ui";

const onDay = (date: string) => fmtDay(date).replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase());

/** Where an order stands against the date the job needs it. */
function standing(s: SupplierOrder): { label: string; tone: Tone; bad: boolean } {
  if (s.status === "received") return { label: "Received", tone: "ok", bad: false };
  if (s.status === "to_order") return { label: "To raise", tone: "warn", bad: s.requiredBy < TODAY };
  if (s.expected < TODAY || s.requiredBy < TODAY) return { label: "Past due", tone: "bad", bad: true };
  if (s.expected > s.requiredBy) return { label: "Will be late", tone: "bad", bad: true };
  if (s.expected === TODAY) return { label: "Due today", tone: "warn", bad: false };
  return s.status === "confirmed" ? { label: "Confirmed", tone: "info", bad: false } : { label: "Ordered, date not confirmed", tone: "neutral", bad: false };
}

const sorted = (list: SupplierOrder[]) => [...list].sort((a, b) => Number(a.status === "received") - Number(b.status === "received") || a.expected.localeCompare(b.expected));

/** Live jobs with something still to be made or delivered. */
const needsMaterials = (d: OpsData) =>
  liveJobs(d)
    .filter((j) => !["ready", "install", "balance"].includes(j.stage) && (approvedSpec(d, j.id) || currentOrder(d, j.id) || waitingSupplier(d, j.id).length))
    .sort((a, b) => (currentOrder(d, a.id)?.due || a.nextDue).localeCompare(currentOrder(d, b.id)?.due || b.nextDue));

export default function Supply() {
  const { data: d } = useOps();
  const { focus, banner } = useFocus("supply");
  const target = () => {
    const data = getState().data;
    const id = focus?.id || focus?.ids?.[0];
    return byId(data.supplierOrders, id)?.id || (id ? sorted(suppliersOf(data, id))[0]?.id : "") || "";
  };
  const [sel, setSel] = useState(() => target() || sorted(getState().data.supplierOrders)[0]?.id || "");
  const [show, setShow] = useState("open");
  const [preview, setPreview] = useState("");
  useEffect(() => { const t = target(); if (t) setSel(t); }, [focus?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const ids = focus?.ids?.length ? new Set(focus.ids) : null;
  const orders = sorted(d.supplierOrders.filter((s) => !ids || ids.has(s.id) || ids.has(s.jobId)));
  const needs = needsMaterials(d).filter((j) => !ids || ids.has(j.id) || suppliersOf(d, j.id).some((s) => ids.has(s.id)));
  const open = orders.filter((s) => s.status !== "received");
  const late = open.filter((s) => standing(s).bad);
  const toRaise = open.filter((s) => s.status === "to_order");
  const held = new Set(d.supplierOrders.filter((s) => s.status !== "received").map((s) => s.jobId));
  const table = orders.filter((s) => show === "all" || (show === "received" ? s.status === "received" : s.status !== "received"));
  const current = byId(d.supplierOrders, sel);

  return (
    <div className="ui-page is-wide">
      <PageHead
        title="Suppliers and materials"
        sub={`${plural(open.length, "open order")} · ${late.length} past due or running late · ${toRaise.length} to raise · ${plural(held.size, "job")} waiting on a supplier part`}
        actions={<Sim>Purchase orders simulated</Sim>}
      />
      {banner}
      <Horizon d={d} orders={orders} sel={sel} onPick={setSel} />
      <div className="of-supply">
        <div className="of-panel">
          <div className="of-toolbar">
            <Seg label="Which orders" size="sm" value={show} onPick={setShow} items={[{ id: "open", label: "Open", count: open.length }, { id: "received", label: "Received", count: orders.length - open.length }, { id: "all", label: "All", count: orders.length }]} />
          </div>
          {table.length ? (
            <div className="of-table-wrap">
              <table className="op-table">
                <thead><tr><th>Order and supplier</th><th>Linked job</th><th>Required by</th><th>Expected</th><th>Status</th></tr></thead>
                <tbody>
                  {table.map((s) => {
                    const j = jobOf(d, s.jobId)!, st = standing(s);
                    return (
                      <tr key={s.id} className={cx("is-click", s.id === sel && "is-on")} tabIndex={0} aria-selected={s.id === sel} onClick={() => setSel(s.id)} onKeyDown={(e) => e.key === "Enter" && setSel(s.id)}>
                        <td><b>{s.item}</b><span className="of-sub">{s.id} · {s.supplier}</span></td>
                        <td>{customerOf(d, j).name}<span className="of-sub">{j.id}</span></td>
                        <td>{fmtDay(s.requiredBy)}</td>
                        <td>{s.status === "to_order" ? <span className="op-dim">Not ordered</span> : fmtDay(s.expected)}</td>
                        <td><Chip tone={st.tone}>{st.label}</Chip></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title={show === "received" ? "Nothing received yet" : "No open orders"} sub="A supplier order is prepared when a deposit releases a job that needs a bought-in part." />
          )}
        </div>
        <section className="of-panel of-pane" aria-label="Supplier order">
          {current ? <OrderDetail key={current.id + current.status + current.expected} order={current} onPreview={() => setPreview(current.id)} /> : <Empty title="No order selected" sub="Pick an order from the list or the delivery horizon." />}
        </section>
      </div>
      <SectionHead title="Material needs by job" meta={`${plural(needs.length, "job")} with glass still to be made or delivered`} />
      <div className="of-panel">
        {needs.length ? (
          <div className="of-table-wrap">
            <table className="op-table">
              <thead><tr><th>Job</th><th>Materials needed</th><th>Source</th><th>Needed by</th><th>Readiness</th></tr></thead>
              <tbody>{needs.map((j) => <NeedRow key={j.id} d={d} j={j} onOrder={setSel} />)}</tbody>
            </table>
          </div>
        ) : (
          <Empty title="No material needs" sub="Jobs appear once their measurements are approved." />
        )}
      </div>
      {preview && <PurchaseOrder id={preview} onClose={() => setPreview("")} />}
    </div>
  );
}

function Horizon({ d, orders, sel, onPick }: { d: OpsData; orders: SupplierOrder[]; sel: string; onPick: (id: string) => void }) {
  const days: string[] = [isWorkday(TODAY) ? TODAY : addWorkdays(TODAY, 1)];
  while (days.length < 5) days.push(addWorkdays(days[days.length - 1], 1));
  const last = days[days.length - 1];
  const due = orders.filter((s) => s.status === "ordered" || s.status === "confirmed");
  const columns: { id: string; title: string; list: SupplierOrder[]; none: string; cls?: string }[] = [
    { id: "raise", title: "To raise", list: orders.filter((s) => s.status === "to_order"), none: "Nothing to raise" },
    { id: "past", title: "Past due", list: due.filter((s) => s.expected < TODAY), none: "Nothing overdue", cls: due.some((s) => s.expected < TODAY) ? "is-late" : "" },
    ...days.map((day, i) => ({ id: day, title: fmtDay(day), list: due.filter((s) => s.expected === day || (s.expected < day && s.expected > (days[i - 1] || day))), none: "No deliveries", cls: day === TODAY ? "is-today" : "" })),
    { id: "later", title: "Later", list: due.filter((s) => s.expected > last), none: "Nothing later" },
  ];
  return (
    <div className="of-panel of-horizon" aria-label="Delivery horizon">
      {columns.map((c) => (
        <div key={c.id} className={cx("of-day", c.cls)}>
          <header>{c.title}<span>{c.list.length}</span></header>
          {!c.list.length && <p className="of-empty-day">{c.none}</p>}
          {c.list.map((s) => {
            const st = standing(s);
            return (
              <button key={s.id} type="button" className={cx("of-parcel", st.bad ? "is-bad" : s.status === "to_order" && "is-warn")} aria-pressed={s.id === sel} onClick={() => onPick(s.id)}>
                <b>{s.item}</b>
                <span>{customerOf(d, jobOf(d, s.jobId)!).name}</span>
                <span>{st.label}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function NeedRow({ d, j, onOrder }: { d: OpsData; j: Job; onOrder: (id: string) => void }) {
  const po = currentOrder(d, j.id), spec = approvedSpec(d, j.id), list = suppliersOf(d, j.id), wait = waitingSupplier(d, j.id);
  const materials = po?.materials.length ? po.materials : spec ? [...new Set(spec.units.map((u) => `${u.glass}, ${u.thickness}`))] : list.map((s) => s.item);
  const panes = po ? po.units.reduce((t, u) => t + u.qty, 0) : spec?.units.reduce((t, u) => t + u.qty, 0) || 0;
  const ready: [string, Tone] = wait.some((s) => s.status === "to_order") ? ["Order not raised", "warn"]
    : wait.length ? [wait.some((s) => standing(s).bad) ? "Held, supplier late" : "Waiting on supplier", wait.some((s) => standing(s).bad) ? "bad" : "warn"]
    : !po ? ["Not released to workshop", "neutral"]
    : po.status === "queued" ? ["Ready to make", "ok"]
    : po.status === "qc" ? ["At quality check", "info"]
    : po.status === "making" ? ["In production", "info"]
    : ["Made", "ok"];
  const required = wait[0]?.requiredBy || po?.due;
  return (
    <tr className="is-click" tabIndex={0} onClick={() => openJob(j.id, "make")} onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && openJob(j.id, "make")}>
      <td><b>{customerOf(d, j).name}</b><span className="of-sub">{j.id} · {STAGE_LABEL[j.stage]}</span></td>
      <td>{materials.join("; ") || "Awaiting sizes"}{panes > 0 && <span className="of-sub">{plural(panes, "pane")}</span>}</td>
      <td>
        {list.length ? list.map((s) => (
          <button key={s.id} type="button" className="op-link" style={{ display: "block" }} onClick={(e) => { e.stopPropagation(); onOrder(s.id); document.querySelector('[aria-label="Supplier order"]')?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }}>{s.id} · {s.status === "to_order" ? "to raise" : s.status}</button>
        )) : j.route === "supplier" ? <>Bought in<span className="of-sub">Order is prepared when the deposit releases the job</span></> : "In-house workshop"}
      </td>
      <td>{required ? fmtDay(required) : <span className="op-dim">Set on release</span>}</td>
      <td><Chip tone={ready[1]}>{ready[0]}</Chip></td>
    </tr>
  );
}

function OrderDetail({ order: s, onPreview }: { order: SupplierOrder; onPreview: () => void }) {
  const { data: d } = useOps();
  const [expected, setExpected] = useState(s.expected < TODAY ? TODAY : s.expected);
  const j = jobOf(d, s.jobId)!;
  const st = standing(s);
  const po = currentOrder(d, j.id), others = waitingSupplier(d, j.id).filter((x) => x.id !== s.id), wait = waitingSupplier(d, j.id);
  const open = s.status === "ordered" || s.status === "confirmed";
  const chase = `Chase ${s.supplier} about the ${s.item.toLowerCase()}`;
  const chasing = d.tasks.some((t) => t.status === "open" && t.title === chase);
  const drafts = d.messages.filter((m) => m.jobId === j.id && m.status === "draft");
  const unchanged = s.status === "confirmed" && expected === s.expected;
  const verdict: [string, string, string] = j.cancelled ? ["", "Job cancelled", j.cancelled]
    : wait.length ? ["is-warn", "Production is held", `Waiting on ${wait.map((x) => x.item.toLowerCase()).join(" and ")}. The work order cannot finish manufacture until it is received.`]
    : !po ? ["", "Supplier parts are in", "There is no open work order on this job."]
    : po.status === "complete" ? ["is-ok", "Made and checked", `Work order ${po.id} is complete.`]
    : ["is-ok", "Clear of supplier parts", po.status === "queued" ? `The workshop can start ${po.id}.` : po.status === "qc" ? `${po.id} can pass quality check.` : `${po.id} can finish manufacture.`];
  return (
    <>
      <div className="of-title">
        <div><h2>{s.item}</h2><p>{s.id} · {s.supplier}</p></div>
        <Chip tone={st.tone}>{st.label}</Chip>
      </div>
      <dl className="op-kv">
        <div><dt>Specification</dt><dd>{s.spec}</dd></div>
        <div><dt>Quantity and cost</dt><dd>{s.qty} · {money(s.cost)} ex VAT, illustrative</dd></div>
        <div><dt>Required by</dt><dd>{fmtDay(s.requiredBy)}</dd></div>
        <div><dt>{s.status === "received" ? "Received" : "Expected"}</dt><dd>{s.status === "received" ? fmtWhen(s.receivedAt!) : s.status === "to_order" ? "Not ordered yet" : fmtDay(s.expected)}</dd></div>
        <div><dt>Raised</dt><dd>{s.orderedAt ? fmtWhen(s.orderedAt) : "Not yet"}</dd></div>
      </dl>
      {s.status === "to_order" && (
        <div className="of-actions">
          <Btn variant="primary" onClick={onPreview}>Preview and raise</Btn>
          <span className="of-reason">A date can be confirmed and the delivery received once the order is raised.</span>
        </div>
      )}
      {open && (
        <>
          <div className="of-actions">
            <Field label="Delivery date from the supplier"><input type="date" min={TODAY} value={expected} onChange={(e) => setExpected(e.target.value)} /></Field>
            <Btn disabled={!expected || unchanged} onClick={() => actions.confirmOrder(s.id, expected)}>Confirm date</Btn>
          </div>
          <p className={expected > s.requiredBy ? "op-warn-text" : "of-reason"}>
            {expected > s.requiredBy ? `That is after the required date of ${onDay(s.requiredBy)}, so the job will be marked blocked.` : unchanged ? "This date is already confirmed. Change it to confirm a new one." : "Inside the required date."}
          </p>
          <div className="of-actions">
            <Btn variant="primary" onClick={() => actions.receiveOrder(s.id)}>Mark received</Btn>
            <Btn onClick={onPreview}>View purchase order</Btn>
            {st.bad && <Btn variant="ghost" disabled={chasing} onClick={() => actions.addTask({ title: chase, ownerId: j.ownerId, due: `${TODAY}T12:00`, jobId: j.id })}>{chasing ? "Chase task open" : "Add chase task"}</Btn>}
            {st.bad && <Btn variant="ghost" onClick={() => actions.draftFor(j.id, "delay")}>Draft delay notice</Btn>}
          </div>
        </>
      )}
      {s.status === "received" && <div className="of-actions"><Btn onClick={onPreview}>View purchase order</Btn></div>}
      <h3 className="of-h">Dependent job</h3>
      <div className="of-action">
        <div><b>{customerOf(d, j).name}</b>{j.id} · {j.title} · owner {personName(j.ownerId)}</div>
        <Btn size="sm" onClick={() => openJob(j.id, "make")}>Open job</Btn>
      </div>
      <div className="of-chips"><StageChip job={j} /><Rag d={d} job={j} detail={health(d, j).light !== "green"} /><BrandTag brand={j.brand} /></div>
      <div className={cx("op-callout", verdict[0])}>
        <div>
          <b>{verdict[1]}</b>
          <p>{verdict[2]}</p>
          {others.length > 0 && <p>Also outstanding: {others.map((x) => `${x.item} (${x.id})`).join(", ")}.</p>}
          {j.blocked && <p className="op-bad-text">Job blocked: {j.blocked}</p>}
          {!j.cancelled && j.stage !== "complete" && <p className="op-dim">Next: {j.nextAction}, due {onDay(j.nextDue)}.</p>}
        </div>
        {po && <Btn size="sm" onClick={() => goModule("workshop", { id: po.id })}>Open work order</Btn>}
      </div>
      {drafts.map((m) => <MessageCard key={m.id} id={m.id} />)}
      <h3 className="of-h">Recent history on this job</h3>
      <Timeline d={d} jobId={j.id} limit={4} />
    </>
  );
}

function PurchaseOrder({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: d } = useOps();
  const s = byId(d.supplierOrders, id)!;
  const j = jobOf(d, s.jobId)!;
  const raise = () => { if (actions.raiseOrder(s.id)) onClose(); };
  return (
    <Modal
      title="Purchase order preview"
      sub="Simulated. Nothing is sent to the supplier."
      onClose={onClose}
      width={640}
      footer={<>
        <Btn variant="ghost" onClick={onClose}>Close</Btn>
        {s.status === "to_order" && <Btn variant="primary" onClick={raise}>Raise order (simulated)</Btn>}
      </>}
    >
      <div className="op-paper">
        <header>
          <div><b>Rathmines Glass</b><p>Roseview, Robinhood Road, Dublin 22</p></div>
          <div className="op-paper-ref"><b>Purchase order PO-{s.id.replace(/^SO-/, "")}</b><p>{s.orderedAt ? `Raised ${fmtDate(s.orderedAt)}` : "Draft, not raised"}</p><p>Job reference {j.id}</p></div>
        </header>
        <div className="op-paper-to"><b>{s.supplier}</b><p>Required at the Dublin 22 workshop by {fmtDate(s.requiredBy)}</p></div>
        <table>
          <thead><tr><th>Item and specification</th><th>Qty</th><th>Cost ex VAT</th></tr></thead>
          <tbody><tr><td>{s.item}<br />{s.spec}</td><td>{s.qty}</td><td>{money(s.cost)}</td></tr></tbody>
        </table>
        <footer>Illustrative supplier and pricing for demonstration. Please confirm the delivery date on receipt.</footer>
      </div>
    </Modal>
  );
}
