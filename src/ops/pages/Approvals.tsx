/* Approvals: the decision desk. The queue on the left, the evidence for the one in hand on
   the right, and what has already been decided underneath. Everything reads from the job
   records. Nothing is sent or dispatched until someone here approves it, and sends are simulated. */
import { useState } from "react";
import AgentFace from "../../components/AgentFace";
import { Btn, Card, Chip, Empty, PageHead, Seg } from "../../components/ui";
import { agentById } from "../../views/pages/brief/model";
import "../../styles/ops-work.css";
import { fmtDay, fmtWhen, NOW, rel, TODAY } from "../clock";
import {
  approvals, approvedSpec, byId, currentOrder, customerOf, depositPaid, invoicesOf, jobOf, jobValue, latestMeasurement, liveJobs, money, personName,
  plural, propertyOf, quoteTotals, stageIndex, VISIT_LABEL, type Approval,
} from "../selectors";
import { actions, goPage, openJob, useOps } from "../store";
import type { OpsData } from "../types";
import { MessageCard, QuoteSheet, Sim, SpecTable } from "../ui";
import { usePersist } from "../../components/usePersist";

const KIND: Record<Approval["kind"], string> = { plan: "Dispatch", spec: "Measurements", quote: "Quotations", message: "Messages", release: "Releases" };
const KINDS = Object.keys(KIND) as Approval["kind"][];

const releases = (d: OpsData) => approvals(d).filter((a) => a.kind === "release");

const DECIDED: [RegExp, "Approved" | "Rejected"][] = [
  [/^Approved/, "Approved"],
  [/^Rejected the proposed dispatch plan/, "Rejected"],
  [/^Sent revision \d+ back/, "Rejected"],
  [/^Discarded the draft/, "Rejected"],
];
type Past = { id: string; at: string; verdict: "Approved" | "Rejected"; text: string; by: string; jobId?: string };

