/* Measurements and specifications: the queue of jobs to measure, review and
   build from, with the form and revision history beside it. */
import { useEffect, useState } from "react";
import "../../styles/ops-office.css";
import { Btn, Chip, Empty, IconBtn, PageHead, type Tone } from "../../components/ui";
import { fmtDay, fmtWhen } from "../clock";
import { CONFIGS, EDGES, FIELD, GLASS_TYPES, PERSON, SHAPES, SPACERS, THICKNESSES } from "../fixtures";
import {
  approvedSpec, byId, currentOrder, customerOf, health, isLive, jobOf, latestMeasurement, liveJobs, measurementsOf, nextAppt,
  pendingSpec, personName, plural, propertyOf, quoteOf, unitErrors, unitWarnings, VISIT_LABEL,
} from "../selectors";
import { actions, getState, goModule, openJob, toast, useOps } from "../store";
import type { GlassUnit, Job, Measurement, OpsData, PersonId } from "../types";
import { BrandTag, cx, Field, GlassArt, Icon, ICON, Rag, Sim, SpecTable, StageChip, UnitDiagram, useFocus } from "../ui";

const STATUS: Record<Measurement["status"], { label: string; tone: Tone }> = {
  submitted: { label: "Awaiting review", tone: "warn" },
  approved: { label: "Approved", tone: "ok" },
  rejected: { label: "Sent back", tone: "bad" },
  superseded: { label: "Superseded", tone: "neutral" },
};

function queues(d: OpsData) {
  const review: Job[] = [], measure: Job[] = [], approved: Job[] = [];
  liveJobs(d).forEach((j) => {
    const latest = latestMeasurement(d, j.id);
    if (pendingSpec(d, j.id)) review.push(j);
    else if (latest?.status === "rejected") measure.push(j);
    else if (approvedSpec(d, j.id)) approved.push(j);
    else if (["enquiry", "measure", "measured"].includes(j.stage)) measure.push(j);
  });
  const due = (a: Job, b: Job) => a.nextDue.localeCompare(b.nextDue);
  return { review: review.sort(due), measure: measure.sort(due), approved: approved.sort(due) };
}

const onDay = (date: string) => fmtDay(date).replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase());

const jobIdFor = (d: OpsData, id?: string) => (jobOf(d, id) ? id! : byId(d.measurements, id)?.jobId || "");

