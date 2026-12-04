/* The factory floor tablet. It replaces the office shell when the persona is the
   workshop lead: the production sequence on the left, one work order large on the
   right, and the single next step at its foot. */
import { useEffect, useRef, useState } from "react";
import { Btn, Chip, Empty, PageHead, SectionHead } from "../../components/ui";
import { dayInText, dateOf, fmtDate, fmtDay, TODAY, timeOf } from "../clock";
import { PERSON } from "../fixtures";
import {
  approvedSpec, byId, customerOf, depositPaid, jobOf, pendingSpec, personName, plural, suppliersOf, waitingSupplier,
} from "../selectors";
import { actions, getState, useOps } from "../store";
import type { GlassUnit, Job, OpsData, ProductionOrder, SupplierOrder } from "../types";
import { cx, Icon, ICON, Mark, Sim, UnitDiagram } from "../ui";
import { Picks, RoleControls } from "./GlazierApp";
import "../../styles/ops-roles.css";

const STATUS: Record<ProductionOrder["status"], [string, "neutral" | "accent" | "warn" | "ok" | "bad"]> = {
  queued: ["Queued", "neutral"], making: ["Making", "accent"], qc: ["Quality check", "warn"], complete: ["Passed", "ok"], rejected: ["Rejected", "bad"],
};

/** A remake raised from a wrong size must wait for the office to approve the new sizes. */
function heldForSpec(d: OpsData, p: ProductionOrder) {
  const j = jobOf(d, p.jobId)!;
  return p.status === "queued" && !!p.remakeOf && (!!pendingSpec(d, j.id) || /awaiting approval/i.test(j.blocked || ""));
}
function startBlock(d: OpsData, p: ProductionOrder) {
  const j = jobOf(d, p.jobId)!;
  if (heldForSpec(d, p)) return "Held until the office approves the revised measurements.";
  if (!depositPaid(d, j.id) && !j.releaseException && !p.remakeOf) return "Blocked: the deposit is not confirmed.";
  return "";
}

/** Workable orders first, then emergencies, then by the date they are due. */
function sequence(d: OpsData) {
  const rank = { qc: 0, making: 1, queued: 2, complete: 3, rejected: 4 };
  const key = (p: ProductionOrder) => {
    const j = jobOf(d, p.jobId)!;
    const stuck = waitingSupplier(d, j.id).length || (p.status === "queued" && startBlock(d, p));
    return `${stuck ? 1 : 0}${j.urgency === "emergency" ? 0 : 1}${p.due}${rank[p.status]}${p.id}`;
  };
  return d.production
    .filter((p) => (p.status === "queued" || p.status === "making" || p.status === "qc") && jobOf(d, p.jobId) && !jobOf(d, p.jobId)!.cancelled)
    .sort((a, b) => key(a).localeCompare(key(b)));
}

const remakeFor = (d: OpsData, id: string) => d.production.find((x) => x.remakeOf === id);
const dueText = (p: ProductionOrder) => (p.due < TODAY ? `Late, was due ${fmtDate(p.due)}` : `Due ${fmtDay(p.due).replace("Today", "today").replace("Tomorrow", "tomorrow")}`);

export default function WorkshopApp({ toggleTheme }: { toggleTheme: () => void }) {
  const { data: d, ui } = useOps();
  const [picked, setPicked] = useState(() => sequence(getState().data)[0]?.id || "");
  const seq = sequence(d);
  const active = byId(d.production, picked) || seq[0];
  const waiting = d.supplierOrders.filter((s) => s.status !== "received" && jobOf(d, s.jobId) && !jobOf(d, s.jobId)!.cancelled)
    .sort((a, b) => a.expected.localeCompare(b.expected));
  const closed = d.production.filter((p) => (p.status === "complete" && p.completedAt && dateOf(p.completedAt) === TODAY) ||
    (p.status === "rejected" && dateOf(remakeFor(d, p.id)?.releasedAt || "") === TODAY));
  const atCheck = seq.filter((p) => p.status === "qc").length;
  const me = PERSON[ui.persona];
  const meta = `${me.name}, ${fmtDate(TODAY)}. ${plural(seq.length, "open order")}, ${atCheck} at quality check, ${plural(waiting.length, "supplier delivery", "supplier deliveries")} awaited.`;

  return (
    <div className="ro ro-shop">
      <header className="ro-shop-head">
        <Mark size={44} />
        <PageHead title="Workshop" sub={meta} />
        <RoleControls toggleTheme={toggleTheme} />
      </header>
      <div className="ro-shop-body">
        <aside className="ro-queue" aria-label="Production sequence">
          <SectionHead title="Sequence" meta={plural(seq.length, "order")} />
          {!seq.length && <Empty title="The floor is clear" sub="New orders arrive when a deposit is confirmed." />}
          <ol>
            {seq.map((p, i) => <QueueRow key={p.id} d={d} p={p} n={i + 1} on={active?.id === p.id} onPick={() => setPicked(p.id)} />)}
          </ol>
          {closed.length > 0 && (
            <>
              <SectionHead title="Closed today" meta={String(closed.length)} />
              <ol>{closed.map((p) => <QueueRow key={p.id} d={d} p={p} on={active?.id === p.id} onPick={() => setPicked(p.id)} />)}</ol>
            </>
          )}
          <SectionHead title="Awaited from suppliers" meta={String(waiting.length)} />
          {!waiting.length && <p className="ro-note">Everything ordered has been booked in.</p>}
          <div className="ro-stack">
            {waiting.map((s) => {
              const po = [...d.production].reverse().find((p) => p.jobId === s.jobId && p.status !== "rejected");
              return <Delivery key={s.id} d={d} s={s} onOpen={po ? () => setPicked(po.id) : undefined} />;
            })}
          </div>
          <p className="ro-rest"><Sim>Supplier records are simulated</Sim></p>
        </aside>
        {active ? <Order key={active.id} d={d} p={active} onPick={setPicked} />
          : <main className="ro-active"><div className="ro-active-scroll"><Empty title="No work order selected" sub="Orders appear here once released to the workshop." /></div></main>}
      </div>
    </div>
  );
}

