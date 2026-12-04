/* One sentence on where to look, then a tile per operational module. */
import { Btn, Chip, PageHead } from "../../components/ui";
import { TODAY } from "../clock";
import { OPS_AREAS } from "../modules";
import { goModule, useOps } from "../store";
import {
  approvedSpec, briefing, capacity, dayAppts, depositPaid, exceptions, liveJobs, money, outstandingRows, pendingSpec, plural, quoteOf, remakes, turnaround, unscheduled,
} from "../selectors";
import { cx } from "../ui";
import type { OpsData } from "../types";
import "../../styles/ops-core.css";

type Tile = { value: string; label: string; also: string[]; alert: number };

function tiles(d: OpsData): Record<string, Tile> {
  const live = liveJobs(d);
  const waiting = d.enquiries.filter((e) => e.status === "new" || e.status === "callback");
  const ex = exceptions(d);
  const owed = outstandingRows(d);
  const making = d.production.filter((p) => p.status === "queued" || p.status === "making" || p.status === "qc");
  const open = d.supplierOrders.filter((s) => s.status !== "received");
  const lateSup = open.filter((s) => s.expected > s.requiredBy);
  const cap = capacity(d, TODAY).filter((p) => !p.away);
  const unquoted = live.filter((j) => j.stage === "measured" && approvedSpec(d, j.id) && !quoteOf(d, j.id));
  const cycle = turnaround(d).find((x) => x.id === "cycle")!.days;
  const deposits = live.filter((j) => j.stage === "accepted" && !depositPaid(d, j.id));
  return {
    control: { value: String(live.length), label: "live jobs", also: [plural(ex.length, "exception"), `${live.filter((j) => j.missing.length).length} missing information`], alert: ex.length },
    desk: { value: String(waiting.length), label: "enquiries waiting", also: [`${waiting.filter((e) => e.channel === "missed").length} missed calls`, `${waiting.filter((e) => e.urgency === "emergency").length} emergency`], alert: waiting.filter((e) => e.urgency === "emergency").length },
    jobs: { value: money(live.reduce((s, j) => s + j.estimate, 0)), label: "estimated work in hand", also: [`${live.filter((j) => j.stage === "ready").length} ready for fitting`], alert: 0 },
    schedule: { value: String(dayAppts(d, TODAY).length), label: "visits today", also: [`${unscheduled(d).length} jobs not booked`, `${Math.round(cap.reduce((s, p) => s + p.free, 0) / 60)} glazier hours free today`], alert: d.plans.filter((p) => p.status === "proposed").length },
    measure: { value: String(live.filter((j) => j.stage === "measure").length), label: "awaiting measure-up", also: [`${live.filter((j) => pendingSpec(d, j.id)).length} to review`], alert: 0 },
    quotes: { value: money(owed.reduce((s, r) => s + r.invoice.amount, 0)), label: "requested and unpaid", also: [plural(unquoted.length, "quotation") + " to prepare", plural(deposits.length, "deposit") + " to follow up"], alert: unquoted.length },
    workshop: { value: String(making.length), label: "work orders open", also: [`${making.filter((p) => p.status === "qc").length} at quality check`, `${making.filter((p) => p.remakeOf).length} remakes`], alert: making.filter((p) => p.due < TODAY).length },
    supply: { value: String(open.length), label: "supplier orders open", also: [`${open.filter((s) => s.status === "to_order").length} to raise`, `${lateSup.length} later than needed`], alert: lateSup.length },
    performance: { value: cycle ? `${cycle} days` : "No data", label: "enquiry to completion, average", also: [plural(remakes(d).jobs.length, "remake") + " recorded"], alert: 0 },
  };
}

export default function Overview() {
  const { data: d } = useOps();
  const data = tiles(d);
  const top = briefing(d)[0];
  const order = OPS_AREAS.slice().sort((a, b) => Number(data[b.id].alert > 0) - Number(data[a.id].alert > 0));
  return (
    <div className="ui-page ov">
      <PageHead
        title="Overview"
        sub={`${plural(liveJobs(d).length, "live job")} across Rathmines Glass, Mirrors Dublin and Slim Glaze Heritage`}
        actions={<Btn variant="primary" onClick={() => goModule("control")}>Open the Control Centre</Btn>}
      />
      {top && <p className="ov-look">Look first at <button type="button" className="op-link" onClick={() => goModule(top.go, { ids: top.jobIds.length ? top.jobIds : top.enquiryIds, label: top.title })}>{top.title.toLowerCase()}</button>: {top.detail}.</p>}
      <div className="ov-grid">
        {order.map((a) => {
          const t = data[a.id];
          return (
            <button key={a.id} type="button" className={cx("ov-tile", t.alert > 0 && "is-alert")} onClick={() => goModule(a.id)}>
              <span className="ov-head"><i style={{ background: a.color }} />{a.label}{t.alert > 0 && <Chip tone="bad">Needs a look</Chip>}</span>
              <b>{t.value}</b>
              <span className="op-dim">{t.label}</span>
              <span className="ov-also">{t.also.join(" · ")}</span>
            </button>
          );
        })}
      </div>
      <div className="op-btns"><Btn size="sm" onClick={() => goModule("customers")}>Customers</Btn><span className="op-dim">Figures come from fictional demonstration records.</span></div>
    </div>
  );
}