export default function Measure() {
  const { data: d } = useOps();
  const { focus, banner } = useFocus("measure");
  const all = queues(d);
  const only = focus?.ids?.length ? new Set(focus.ids) : null;
  const q = only
    ? { review: all.review.filter((j) => only.has(j.id)), measure: all.measure.filter((j) => only.has(j.id)), approved: all.approved.filter((j) => only.has(j.id)) }
    : all;
  const target = () => jobIdFor(getState().data, focus?.id || focus?.ids?.[0]);
  const [sel, setSel] = useState(() => target() || (q.review[0] || q.measure[0] || q.approved[0])?.id || "");
  useEffect(() => { const t = target(); if (t) setSel(t); }, [focus?.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  const job = jobOf(d, sel) || q.review[0] || q.measure[0] || q.approved[0];

  const group = (title: string, list: Job[], none: string) => (
    <>
      <div className="of-group">{title}<span>{list.length}</span></div>
      {!list.length && <p className="of-none">{none}</p>}
      {list.map((j) => <QueueItem key={j.id} d={d} job={j} on={j.id === job?.id} onPick={() => setSel(j.id)} />)}
    </>
  );

  return (
    <div className="ui-page is-wide">
      <PageHead
        title="Measurements and specifications"
        sub={`${plural(all.measure.length, "job")} to measure · ${plural(all.review.length, "revision")} to review · ${all.approved.length} with an approved specification`}
        actions={<Sim>Photos simulated</Sim>}
      />
      {banner}
      <div className="of-split">
        <nav className="of-panel of-list" aria-label="Measurement queue">
          {group("Awaiting review", q.review, "Nothing waiting on the office.")}
          {group("Awaiting measure", q.measure, "No visits waiting for sizes.")}
          {group("Approved", q.approved, "No approved specifications.")}
        </nav>
        <section className="of-panel of-pane" aria-label="Job specification">
          {job ? <JobPane key={job.id} job={job} /> : <Empty title="No job selected" sub="Jobs appear here once a measure-up is needed." />}
        </section>
      </div>
    </div>
  );
}

function QueueItem({ d, job, on, onPick }: { d: OpsData; job: Job; on: boolean; onPick: () => void }) {
  const latest = latestMeasurement(d, job.id), pend = pendingSpec(d, job.id), ok = approvedSpec(d, job.id), visit = nextAppt(d, job.id);
  const line = pend ? `Revision ${pend.rev} from ${personName(pend.by)}, ${onDay(pend.at)}`
    : latest?.status === "rejected" ? `Sent back: ${latest.reason}`
    : ok ? `Revision ${ok.rev}, ${plural(ok.units.length, "unit")}`
    : visit ? `${VISIT_LABEL[visit.type]} ${onDay(visit.date)} ${visit.start}, ${visit.crew.map(personName).join(" and ")}`
    : "No visit booked";
  return (
    <button type="button" className="of-item" aria-current={on} onClick={onPick}>
      <i className={"op-light is-" + health(d, job).light} title={health(d, job).label} />
      <span className="of-item-main">
        <b>{customerOf(d, job).name}</b>
        <span>{job.title}</span>
        <span>{line}</span>
      </span>
    </button>
  );
}

function JobPane({ job: j }: { job: Job }) {
  const { data: d } = useOps();
  const list = measurementsOf(d, j.id);
  const latest = list[0], pending = pendingSpec(d, j.id), approved = approvedSpec(d, j.id);
  const live = isLive(j);
  const [form, setForm] = useState(() => live && !pending && (!latest || latest.status === "rejected"));
  const [revId, setRevId] = useState("");
  const shown = byId(list, revId) || pending || approved || latest;
  const p = propertyOf(d, j);
  return (
    <>
      <div className="of-title">
        <div>
          <h2>{customerOf(d, j).name}</h2>
          <p>{j.id} · {j.title} · {p.address}, {p.area}</p>
        </div>
        <Btn size="sm" onClick={() => openJob(j.id, "specs")}>Open job</Btn>
      </div>
      <div className="of-chips">
        <StageChip job={j} />
        <Rag d={d} job={j} />
        <BrandTag brand={j.brand} />
        {j.urgency === "emergency" && <Chip tone="bad">Emergency</Chip>}
        <span className="of-reason">{approved ? `Manufacturing specification: revision ${approved.rev}` : "No approved manufacturing specification yet"}</span>
      </div>
      {list.length > 0 && (
        <div className="of-revs" role="group" aria-label="Version history">
          {list.map((m) => (
            <button key={m.id} type="button" className="of-rev" aria-pressed={!form && m.id === shown?.id} onClick={() => { setRevId(m.id); setForm(false); }}>
              <b>Revision {m.rev}</b>
              <Chip tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Chip>
              <small>{personName(m.by)} · {fmtWhen(m.at)}</small>
            </button>
          ))}
          {live && <button type="button" className="of-rev is-new" aria-pressed={form} onClick={() => setForm(true)}><Icon d={ICON.plus} />New revision</button>}
        </div>
      )}
      {form && live ? (
        <MeasureForm job={j} base={latest} onDone={() => { setForm(false); setRevId(""); }} onCancel={list.length ? () => setForm(false) : undefined} />
      ) : shown ? (
        <Review key={shown.id} job={j} m={shown} onRevise={() => setForm(true)} />
      ) : (
        <Empty title="No measurements on this job" sub={live ? "Record the sizes when the visit is done." : "This job is closed."} action={live ? <Btn variant="primary" onClick={() => setForm(true)}>Enter measurements</Btn> : undefined} />
      )}
    </>
  );
}

const FIELDS: [keyof GlassUnit, string][] = [
  ["ref", "name"], ["width", "width"], ["height", "height"], ["qty", "quantity"], ["thickness", "thickness"], ["glass", "glass"],
  ["config", "configuration"], ["spacer", "spacer"], ["edge", "edge"], ["shape", "shape"], ["notes", "notes"],
];
function changes(from: Measurement, to: Measurement) {
  const out: string[] = [];
  to.units.forEach((u) => {
    const old = from.units.find((x) => x.id === u.id);
    if (!old) return out.push(`${u.ref}: added, ${u.width} x ${u.height} mm, quantity ${u.qty}`);
    FIELDS.forEach(([k, label]) => { if (old[k] !== u[k]) out.push(`${u.ref}: ${label} ${old[k] || "blank"} to ${u[k] || "blank"}`); });
  });
  from.units.filter((u) => !to.units.some((x) => x.id === u.id)).forEach((u) => out.push(`${u.ref}: removed`));
  return out;
}

function Review({ job: j, m, onRevise }: { job: Job; m: Measurement; onRevise: () => void }) {
  const { data: d } = useOps();
  const [reason, setReason] = useState("");
  const approved = approvedSpec(d, j.id), order = currentOrder(d, j.id), quote = quoteOf(d, j.id);
  const diff = approved && approved.id !== m.id && m.status === "submitted" ? changes(approved, m) : null;
  const flags = m.units.flatMap((u) => unitWarnings(u).map((w) => `${u.ref}: ${w}`));
  const isSpec = m.status === "approved";
  return (
    <>
      {m.status === "submitted" && (
        <div className="op-callout is-warn">
          <div>
            <b>{approved ? `Revision ${approved.rev} is still the manufacturing specification` : "Nothing can be quoted or made from this until it is approved"}</b>
            <p>{approved ? `Revision ${m.rev} replaces it only if someone approves it.` : `Check revision ${m.rev} against the job, then approve it or send it back.`}</p>
          </div>
        </div>
      )}
      {m.status === "rejected" && (
        <div className="op-callout is-bad">
          <div><b>Sent back by {personName(m.reviewedBy)}</b><p>{m.reason}{approved ? `. Revision ${approved.rev} stays as the manufacturing specification.` : ""}</p></div>
          {isLive(j) && <Btn size="sm" onClick={onRevise}>Enter new revision</Btn>}
        </div>
      )}
      {m.status === "superseded" && <div className="op-callout"><div><b>Kept for the record</b><p>This revision is not used for manufacturing.</p></div></div>}
      {diff && (
        <div className="of-block">
          <h3 className="of-h">What changed from revision {approved!.rev}</h3>
          {diff.length ? <ul className="of-flags">{diff.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="op-dim">No change to the units.</p>}
        </div>
      )}
      <h3 className="of-h">Units <span>{plural(m.units.length, "opening")}, {plural(m.units.reduce((t, u) => t + u.qty, 0), "pane")}</span></h3>
      <SpecTable units={m.units} />
      {flags.length > 0 && (
        <div className="op-callout is-warn"><div><b>Flagged for checking</b><ul className="of-flags">{flags.map((f) => <li key={f}>{f}</li>)}</ul></div></div>
      )}
      <dl className="op-kv">
        <div><dt>Taken by</dt><dd>{personName(m.by)}, {fmtWhen(m.at)}</dd></div>
        <div><dt>Review</dt><dd>{m.reviewedBy ? `${personName(m.reviewedBy)}, ${fmtWhen(m.reviewedAt!)}` : "Not reviewed"}</dd></div>
        <div><dt>Equipment for fitting</dt><dd>{m.equipment.join(", ") || "None listed"}</dd></div>
        <div><dt>Installation notes</dt><dd>{m.installNotes || "None"}</dd></div>
      </dl>
      <div className="of-block">
        <h3 className="of-h">Photos and diagrams <span>{plural(m.photos, "photo")} attached, simulated</span></h3>
        {m.photos ? <Photos kind={j.art} count={m.photos} /> : <p className="op-dim">No photos attached to this revision.</p>}
      </div>
      {m.status === "submitted" && (
        <>
          <div className="of-actions">
            <Btn variant="primary" onClick={() => actions.approveSpec(m.id)}>Approve revision {m.rev}</Btn>
            <Field label="Or send back, saying what to check"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example, confirm the height of unit 2" /></Field>
            <Btn disabled={!reason.trim()} onClick={() => actions.rejectSpec(m.id, reason)}>Send back</Btn>
          </div>
          {!reason.trim() && <p className="of-reason">Send back is available once you say what to check.</p>}
        </>
      )}
      {isSpec && (
        <div className="of-actions">
          {j.stage === "measured" && !quote && <Btn variant="primary" onClick={() => { if (actions.prepareQuote(j.id)) goModule("quotes", { id: j.id }); }}>Prepare quotation</Btn>}
          {quote && <Btn onClick={() => goModule("quotes", { id: j.id })}>Open quotation {quote.xeroRef}</Btn>}
          {order && <Btn onClick={() => goModule("workshop", { id: order.id })}>Open work order {order.id}</Btn>}
        </div>
      )}
      {isSpec && order && order.specRev !== m.rev && (
        <div className="op-callout is-warn">
          <div><b>Work order {order.id} was released from revision {order.specRev}</b><p>Check the workshop is building the right sizes. A wrong size is corrected from the job, which creates a linked remake.</p></div>
          <Btn size="sm" onClick={() => openJob(j.id, "specs")}>Open job</Btn>
        </div>
      )}
    </>
  );
}

function Photos({ kind, count, onAdd, onRemove }: { kind: Job["art"]; count: number; onAdd?: () => void; onRemove?: () => void }) {
  return (
    <div className="of-photos">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="of-photo">
          <GlassArt kind={kind} />
          <span>Photo {i + 1} (simulated)</span>
          {onRemove && i === count - 1 && <IconBtn label={`Remove photo ${i + 1}`} onClick={onRemove}><Icon d={ICON.x} size={12} /></IconBtn>}
        </div>
      ))}
      {onAdd && <button type="button" className="of-photo-add" onClick={onAdd}><Icon d={ICON.camera} />Add photo</button>}
    </div>
  );
}

