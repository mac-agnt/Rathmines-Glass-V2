/* Manufacturing: the office view of the Dublin 22 floor. A load planner, a dense
   board of work orders and one large sheet per order. */
import { useEffect, useState } from "react";
import "../../styles/ops-plan.css";
import { Btn, Chip, Empty, PageHead, SectionHead, Seg } from "../../components/ui";
import { dayInText, addWorkdays, daysBetween, fmtDate, fmtDay, fmtWhen, TODAY } from "../clock";
import { actions, getState, goModule, openJob, useOps } from "../store";
import {
  absent, byId, currentOrder, customerOf, depositPaid, jobOf, money, nextAppt, pendingSpec, personName, plural, STAGE_LABEL,
  suppliersOf, waitingSupplier,
} from "../selectors";
import { BrandTag, cx, Field, Modal, Rag, Sim, UnitDiagram, useFocus } from "../ui";
import type { Job, OpsData, PersonId, ProductionOrder } from "../types";

/* Illustrative planning assumption, not a measured rate. */
const UNITS_PER_PERSON_DAY = 5;
const BENCH: PersonId[] = ["mark", "liam"];

const STATUS = { queued: "Queued", making: "Being made", qc: "Quality check", complete: "Passed", rejected: "Rejected" } as const;
type Filter = "all" | "in-house" | "supplier" | "remake";

const units = (p: ProductionOrder) => p.units.reduce((t, u) => t + u.qty, 0);
const toMake = (p: ProductionOrder) => (p.status === "queued" || p.status === "making" ? p.units.reduce((t, u) => t + (u.done ? 0 : u.qty), 0) : 0);
const isOpen = (p: ProductionOrder) => p.status === "queued" || p.status === "making" || p.status === "qc";
const late = (p: ProductionOrder) => isOpen(p) && p.due < TODAY;
const dueText = (p: ProductionOrder) => {
  if (late(p)) return `${plural(daysBetween(p.due), "day")} late`;
  return `Due ${fmtDay(p.due).replace("Today", "today").replace("Tomorrow", "tomorrow")}`;
};

/* Reasons an action cannot run yet. An empty string means it can. */
function startBlock(d: OpsData, p: ProductionOrder, j: Job) {
  const pending = pendingSpec(d, j.id);
  if (p.remakeOf && pending) return `Revision ${pending.rev} needs office approval first`;
  if (!depositPaid(d, j.id) && !j.releaseException && !p.remakeOf) return "The deposit is not confirmed";
  return "";
}
function finishBlock(d: OpsData, p: ProductionOrder) {
  const left = p.units.filter((u) => !u.done).length;
  if (left) return `${plural(left, "line")} still to be marked made`;
  const wait = waitingSupplier(d, p.jobId)[0];
  return wait ? `Waiting on the ${wait.item.toLowerCase()} from the supplier` : "";
}
function passBlock(d: OpsData, p: ProductionOrder) {
  const failed = p.checks.filter((c) => c.ok === false).length;
  if (failed) return `${plural(failed, "check")} failed. Reject the affected unit`;
  const left = p.checks.filter((c) => c.ok !== true).length;
  if (left) return `${plural(left, "check")} still to record`;
  const wait = waitingSupplier(d, p.jobId)[0];
  return wait ? `Waiting on the ${wait.item.toLowerCase()} from the supplier` : "";
}