/* Decisions logged in the activity feed, plus those already on the records before this morning. */
function history(d: OpsData): Past[] {
  const out: Past[] = [];
  d.activity.filter((a) => a.kind === "person").forEach((a) => {
    const hit = DECIDED.find(([re]) => re.test(a.text));
    if (hit) out.push({ id: a.id, at: a.at, verdict: hit[1], text: a.text, by: a.actor, jobId: a.jobId });
  });
  d.measurements.filter((m) => m.status === "approved" && m.reviewedAt && m.reviewedAt < NOW).forEach((m) =>
    out.push({ id: "h-" + m.id, at: m.reviewedAt!, verdict: "Approved", text: `Approved measurement revision ${m.rev}`, by: personName(m.reviewedBy), jobId: m.jobId }));
  d.quotes.filter((q) => q.approvedBy && q.sentAt && q.sentAt < NOW).forEach((q) =>
    out.push({ id: "h-" + q.id, at: q.sentAt!, verdict: "Approved", text: `Approved quotation ${q.xeroRef} for ${money(quoteTotals(q).total)}`, by: personName(q.approvedBy), jobId: q.jobId }));
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="op-kv">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function PlanEvidence({ d, id }: { d: OpsData; id: string }) {
  const p = byId(d.plans, id);
  if (!p) return null;
  return (
    <>
      <div className="op-callout is-warn"><div><b>Why the Dispatch Agent proposes this</b><p>{p.reason}</p></div></div>
      <Facts rows={[["Who goes", p.crew.map(personName).join(" and ")], ["When", `${fmtDay(p.date)} ${p.start}`], ["Time on site", `${p.mins} min`], ["Appointments moved", String(p.moves.length)]]} />
      {p.moves.length > 0 && (
        <div className="op-scroll">
          <table className="op-table">
            <thead><tr><th>Appointment</th><th>Now</th><th>Would become</th></tr></thead>
            <tbody>
              {p.moves.map((m) => {
                const a = byId(d.appointments, m.apptId)!;
                const j = jobOf(d, a.jobId)!;
                return (
                  <tr key={m.apptId} className="is-click" onClick={() => openJob(j.id, "visits")}>
                    <td><button type="button" className="op-link">{customerOf(d, j).name}</button><div className="op-dim">{VISIT_LABEL[a.type]}</div></td>
                    <td>{fmtDay(a.date)} {a.start}<div className="op-dim">{a.crew.map(personName).join(", ")}</div></td>
                    <td><b>{fmtDay(m.date)} {m.start}</b><div className="op-dim">{m.crew.map(personName).join(", ")}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="ow-ap-acts">
        <Btn variant="primary" onClick={() => actions.approvePlan(p.id)}>Approve dispatch</Btn>
        <Btn onClick={() => actions.rejectPlan(p.id)}>Reject, leave the diary</Btn>
        <Sim>Assignment and texts simulated</Sim>
      </div>
    </>
  );
}

function SpecEvidence({ d, id }: { d: OpsData; id: string }) {
  const m = byId(d.measurements, id);
  const [reason, setReason] = useState("");
  if (!m) return null;
  const j = jobOf(d, m.jobId)!;
  return (
    <>
      <Facts rows={[["Measured by", personName(m.by)], ["Submitted", fmtWhen(m.at)], ["Revision", String(m.rev)], ["Site photos", `${m.photos} (illustrative)`], ["Equipment", (m.equipment.length ? m.equipment : j.equipment).join(", ") || "None listed"]]} />
      <SpecTable units={m.units} />
      {m.installNotes && <p className="op-body">{m.installNotes}</p>}
      <label className="op-field is-wide">
        <span>Reason, needed to send it back</span>
        <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What should the glazier check" />
      </label>
      <div className="ow-ap-acts">
        <Btn variant="primary" onClick={() => actions.approveSpec(m.id)}>Approve measurements</Btn>
        <Btn disabled={!reason.trim()} title={reason.trim() ? undefined : "Write the reason first"} onClick={() => { if (actions.rejectSpec(m.id, reason)) setReason(""); }}>Send back</Btn>
      </div>
    </>
  );
}

function QuoteEvidence({ d, id }: { d: OpsData; id: string }) {
  const q = byId(d.quotes, id);
  if (!q) return null;
  const spec = latestMeasurement(d, q.jobId);
  return (
    <>
      <p className="op-body">Built from measurement revision {q.specRev}{spec?.reviewedBy ? `, approved by ${personName(spec.reviewedBy)}` : ""}. Check the lines before it goes to the customer.</p>
      <div className="op-scroll"><QuoteSheet d={d} quote={q} /></div>
      <div className="ow-ap-acts">
        <Btn variant="primary" onClick={() => actions.sendQuote(q.id)}>Approve and send</Btn>
        <Btn onClick={() => openJob(q.jobId, "money")}>Edit the lines</Btn>
        <Btn variant="ghost" disabled title="A draft is not rejected: edit its lines in the job record, or leave it unsent">Reject</Btn>
        <Sim>Xero and email simulated</Sim>
      </div>
      <p className="op-dim">A draft is never rejected outright. Edit its lines, or leave it unsent.</p>
    </>
  );
}

function MessageEvidence({ d, id, jobId }: { d: OpsData; id: string; jobId?: string }) {
  const m = byId(d.messages, id);
  if (!m) return null;
  const j = jobOf(d, jobId);
  return (
    <>
      {j && <Facts rows={[["Customer", customerOf(d, j).name], ["Job", j.title], ["Next on the record", j.nextAction], ["Written by", m.by]]} />}
      <MessageCard id={m.id} />
      <p className="op-dim">Approve and send marks it sent in this demo. Nothing leaves the browser.</p>
    </>
  );
}

function ReleaseEvidence({ d, jobId, onHold }: { d: OpsData; jobId: string; onHold: () => void }) {
  const [reason, setReason] = useState("");
  const j = jobOf(d, jobId)!;
  const spec = approvedSpec(d, jobId)!;
  const deposit = invoicesOf(d, jobId).find((i) => i.kind === "deposit");
  return (
    <>
      <div className="op-callout is-warn"><div><b>The workshop does not start without a deposit</b><p>Emergency work can skip it only with a named approval and a recorded reason.</p></div></div>
      <Facts rows={[["Job", j.title], ["Address", propertyOf(d, j).address], ["Value", money(jobValue(d, j))], ["Approved measurements", `Revision ${spec.rev}`], ["Deposit", deposit ? `${money(deposit.amount)} requested, not paid` : "Not requested yet"]]} />
      <SpecTable units={spec.units} />
      <label className="op-field is-wide">
        <span>Reason, kept on the job history</span>
        <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why this cannot wait for the deposit" />
      </label>
      <div className="ow-ap-acts">
        <Btn variant="primary" disabled={!reason.trim()} title={reason.trim() ? undefined : "Write the reason first"} onClick={() => actions.approveEmergencyRelease(jobId, reason)}>Approve release</Btn>
        <Btn onClick={onHold}>Hold for the deposit</Btn>
      </div>
    </>
  );
}

export default function Approvals() {
  const { data: d } = useOps();
  const [held, setHeld] = usePersist<string[]>("apv:held", []);
  const [filter, setFilter] = useState<"all" | Approval["kind"]>("all");
  const [picked, setPicked] = useState("");
  const [allPast, setAllPast] = useState(false);

  const waiting = approvals(d).filter((r) => r.kind !== "release" || !held.includes(r.refId));
  const list = waiting.filter((a) => filter === "all" || a.kind === filter);
  const hand = list.find((a) => a.id === picked) || list[0];
  const past = history(d);
  const today = past.filter((p) => p.at.slice(0, 10) === TODAY).length;
  const agent = hand ? agentById(hand.agent) : undefined;
  const heldJobs = releases(d).filter((r) => held.includes(r.refId));

  return (
    <div className="ui-page is-wide ow-ap">
      <PageHead title="Approvals" sub={`${plural(waiting.length, "decision")} waiting on the office · ${today} decided today · nothing is sent or dispatched without approval`} actions={<Sim>Sends are simulated</Sim>}>
        <Seg
          label="Kind of decision"
          value={filter}
          onPick={(id) => setFilter(id as typeof filter)}
          items={[{ id: "all", label: "All", count: waiting.length }, ...KINDS.map((k) => ({ id: k, label: KIND[k], count: waiting.filter((a) => a.kind === k).length }))]}
        />
      </PageHead>

      {!hand ? (
        <Card>
          <Empty
            title={filter === "all" ? "Nothing waiting for approval" : `No ${KIND[filter].toLowerCase()} waiting`}
            sub="Dispatch plans, measurements, draft quotations and draft messages land here."
            action={filter === "all" ? <Btn onClick={() => goPage("Activity")}>See what happened</Btn> : <Btn onClick={() => setFilter("all")}>Show all</Btn>}
          />
        </Card>
      ) : (
        <div className="ow-desk">
          <ul className="ow-queue" aria-label="Waiting">
            {list.map((a) => {
              const bot = agentById(a.agent);
              return (
                <li key={a.id}>
                  <button type="button" aria-current={a.id === hand.id ? "true" : undefined} onClick={() => setPicked(a.id)}>
                    {bot && <AgentFace shape={bot.shape} tint={bot.tint} state="waiting" size={28} />}
                    <span>
                      <b>{a.title}</b>
                      <em>{a.detail}</em>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <Card className="ow-evidence" key={hand.id}>
            <header className="ow-ev-head">
              <div>
                <h2>{hand.title}</h2>
                <p>
                  {agent ? `Raised by ${agent.name}` : "Raised by Pulse"}
                  {hand.jobId ? ` · ${hand.jobId}` : ""}
                  {hand.kind === "message" ? ` · drafted ${rel(byId(d.messages, hand.refId)?.at || NOW)}` : ""}
                </p>
              </div>
              <Chip tone={hand.kind === "plan" || hand.kind === "release" ? "bad" : "warn"} dot>{KIND[hand.kind]}</Chip>
              {hand.jobId && <Btn size="sm" onClick={() => openJob(hand.jobId!, hand.kind === "spec" ? "specs" : hand.kind === "quote" ? "money" : hand.kind === "message" ? "comms" : hand.kind === "plan" ? "visits" : "make")}>Open record</Btn>}
            </header>
            <div className="op-stack">
              {hand.kind === "plan" && <PlanEvidence d={d} id={hand.refId} />}
              {hand.kind === "spec" && <SpecEvidence d={d} id={hand.refId} />}
              {hand.kind === "quote" && <QuoteEvidence d={d} id={hand.refId} />}
              {hand.kind === "message" && <MessageEvidence d={d} id={hand.refId} jobId={hand.jobId} />}
              {hand.kind === "release" && <ReleaseEvidence d={d} jobId={hand.refId} onHold={() => setHeld((h) => [...h, hand.refId])} />}
            </div>
          </Card>
        </div>
      )}

      {heldJobs.length > 0 && (
        <div className="op-callout">
          <div><b>{plural(heldJobs.length, "release")} held for the deposit</b><p>The workshop waits until payment is confirmed.</p></div>
          <Btn size="sm" onClick={() => setHeld([])}>Review again</Btn>
        </div>
      )}

      <Card className="ow-past" title="Decided" meta={`${past.length} on record`} pad={false}>
        {past.length ? (
          <div className="op-scroll">
            <table className="op-table">
              <thead><tr><th>When</th><th>Decision</th><th>What</th><th>By</th><th>Record</th></tr></thead>
              <tbody>
                {past.slice(0, allPast ? past.length : 8).map((p) => {
                  const j = jobOf(d, p.jobId);
                  return (
                    <tr key={p.id} className={j ? "is-click" : undefined} onClick={j ? () => openJob(j.id, "history") : undefined}>
                      <td>{fmtWhen(p.at)}</td>
                      <td><Chip tone={p.verdict === "Approved" ? "ok" : "neutral"}>{p.verdict}</Chip></td>
                      <td>{p.text}</td>
                      <td>{p.by}</td>
                      <td>{j ? <button type="button" className="op-link">{customerOf(d, j).name}</button> : <span className="op-dim">No job</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Nothing decided yet" sub="Approvals and rejections are listed here with who made them." />
        )}
        {past.length > 8 && (
          <div className="ow-more"><Btn size="sm" variant="ghost" onClick={() => setAllPast(!allPast)}>{allPast ? "Show recent only" : `Show all ${past.length}`}</Btn></div>
        )}
      </Card>
    </div>
  );
}