const blankUnit = (id: string): GlassUnit => ({ id, ref: "", width: 0, height: 0, qty: 1, thickness: "", glass: "", config: "Single pane", spacer: "None", edge: "Cut edge", shape: "Rectangle", notes: "" });
const nextUnitId = (units: GlassUnit[]) => "u" + (Math.max(0, ...units.map((u) => +u.id.replace(/\D/g, "") || 0)) + 1);
const KIT = ["Laser measure", "Step ladder", "Suction lifters", "Glass rack van", "Edge protection", "Template card"];

function MeasureForm({ job: j, base, onDone, onCancel }: { job: Job; base?: Measurement; onDone: () => void; onCancel?: () => void }) {
  const { data: d, ui } = useOps();
  const visit = nextAppt(d, j.id);
  const [units, setUnits] = useState<GlassUnit[]>(() => (base ? base.units.map((u) => ({ ...u })) : [blankUnit("u1")]));
  const [notes, setNotes] = useState(base?.installNotes || "");
  const [equipment, setEquipment] = useState<string[]>(base?.equipment || j.equipment);
  const [extra, setExtra] = useState("");
  const [photos, setPhotos] = useState(0);
  const [by, setBy] = useState<PersonId>(() => [visit?.crew[0], j.glaziers[0], ui.persona, base?.by].find((p) => p && FIELD.includes(p)) || "phil");
  const [tried, setTried] = useState(false);
  const [checked, setChecked] = useState("");

  const kit = [...new Set([...j.equipment, ...equipment, ...KIT])];
  const errors = units.map(unitErrors);
  const warnings = units.map(unitWarnings);
  const bad = errors.findIndex((e) => e.length);
  const flagCount = warnings.flat().length;
  const sig = JSON.stringify(units.map((u) => [u.width, u.height, u.glass, u.thickness, u.config]));
  const patch = (id: string, p: Partial<GlassUnit>) => setUnits((list) => list.map((u) => (u.id === id ? { ...u, ...p } : u)));
  const addEquipment = () => { const v = extra.trim(); if (v && !equipment.includes(v)) setEquipment([...equipment, v]); setExtra(""); };

  const submit = () => {
    setTried(true);
    if (bad >= 0) return toast(`${units[bad].ref || "Unit " + (bad + 1)}: ${errors[bad][0]} is needed`, "bad");
    if (flagCount && checked !== sig) return toast("Confirm the flagged sizes first", "warn");
    if (actions.submitMeasurement(j.id, units.map((u) => ({ ...u, ref: u.ref.trim() })), { installNotes: notes.trim(), equipment, photos, by })) onDone();
  };

  return (
    <>
      <h3 className="of-h">{base ? `New revision ${base.rev + 1}` : "First measurement"} <span>{base ? `Starts from revision ${base.rev}. Earlier revisions are kept.` : "Add one unit for each opening."}</span></h3>
      {approvedSpec(d, j.id) && <div className="op-callout"><div><b>Revision {approvedSpec(d, j.id)!.rev} stays in force</b><p>What you submit here waits for review and does not change the manufacturing specification.</p></div></div>}
      {units.map((u, i) => {
        const e = tried ? errors[i] : [];
        const err = (label: string) => (e.includes(label) ? "Required" : undefined);
        const select = (key: "thickness" | "glass" | "config" | "spacer" | "edge" | "shape", label: string, options: string[], error?: string) => (
          <label className="op-field">
            <span>{label}</span>
            <select value={u[key]} onChange={(ev) => patch(u.id, { [key]: ev.target.value })}>
              {!u[key] && <option value="">Select</option>}
              {[...new Set([...options, ...(u[key] ? [u[key]] : [])])].map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
            {error && <em className="op-bad-text">{error}</em>}
          </label>
        );
        const num = (key: "width" | "height" | "qty", label: string, errLabel: string) => (
          <Field label={label} error={err(errLabel)}>
            <input type="number" inputMode="numeric" min={0} value={u[key] || ""} onChange={(ev) => patch(u.id, { [key]: Math.max(0, Math.round(+ev.target.value || 0)) })} />
          </Field>
        );
        return (
          <fieldset key={u.id} className={cx("of-unit-edit", e.length > 0 && "is-bad")} aria-label={`Unit ${i + 1}`}>
            <div className="of-draw">
              <UnitDiagram u={u} size={128} />
              <span>{u.width && u.height ? `${((u.width * u.height * (u.qty || 0)) / 1e6).toFixed(2)} m² in total` : "Diagram draws from the sizes"}</span>
              <div className="op-btns">
                <Btn size="sm" variant="ghost" onClick={() => setUnits([...units, { ...u, id: nextUnitId(units), ref: u.ref ? u.ref + " copy" : "" }])}>Duplicate</Btn>
                <Btn size="sm" variant="ghost" disabled={units.length === 1} onClick={() => setUnits(units.filter((x) => x.id !== u.id))}>Remove</Btn>
              </div>
              {units.length === 1 && <span className="of-reason">A job needs at least one unit.</span>}
            </div>
            <div className="of-fields">
              <label className="op-field is-full"><span>Opening name</span><input value={u.ref} placeholder="For example, kitchen side window" onChange={(ev) => patch(u.id, { ref: ev.target.value })} />{err("Name the opening") && <em className="op-bad-text">Required</em>}</label>
              {num("width", "Width, mm", "Width in mm")}
              {num("height", "Height, mm", "Height in mm")}
              {num("qty", "Quantity", "Quantity")}
              {select("glass", "Glass type", GLASS_TYPES, err("Glass type"))}
              {select("thickness", "Thickness", THICKNESSES, err("Thickness"))}
              {select("config", "Unit configuration", CONFIGS)}
              {select("spacer", "Spacer", SPACERS, err("Spacer for a double-glazed unit"))}
              {select("edge", "Edge finishing", EDGES)}
              {select("shape", "Shape", SHAPES)}
              <label className="op-field is-full"><span>Unit notes</span><input value={u.notes} placeholder="Cut-outs, templates, handling" onChange={(ev) => patch(u.id, { notes: ev.target.value })} /></label>
              {(warnings[i].length > 0 || e.length > 0) && (
                <ul className="of-flags is-full" aria-live="polite">
                  {e.length > 0 && <li className="is-bad">Still needed: {e.join(", ")}</li>}
                  {warnings[i].map((w) => <li key={w}>{w}</li>)}
                </ul>
              )}
            </div>
          </fieldset>
        );
      })}
      <div><Btn size="sm" variant="dashed" icon={<Icon d={ICON.plus} />} onClick={() => setUnits([...units, blankUnit(nextUnitId(units))])}>Add another unit</Btn></div>
      <div className="op-form">
        <Field label="Measured by"><select value={by} onChange={(e) => setBy(e.target.value as PersonId)}>{FIELD.map((p) => <option key={p} value={p}>{PERSON[p].name}</option>)}</select></Field>
        <div className="op-field">
          <span>Add other equipment</span>
          <div className="op-btns" style={{ flexWrap: "nowrap" }}>
            <input className="op-input" aria-label="Other equipment" value={extra} onChange={(e) => setExtra(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addEquipment()} />
            <Btn size="sm" onClick={addEquipment} disabled={!extra.trim()}>Add</Btn>
          </div>
        </div>
        <Field label="Installation notes" wide><textarea rows={3} value={notes} placeholder="Access, parking, times, anything the fitters need" onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
      <div className="of-block">
        <h3 className="of-h">Equipment needed</h3>
        <div className="of-chips">
          {kit.map((k) => <Btn key={k} size="sm" on={equipment.includes(k)} aria-pressed={equipment.includes(k)} onClick={() => setEquipment(equipment.includes(k) ? equipment.filter((x) => x !== k) : [...equipment, k])}>{k}</Btn>)}
        </div>
      </div>
      <div className="of-block">
        <h3 className="of-h">Site photos <span>Simulated, no files are uploaded</span></h3>
        <Photos kind={j.art} count={photos} onAdd={() => setPhotos(photos + 1)} onRemove={() => setPhotos(photos - 1)} />
      </div>
      {flagCount > 0 && (
        <label className="op-callout is-warn of-check">
          <input type="checkbox" checked={checked === sig} onChange={(e) => setChecked(e.target.checked ? sig : "")} />
          <span>I have checked the {plural(flagCount, "flagged item")} above and the figures are correct.</span>
        </label>
      )}
      <div className="of-actions">
        <Btn variant="primary" onClick={submit}>Submit for review</Btn>
        {onCancel && <Btn variant="ghost" onClick={onCancel}>Cancel</Btn>}
      </div>
    </>
  );
}