export default function Workshop() {
  const { data: d } = useOps();
  const { focus, banner } = useFocus("workshop");
  const [filter, setFilter] = useState<Filter>("all");
  const [day, setDay] = useState<string | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);

  useEffect(() => {
    if (!focus?.id) return;
    const s = getState().data;
    const o = byId(s.production, focus.id) || currentOrder(s, focus.id) || [...s.production].reverse().find((p) => p.jobId === focus.id);
    if (o) setSheet(o.id);
  }, [focus?.seq]);

  const all = d.production.filter((p) => !jobOf(d, p.jobId)?.cancelled);
  const open = all.filter(isOpen).sort((a, b) => a.due.localeCompare(b.due));
  const overdue = open.filter(late);
  const ids = focus?.ids;
  const show = (p: ProductionOrder) => {
    const j = jobOf(d, p.jobId)!;
    if (ids && !ids.includes(p.jobId) && !ids.includes(p.id)) return false;
    if (filter === "remake" && !p.remakeOf) return false;
    if (filter === "in-house" && j.route !== "in-house") return false;
    if (filter === "supplier" && j.route !== "supplier" && !suppliersOf(d, j.id).length) return false;
    if (day) return isOpen(p) && (day === "late" ? p.due < TODAY : p.due === day);
    return true;
  };

  const ready = all.filter((p) => p.status === "complete" && jobOf(d, p.jobId)?.stage === "ready" && currentOrder(d, p.jobId)?.id === p.id);
  const lanes: { id: string; title: string; list: ProductionOrder[]; empty: string }[] = [
    { id: "queued", title: "Queued", list: open.filter((p) => p.status === "queued" && show(p)), empty: "Nothing waiting to start" },
    { id: "making", title: "Being made", list: open.filter((p) => p.status === "making" && show(p)), empty: "Nothing on the benches" },
    { id: "qc", title: "Quality check", list: open.filter((p) => p.status === "qc" && show(p)), empty: "Nothing to check" },
    { id: "ready", title: "Ready for fitting", list: ready.filter(show), empty: "Nothing on the rack" },
  ];
  const left = open.reduce((t, p) => t + toMake(p), 0);
  const next = [...open].sort((a, b) => Number(b.status === "qc") - Number(a.status === "qc") || a.due.localeCompare(b.due))[0];

  return (
    <div className="ui-page is-wide wsh">
      <PageHead
        title="Workshop"
        sub={`${plural(open.length, "work order")} open, ${plural(left, "unit")} still to make, ${overdue.length ? plural(overdue.length, "order") + " past due" : "none past due"}. Dublin 22 floor, seen from the office.`}
        actions={<Btn variant="primary" disabled={!next} title={next ? undefined : "No open work orders"} onClick={() => next && setSheet(next.id)}>{next ? `Open next sheet, ${next.id}` : "Open next sheet"}</Btn>}
      >
        <Seg label="Filter work orders" value={filter} onPick={(v) => setFilter(v as Filter)} items={[
          { id: "all", label: "All work", count: open.length },
          { id: "in-house", label: "In house", count: open.filter((p) => jobOf(d, p.jobId)!.route === "in-house").length },
          { id: "supplier", label: "External parts", count: open.filter((p) => jobOf(d, p.jobId)!.route === "supplier" || suppliersOf(d, p.jobId).length).length },
          { id: "remake", label: "Remakes", count: open.filter((p) => p.remakeOf).length },
        ]} />
        {day && <Btn size="sm" variant="ghost" onClick={() => setDay(null)}>Showing {day === "late" ? "past due" : "due " + fmtDate(day)}. Show every date</Btn>}
      </PageHead>
      {banner}

      <Planner d={d} open={open} day={day} onDay={setDay} />

      <div className="wsh-board">
        {lanes.map((lane) => (
          <section key={lane.id} className={"wsh-lane is-" + lane.id} aria-label={lane.title}>
            <header><h3>{lane.title}</h3><span>{plural(lane.list.length, "order")} · {plural(lane.list.reduce((t, p) => t + units(p), 0), "unit")}</span></header>
            {!lane.list.length && <p className="wsh-none">{day || ids || filter !== "all" ? "Nothing matches this filter" : lane.empty}</p>}
            {lane.list.map((p) => <Ticket key={p.id} d={d} p={p} onOpen={() => setSheet(p.id)} />)}
          </section>
        ))}
      </div>

      <Held d={d} />
      <Remakes d={d} onOpen={setSheet} />
      <Register d={d} list={all.filter(show)} onOpen={setSheet} />

      {sheet && byId(d.production, sheet) && <Sheet key={sheet} d={d} p={byId(d.production, sheet)!} onClose={() => setSheet(null)} onOpen={setSheet} />}
    </div>
  );
}

/* ── load planner ─────────────────────────────────────────────────────── */