function QueueRow({ d, p, n, on, onPick }: { d: OpsData; p: ProductionOrder; n?: number; on: boolean; onPick: () => void }) {
  const j = jobOf(d, p.jobId)!;
  const wait = waitingSupplier(d, j.id);
  const made = p.units.filter((u) => u.done).length;
  return (
    <li>
      <button type="button" className="ro-q" aria-current={on ? "true" : undefined} onClick={onPick}>
        <b className="ro-q-n">{n ?? <Icon d={p.status === "complete" ? ICON.check : ICON.x} size={14} />}</b>
        <span className="ro-q-main">
          <b>{customerOf(d, j).name}</b>
          <em>{p.id} · {p.status === "making" ? `${made} of ${p.units.length} made` : plural(p.units.length, "unit line")}</em>
          <span className="ro-q-flags">
            <Chip tone={STATUS[p.status][1]}>{STATUS[p.status][0]}</Chip>
            {j.urgency === "emergency" && <Chip tone="bad">Emergency</Chip>}
            {p.remakeOf && <Chip tone="warn">Remake</Chip>}
            {heldForSpec(d, p) && <Chip tone="bad">Held</Chip>}
            {wait.length > 0 && p.status !== "rejected" && <Chip tone="warn">Awaiting supplier</Chip>}
            {n !== undefined && p.due < TODAY && <Chip tone="bad">Late</Chip>}
          </span>
        </span>
      </button>
    </li>
  );
}

function Delivery({ d, s, onOpen }: { d: OpsData; s: SupplierOrder; onOpen?: () => void }) {
  const [sure, setSure] = useState(false);
  const j = jobOf(d, s.jobId)!;
  const late = s.expected < TODAY;
  return (
    <div className={cx("ro-delivery", late && "is-late")}>
      <div>
        <b>{s.item}</b>
        <span>{s.spec}, quantity {s.qty}</span>
        <span>{s.supplier}</span>
        <span className={late ? "op-bad-text" : undefined}>{s.status === "to_order" ? "Not ordered yet" : `${late ? "Late, was expected" : "Expected"} ${fmtDay(s.expected)}`}</span>
      </div>
      <div className="ro-pair">
        {onOpen && <Btn onClick={onOpen}>{customerOf(d, j).name}</Btn>}
        <Btn variant={sure ? "solid" : "secondary"} disabled={s.status === "to_order"} onClick={() => (sure ? actions.receiveOrder(s.id) : setSure(true))}>{sure ? "Confirm it is here" : "Book in delivery"}</Btn>
      </div>
      {s.status === "to_order" && <p className="ro-rest">The office raises the purchase order first.</p>}
    </div>
  );
}

/* ── the active work order ────────────────────────────────────────────── */

const STEPS: ProductionOrder["status"][] = ["queued", "making", "qc", "complete"];
const REASONS = ["Dimensions out of tolerance", "Scratched or chipped", "Seal failed", "Wrong glass or thickness", "Broken in handling"];

/** The drawing and build details for a line, from the revision the order was released against. */
function specFor(d: OpsData, p: ProductionOrder, line: ProductionOrder["units"][number]) {
  const m = d.measurements.find((x) => x.jobId === p.jobId && x.rev === p.specRev);
  const full: GlassUnit | undefined = m?.units.find((u) => u.id === line.id);
  const [w, h] = line.size.split(" x ").map(Number);
  return { full, drawing: { width: w, height: h, shape: full?.shape || "Rectangle", edge: full?.edge || "Cut edge" } };
}