function Planner({ d, open, day, onDay }: { d: OpsData; open: ProductionOrder[]; day: string | null; onDay: (x: string | null) => void }) {
  const days = [TODAY, ...Array.from({ length: 7 }, (_, i) => addWorkdays(TODAY, i + 1))];
  const overdue = open.filter(late);
  const cols = days.map((x) => {
    const due = open.filter((p) => p.due === x);
    const on = BENCH.filter((b) => !absent(d, b, x));
    return {
      id: x, label: x === TODAY ? "Today" : fmtDate(x), due, load: due.reduce((t, p) => t + toMake(p), 0), cap: on.length * UNITS_PER_PERSON_DAY,
      away: BENCH.filter((b) => absent(d, b, x)).map((b) => `${personName(b)}: ${absent(d, b, x)!.label}`),
      parts: d.supplierOrders.filter((s) => s.status !== "received" && s.expected === x && !jobOf(d, s.jobId)?.cancelled),
    };
  });
  if (overdue.length) cols.unshift({ id: "late", label: "Past due", due: overdue, load: overdue.reduce((t, p) => t + toMake(p), 0), cap: 0, away: [], parts: [] });
  const max = Math.max(1, ...cols.map((c) => Math.max(c.load, c.cap)));
  return (
    <section className="wsh-planner" aria-label="Capacity planner">
      <header>
        <h3>Load by due date</h3>
        <span>Units still to make against bench capacity. Assumes {UNITS_PER_PERSON_DAY} units per person per day, an illustrative figure.</span>
      </header>
      <div className="wsh-days">
        {cols.map((c) => (
          <button key={c.id} type="button" aria-pressed={day === c.id} onClick={() => onDay(day === c.id ? null : c.id)} className={cx(c.id === "late" && "is-late", c.cap > 0 && c.load > c.cap && "is-over")}
            title={c.due.map((p) => `${p.id} ${customerOf(d, jobOf(d, p.jobId)!).name}`).join(", ") || "Nothing due"}>
            <span className="wsh-col" aria-hidden="true">
              {c.cap > 0 && <i className="cap" style={{ bottom: (c.cap / max) * 100 + "%" }} />}
              <i className="load" style={{ height: (c.load / max) * 100 + "%" }} />
            </span>
            <b>{c.label}</b>
            <em>{c.id === "late" ? plural(c.load, "unit") : `${c.load} of ${c.cap} units`}</em>
            <small>{c.due.length ? c.due.map((p) => p.id.replace("WO-", "")).join(", ") + " due" : "Nothing due"}</small>
            {c.parts.map((s) => <small key={s.id}>{s.id} part due in</small>)}
            {c.away.map((a) => <small key={a} className="op-warn-text">{a}</small>)}
          </button>
        ))}
      </div>
    </section>
  );
}

/* ── board ticket ─────────────────────────────────────────────────────── */

function Ticket({ d, p, onOpen }: { d: OpsData; p: ProductionOrder; onOpen: () => void }) {
  const j = jobOf(d, p.jobId)!;
  const made = p.units.reduce((t, u) => t + (u.done ? u.qty : 0), 0);
  const parts = suppliersOf(d, j.id);
  const wait = waitingSupplier(d, j.id)[0];
  const fit = nextAppt(d, j.id);
  const start = p.status === "queued" ? startBlock(d, p, j) : "";
  const action =
    p.status === "queued" ? <Btn size="sm" disabled={!!start} title={start || undefined} onClick={() => actions.startProduction(p.id)}>Start</Btn>
    : p.status === "making" ? <Btn size="sm" onClick={onOpen}>Mark units</Btn>
    : p.status === "qc" ? <Btn size="sm" onClick={onOpen}>Run checks</Btn>
    : fit ? <Btn size="sm" variant="ghost" onClick={() => goModule("schedule", { id: fit.id })}>See booking</Btn>
    : <Btn size="sm" onClick={() => goModule("schedule", { id: j.id })}>Book fitting</Btn>;
  return (
    <article className={cx("wsh-ticket", late(p) && "is-late", p.remakeOf && "is-remake")}>
      <button type="button" className="wsh-ticket-main" onClick={onOpen} aria-label={`Open work order ${p.id}`}>
        <span className="wsh-ticket-top">
          <b>{p.id}</b>
          <em className={cx(late(p) && "op-bad-text")}>{p.status === "complete" ? `Passed ${dayInText(p.completedAt!)}` : dueText(p)}</em>
        </span>
        <span className="wsh-cust">{customerOf(d, j).name}</span>
        {p.units.map((u) => (
          <span key={u.id} className={cx("wsh-line", u.done && "is-done", u.rejected && "is-bad")}>
            <i aria-hidden="true" /><span>{u.label}</span><code>{u.size}</code><small>x{u.qty}</small>
          </span>
        ))}
        <span className="wsh-mat">{p.materials.join("; ")}</span>
        {p.status === "making" && <span className="wsh-progress"><i style={{ width: (made / Math.max(1, units(p))) * 100 + "%" }} /><small>{made} of {units(p)} made</small></span>}
      </button>
      <div className="wsh-tags">
        <Chip>{j.route === "supplier" ? "External part" : parts.length ? "In house, bought-in part" : "In house"}</Chip>
        {p.remakeOf && <Chip tone="warn">Remake of {p.remakeOf}</Chip>}
        {wait && <Chip tone={wait.expected < TODAY || wait.requiredBy < TODAY ? "bad" : "warn"}>Part {wait.status === "to_order" ? "not ordered" : "due " + dayInText(wait.expected)}</Chip>}
        {j.blocked && !wait && <Chip tone="bad">Blocked</Chip>}
        {p.status === "complete" && <Chip tone={fit ? "ok" : "warn"}>{fit ? `Fitting ${dayInText(fit.date)} ${fit.start}` : "Not booked"}</Chip>}
      </div>
      <div className="wsh-ticket-foot">
        {start ? <small>{start}</small> : <small>{plural(units(p), "unit")} · spec revision {p.specRev}</small>}
        {action}
      </div>
    </article>
  );
}

/* ── not yet released ─────────────────────────────────────────────────── */

function Held({ d }: { d: OpsData }) {
  const held = d.jobs.filter((j) => !j.cancelled && (j.stage === "accepted" || j.stage === "deposit") && !currentOrder(d, j.id));
  if (!held.length) return null;
  return (
    <>
      <SectionHead title="Accepted, not yet released to the floor" meta={plural(held.length, "job")} />
      <div className="wsh-table op-scroll">
        <table className="op-table">
          <thead><tr><th>Job</th><th>Customer</th><th>Work</th><th>Held because</th><th>Next action</th><th /></tr></thead>
          <tbody>{held.map((j) => (
            <tr key={j.id}>
              <td><b>{j.id}</b></td><td>{customerOf(d, j).name}</td><td>{j.title}</td>
              <td>{depositPaid(d, j.id) ? "No approved measurements" : "Deposit not received"}</td>
              <td>{j.nextAction}, {dayInText(j.nextDue)}</td>
              <td><Btn size="sm" onClick={() => openJob(j.id, "money")}>Open job</Btn></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

/* ── remakes and rejects ──────────────────────────────────────────────── */

function Remakes({ d, onOpen }: { d: OpsData; onOpen: (id: string) => void }) {
  const list = d.production.filter((p) => p.remakeOf || p.status === "rejected").slice().reverse();
  const past = d.jobs.filter((j) => j.remakeCost);
  const cost = past.reduce((t, j) => t + (j.remakeCost || 0), 0);
  return (
    <>
      <SectionHead title="Remakes and rejects" meta={`${plural(list.length, "work order")} on the floor record. ${money(cost)} illustrative remake cost across ${plural(past.length, "job")}.`}
        actions={<Btn size="sm" variant="ghost" onClick={() => goModule("performance", { ids: past.map((j) => j.id), label: "Jobs with remake cost" })}>See in performance</Btn>} />
      <div className="wsh-table">
        {!list.length ? <Empty title="No rejects or remakes open on the floor" sub="Reject a unit from a work-order sheet and the linked remake appears here. Earlier remake costs are in the job history." /> : (
          <div className="op-scroll">
            <table className="op-table">
              <thead><tr><th>Work order</th><th>Customer</th><th>Status</th><th>Linked to</th><th>Reason</th><th>Remake cost</th><th>Fitting target</th></tr></thead>
              <tbody>{list.map((p) => {
                const j = jobOf(d, p.jobId)!;
                const by = d.production.find((x) => x.remakeOf === p.id);
                return (
                  <tr key={p.id} className="is-click" tabIndex={0} onClick={() => onOpen(p.id)} onKeyDown={(e) => e.key === "Enter" && onOpen(p.id)}>
                    <td><b>{p.id}</b></td><td>{customerOf(d, j).name}</td>
                    <td><Chip tone={p.status === "rejected" ? "bad" : p.status === "complete" ? "ok" : "warn"}>{STATUS[p.status]}</Chip></td>
                    <td>{p.remakeOf ? `Remakes ${p.remakeOf}` : by ? `Replaced by ${by.id}` : "No replacement"}</td>
                    <td>{p.reason || "Not recorded"}</td>
                    <td>{j.remakeCost ? money(j.remakeCost) : "None"}</td>
                    <td>{j.fittingTarget ? fmtDay(j.fittingTarget) : "Not set"}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

function Register({ d, list, onOpen }: { d: OpsData; list: ProductionOrder[]; onOpen: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const sorted = [...list].sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)) || a.due.localeCompare(b.due));
  const rows = all ? sorted : sorted.filter(isOpen);
  return (
    <>
      <SectionHead title="Work order register" meta={`${plural(rows.length, "order")} shown`} actions={<Btn size="sm" on={all} aria-pressed={all} onClick={() => setAll(!all)}>Include finished</Btn>} />
      <div className="wsh-table op-scroll">
        {!rows.length ? <Empty title="No work orders match" /> : (
          <table className="op-table">
            <thead><tr><th>Work order</th><th>Customer</th><th>Units</th><th>Materials</th><th>Route</th><th>Status</th><th>Due</th></tr></thead>
            <tbody>{rows.map((p) => {
              const j = jobOf(d, p.jobId)!;
              return (
                <tr key={p.id} className="is-click" tabIndex={0} onClick={() => onOpen(p.id)} onKeyDown={(e) => e.key === "Enter" && onOpen(p.id)}>
                  <td><b>{p.id}</b></td><td>{customerOf(d, j).name}</td><td>{units(p)}</td><td>{p.materials.join("; ")}</td>
                  <td>{j.route === "supplier" ? "External part" : "In house"}</td><td>{STATUS[p.status]}</td>
                  <td className={cx(late(p) && "op-bad-text")}>{fmtDate(p.due)}</td>
                </tr>
              );
            })}</tbody>
          </table>
        )}
      </div>
    </>
  );
}

/* ── the work-order sheet ─────────────────────────────────────────────── */

function Sheet({ d, p, onClose, onOpen }: { d: OpsData; p: ProductionOrder; onClose: () => void; onOpen: (id: string) => void }) {
  const j = jobOf(d, p.jobId)!;
  const spec = d.measurements.find((m) => m.jobId === j.id && m.rev === p.specRev);
  const pending = pendingSpec(d, j.id);
  const parts = suppliersOf(d, j.id);
  const replacement = d.production.find((x) => x.remakeOf === p.id);
  const fit = nextAppt(d, j.id);
  const [reject, setReject] = useState<{ unitId: string; reason: string } | null>(null);
  const dead = !!j.cancelled || p.status === "rejected";

  const rejectWhy = j.cancelled ? "This job is cancelled" : p.status === "queued" ? "Units can be rejected once the order is started"
    : p.status === "complete" ? "This order has passed. Report a wrong size from the job record" : p.status === "rejected" ? "This order is already rejected" : "";
  const checkWhy = p.status === "qc" && !j.cancelled ? "" : p.status === "complete" ? "Recorded at quality check" : p.status === "rejected" ? "Order rejected" : "Checks open once manufacture is finished";

  const why = j.cancelled ? "This job is cancelled" : p.status === "queued" ? startBlock(d, p, j) : p.status === "making" ? finishBlock(d, p) : p.status === "qc" ? passBlock(d, p) : "";

  const doReject = () => {
    if (!reject || !actions.rejectUnit(p.id, reject.unitId, reject.reason)) return;
    const made = [...getState().data.production].reverse().find((x) => x.remakeOf === p.id);
    if (made) onOpen(made.id);
  };

  const primary =
    p.status === "queued" ? <Btn variant="primary" disabled={!!why} onClick={() => actions.startProduction(p.id)}>Start work order</Btn>
    : p.status === "making" ? <Btn variant="primary" disabled={!!why} onClick={() => actions.finishManufacture(p.id)}>Finish manufacture</Btn>
    : p.status === "qc" ? <Btn variant="primary" disabled={!!why} onClick={() => actions.passQc(p.id)}>Pass quality check</Btn>
    : p.status === "rejected" ? replacement && <Btn variant="primary" onClick={() => onOpen(replacement.id)}>Open remake {replacement.id}</Btn>
    : j.stage === "ready" && <Btn variant="primary" onClick={() => { onClose(); goModule("schedule", { id: fit?.id || j.id }); }}>{fit ? "See fitting booking" : "Book fitting"}</Btn>;

  return (
    <Modal title="Work order sheet" sub={`${customerOf(d, j).name} · ${j.title}`} onClose={onClose} width={1040}
      footer={<>{why && <span className="wsh-why">{why}</span>}<Btn variant="ghost" onClick={() => { onClose(); openJob(j.id, "make"); }}>Open job</Btn>{primary}</>}>
      <div className="wsh-sheet">
        <div className="wsh-sheet-head">
          <b>{p.id}</b>
          <dl>
            <div><dt>Status</dt><dd>{STATUS[p.status]}</dd></div>
            <div><dt>Due</dt><dd className={cx(late(p) && "op-bad-text")}>{fmtDate(p.due)}{late(p) ? `, ${dueText(p)}` : ""}</dd></div>
            <div><dt>Specification</dt><dd>Revision {p.specRev}{spec?.reviewedBy ? `, approved by ${personName(spec.reviewedBy)}` : ""}</dd></div>
            <div><dt>Route</dt><dd>{j.route === "supplier" ? "External component" : "Made in house"}</dd></div>
            <div><dt>Released</dt><dd>{fmtWhen(p.releasedAt)}</dd></div>
            <div><dt>Started</dt><dd>{p.startedAt ? fmtWhen(p.startedAt) : "Not started"}</dd></div>
            <div><dt>Passed</dt><dd>{p.completedAt ? fmtWhen(p.completedAt) : "Not yet"}</dd></div>
            <div><dt>Deposit</dt><dd>{depositPaid(d, j.id) ? "Received" : j.releaseException ? "Released by exception" : "Not received"}</dd></div>
          </dl>
          <div className="op-btns"><BrandTag brand={j.brand} /><Rag d={d} job={j} /><span className="op-dim">{STAGE_LABEL[j.stage]}</span></div>
        </div>

        {j.cancelled && <div className="op-callout is-bad"><div><b>Job cancelled</b><p>{j.cancelled}</p></div></div>}
        {j.blocked && <div className="op-callout is-bad"><div><b>Blocked</b><p>{j.blocked}</p></div></div>}
        {p.reason && <div className={cx("op-callout", p.status === "rejected" ? "is-bad" : "is-warn")}><div><b>{p.status === "rejected" ? "Rejected" : "Why this is being remade"}</b><p>{p.reason}</p></div></div>}
        {pending && <div className="op-callout is-warn"><div><b>Revision {pending.rev} is waiting for office approval</b><p>This sheet stays on revision {p.specRev} until someone approves the new one.</p></div><Btn size="sm" onClick={() => { onClose(); goModule("measure", { id: j.id }); }}>Review revision</Btn></div>}
        {j.releaseException && <div className="op-callout is-warn"><div><b>Released without a deposit</b><p>{personName(j.releaseException.by)}: {j.releaseException.reason}</p></div></div>}
        {(p.remakeOf || replacement) && (
          <div className="op-btns">
            {p.remakeOf && <Btn size="sm" onClick={() => onOpen(p.remakeOf!)}>Original order {p.remakeOf}</Btn>}
            {replacement && <Btn size="sm" onClick={() => onOpen(replacement.id)}>Remake {replacement.id}</Btn>}
          </div>
        )}

        <section>
          <h4>Units, dimensions in millimetres</h4>
          <div className="wsh-units">
            {p.units.map((u) => {
              const s = spec?.units.find((x) => x.id === u.id);
              const [w, h] = u.size.split(" x ").map(Number);
              const toggleWhy = p.status === "making" && !j.cancelled ? "" : p.status === "queued" ? "Start the order first" : "Manufacture is closed on this order";
              return (
                <article key={u.id} className={cx("wsh-unit", u.done && "is-done", u.rejected && "is-bad")}>
                  <UnitDiagram u={{ width: w, height: h, shape: s?.shape || "Rectangle", edge: s?.edge || "" }} size={132} />
                  <div className="wsh-unit-spec">
                    <b>{u.label}</b>
                    <p className="wsh-size"><span>{w}</span><i>wide</i><span>{h}</span><i>high</i><span>{u.qty}</span><i>off</i></p>
                    <p>{u.material}</p>
                    {s && <p className="op-dim">{[s.config, s.spacer !== "None" && s.spacer + " spacer", s.edge, s.shape].filter(Boolean).join(" · ")}</p>}
                    {s?.notes && <p className="op-warn-text">{s.notes}</p>}
                    {u.rejected && <p className="op-bad-text">Rejected: {u.rejected}</p>}
                  </div>
                  <div className="wsh-unit-acts">
                    <Btn size="sm" on={u.done} aria-pressed={u.done} disabled={!!toggleWhy} title={toggleWhy || undefined} onClick={() => actions.toggleUnit(p.id, u.id)}>{u.done ? "Made" : "Mark made"}</Btn>
                    <Btn size="sm" variant="ghost" disabled={!!rejectWhy} title={rejectWhy || undefined} onClick={() => setReject({ unitId: u.id, reason: "" })}>Reject</Btn>
                  </div>
                  {reject?.unitId === u.id && !rejectWhy && (
                    <div className="wsh-reject op-form is-inline">
                      <Field label="Why is it rejected"><input autoFocus value={reject.reason} onChange={(e) => setReject({ ...reject, reason: e.target.value })} placeholder="Scratched face, wrong spacer" /></Field>
                      <Btn size="sm" variant="danger" disabled={!reject.reason.trim()} onClick={doReject}>Confirm and create remake</Btn>
                      <Btn size="sm" variant="ghost" onClick={() => setReject(null)}>Keep unit</Btn>
                      <p className="op-dim">This closes {p.id} as rejected, opens a linked remake, cancels any booked fitting and drafts a customer notice for approval.</p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          {rejectWhy && <p className="op-dim">{rejectWhy}.</p>}
          {spec?.installNotes && <p className="op-body">{spec.installNotes}</p>}
        </section>

        <div className="wsh-sheet-cols">
          <section>
            <h4>Quality control checklist</h4>
            {p.checks.map((c, i) => (
              <div key={c.label} className="wsh-check">
                <span>{c.label}</span>
                <Btn size="sm" on={c.ok === true} aria-pressed={c.ok === true} disabled={!!checkWhy} title={checkWhy || undefined} onClick={() => actions.setCheck(p.id, i, true)}>Pass</Btn>
                <Btn size="sm" variant={c.ok === false ? "danger" : "secondary"} aria-pressed={c.ok === false} disabled={!!checkWhy} title={checkWhy || undefined} onClick={() => actions.setCheck(p.id, i, false)}>Fail</Btn>
              </div>
            ))}
            <p className="op-dim">{checkWhy ? checkWhy + "." : "Passing adds the job to the fitting queue and drafts a ready notice."}</p>
          </section>
          <section>
            <h4>Materials and bought-in parts</h4>
            <ul className="wsh-mats">{p.materials.map((m) => <li key={m}>{m}</li>)}</ul>
            {!parts.length && <p className="op-dim">Nothing bought in for this job.</p>}
            {parts.map((s) => (
              <div key={s.id} className="wsh-part">
                <div>
                  <b>{s.item}</b>
                  <p>{s.supplier} · {s.spec} · x{s.qty}</p>
                  <p className={cx(s.status !== "received" && s.requiredBy < TODAY && "op-bad-text")}>{s.status === "to_order" ? "To order" : s.status === "received" ? `Received ${dayInText(s.receivedAt!)}` : `${s.status === "ordered" ? "Ordered" : "Confirmed"}, expected ${dayInText(s.expected)}`} · needed {dayInText(s.requiredBy)}</p>
                </div>
                <div className="op-btns">
                  {!dead && s.status === "to_order" && <Btn size="sm" onClick={() => actions.raiseOrder(s.id)}>Record order</Btn>}
                  {!dead && (s.status === "ordered" || s.status === "confirmed") && <Btn size="sm" onClick={() => actions.receiveOrder(s.id)}>Record received</Btn>}
                  <Btn size="sm" variant="ghost" onClick={() => { onClose(); goModule("supply", { id: s.id }); }}>Open in supply</Btn>
                </div>
              </div>
            ))}
            {parts.length > 0 && <Sim>Supplier orders are simulated</Sim>}
          </section>
        </div>
      </div>
    </Modal>
  );
}