function Order({ d, p, onPick }: { d: OpsData; p: ProductionOrder; onPick: (id: string) => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [unitId, setUnitId] = useState(p.units[0]?.id || "");
  const [reason, setReason] = useState("");
  const j: Job = jobOf(d, p.jobId)!;
  const wait = p.status === "complete" || p.status === "rejected" ? [] : waitingSupplier(d, j.id);
  const arrived = suppliersOf(d, j.id).filter((s) => s.status === "received");
  const spec = d.measurements.find((x) => x.jobId === p.jobId && x.rev === p.specRev);
  const made = p.units.filter((u) => u.done).length;
  const failed = p.checks.filter((c) => c.ok === false);
  const passed = p.checks.filter((c) => c.ok === true).length;
  const held = heldForSpec(d, p);
  const remake = remakeFor(d, p.id);
  const next = sequence(d).find((x) => x.id !== p.id);

  const supplierWhy = wait.length ? `Waiting on the ${wait[0].item.toLowerCase()} from ${wait[0].supplier}.` : "";
  let foot: { label: string; run: () => void; why: string } | null = null;
  if (p.status === "queued") foot = { label: "Start this order", run: () => actions.startProduction(p.id), why: startBlock(d, p) };
  else if (p.status === "making") foot = { label: "Finish and send to quality check", run: () => actions.finishManufacture(p.id), why: made < p.units.length ? `${plural(p.units.length - made, "unit line")} still to mark made.` : supplierWhy };
  else if (p.status === "qc") foot = { label: "Pass quality check", run: () => actions.passQc(p.id), why: failed.length ? "A check has failed. Reject the unit or recheck it." : passed < p.checks.length ? `${p.checks.length - passed} of ${p.checks.length} checks still to pass.` : supplierWhy };
  else if (p.status === "rejected" && remake) foot = { label: `Open remake ${remake.id}`, run: () => onPick(remake.id), why: "" };
  else if (next) foot = { label: `Next order, ${next.id}`, run: () => onPick(next.id), why: "" };

  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const box = panel.current?.parentElement;
    if (rejecting && box) box.scrollTop = box.scrollHeight;
  }, [rejecting]);
  const reject = () => {
    if (!actions.rejectUnit(p.id, unitId, reason)) return;
    const fresh = remakeFor(getState().data, p.id);
    setRejecting(false);
    if (fresh) onPick(fresh.id);
  };
  const openReject = () => {
    setReason((r) => r || (failed[0] ? `Failed check: ${failed[0].label.toLowerCase()}` : ""));
    setRejecting(true);
  };

  return (
    <main className="ro-active">
      <div className="ro-active-scroll">
        <div className="ro-order-head">
          <h2>{customerOf(d, j).name}</h2>
          <p>{p.id} · {j.id} · {j.title}</p>
          <div className="ro-chips">
            <Chip tone={STATUS[p.status][1]} dot>{STATUS[p.status][0]}</Chip>
            {j.urgency === "emergency" && <Chip tone="bad">Emergency</Chip>}
            {p.status !== "complete" && p.status !== "rejected" && <Chip tone={p.due < TODAY ? "bad" : "neutral"}>{dueText(p)}</Chip>}
            <Chip>Specification revision {p.specRev}</Chip>
            {j.fittingTarget && <Chip>Fitting target {fmtDate(j.fittingTarget)}</Chip>}
          </div>
        </div>

        {p.status !== "rejected" && (
          <ol className="ro-flow" aria-label="Order progress">
            {STEPS.map((s, i) => <li key={s} className={cx(i < STEPS.indexOf(p.status) && "is-done", s === p.status && "is-now")}><i />{STATUS[s][0]}</li>)}
          </ol>
        )}

        {p.status === "rejected" && <div className="op-callout is-bad"><div><b>Rejected.</b><p>{p.reason}</p>{remake && <p>Remade under {remake.id}.</p>}</div></div>}
        {p.status === "complete" && <div className="op-callout is-ok"><div><b>Passed quality check{p.completedAt ? ` ${dayInText(p.completedAt)} at ${timeOf(p.completedAt)}` : ""}.</b><p>The job is with the office for fitting.</p></div></div>}
        {p.remakeOf && p.status !== "complete" && p.status !== "rejected" && <div className="op-callout is-warn"><div><b>Remake of {p.remakeOf}</b><p>{p.reason}</p></div></div>}
        {held && (
          <div className="op-callout is-bad">
            <div>
              <b>Do not cut yet.</b>
              <p>The sizes below are from revision {p.specRev}. They update when the office approves the new measurements{pendingSpec(d, j.id) ? ` (revision ${pendingSpec(d, j.id)!.rev})` : ""}.</p>
            </div>
          </div>
        )}
        {j.releaseException && <div className="op-callout"><div><b>Emergency release without deposit.</b><p>{personName(j.releaseException.by)}: {j.releaseException.reason}</p></div></div>}
        {wait.map((s) => <Delivery key={s.id} d={d} s={s} />)}
        {arrived.length > 0 && p.status !== "complete" && <p className="ro-note">Booked in: {arrived.map((s) => s.item.toLowerCase()).join(", ")}.</p>}

        <SectionHead title="Units" meta={p.status === "making" ? `${made} of ${p.units.length} made` : plural(p.units.reduce((t, u) => t + u.qty, 0), "pane")} />
        {!p.units.length && <Empty title="No unit lines on this order" sub={approvedSpec(d, j.id) ? "Ask the office to release it again." : "There is no approved specification yet."} />}
        <div className="ro-units">
          {p.units.map((u) => {
            const s = specFor(d, p, u);
            return (
              <article key={u.id} className={cx("ro-unit", u.done && "is-made", u.rejected && "is-rejected")}>
                <UnitDiagram u={s.drawing} size={150} />
                <div className="ro-unit-text">
                  <h3>{u.label}</h3>
                  <b className="ro-size">{u.size} mm</b>
                  <p className="ro-unit-qty">Quantity {u.qty}</p>
                  <p>{u.material}</p>
                  {s.full && <p className="op-dim">{[s.full.config, s.full.spacer !== "None" ? s.full.spacer + " spacer" : "", s.full.edge, s.full.shape].filter(Boolean).join(" · ")}</p>}
                  {s.full?.notes && <p className="op-warn-text">{s.full.notes}</p>}
                  {u.rejected && <p className="op-bad-text">Rejected: {u.rejected}</p>}
                </div>
                {p.status === "making" && (
                  <Btn className="ro-made" on={u.done} aria-pressed={u.done} icon={u.done ? <Icon d={ICON.check} size={18} /> : undefined} onClick={() => actions.toggleUnit(p.id, u.id)}>
                    {u.done ? "Made. Tap to undo" : "Mark made"}
                  </Btn>
                )}
              </article>
            );
          })}
        </div>
        {spec?.installNotes && <p className="ro-note">Site note: {spec.installNotes}</p>}

        {(p.status === "qc" || p.status === "complete") && (
          <>
            <SectionHead title="Quality checklist" meta={`${passed} of ${p.checks.length} passed`} />
            <div className="op-list">
              {p.checks.map((c, i) => (
                <div key={c.label} className="ro-check">
                  <span>{c.label}</span>
                  <div role="group" aria-label={c.label}>
                    <button type="button" className="ro-verdict is-pass" aria-pressed={c.ok === true} disabled={p.status !== "qc"} onClick={() => actions.setCheck(p.id, i, true)}>Pass</button>
                    <button type="button" className="ro-verdict is-fail" aria-pressed={c.ok === false} disabled={p.status !== "qc"} onClick={() => actions.setCheck(p.id, i, false)}>Fail</button>
                  </div>
                </div>
              ))}
            </div>
            {p.status === "complete" && <p className="ro-rest">The checklist is locked once an order has passed.</p>}
          </>
        )}

        {p.status === "qc" && rejecting && (
          <section className="ro-reject" ref={panel} aria-label="Reject a unit">
            <h3>Reject a unit</h3>
            {p.units.length > 1 && <Picks label="Which unit" options={p.units.map((u) => ({ id: u.id, label: `${u.label}, ${u.size}` }))} value={unitId} onPick={setUnitId} />}
            <Picks label="Reason" options={REASONS} value={reason} onPick={setReason} />
            <input className="ro-input" aria-label="Reason for rejection" placeholder="Or type the reason" value={reason} onChange={(e) => setReason(e.target.value)} />
            <p className="ro-note">This closes {p.id}, creates a linked remake, moves the fitting and drafts a customer update for the office.</p>
            {!reason.trim() && <p className="ro-rest">Give a reason to reject.</p>}
            <div className="ro-pair">
              <Btn onClick={() => setRejecting(false)}>Keep checking</Btn>
              <Btn variant="danger" disabled={!reason.trim()} onClick={reject}>Reject and create remake</Btn>
            </div>
          </section>
        )}
      </div>
      <footer className="ro-foot">
        {foot?.why && <p className="ro-rest">{foot.why}</p>}
        <div className="ro-foot-row">
          {p.status === "qc" && !rejecting && <Btn variant="danger" className="ro-main" onClick={openReject}>Reject a unit</Btn>}
          {foot ? <Btn variant="primary" className="ro-main ro-grow" disabled={!!foot.why} onClick={foot.run}>{foot.label}</Btn>
            : <p className="ro-rest ro-grow">Nothing else waiting in the sequence.</p>}
        </div>
      </footer>
    </main>
  );
}
