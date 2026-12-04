/* Every job on one record, as a board by stage or a sortable list. */
import { useEffect, useState } from "react";
import { Btn, Chip, Empty, PageHead, SearchField, Seg } from "../../components/ui";
import { fmtWhen } from "../clock";
import { BRANDS } from "../fixtures";
import { openJob, setUi, useOps } from "../store";
import { byUrgency, customerOf, health, jobValue, liveJobs, money, personName, plural, propertyOf, STAGE_LABEL, stageIndex, stageSummary } from "../selectors";
import { BrandTag, cx, Rag, stageStep, useFocus } from "../ui";
import type { Job } from "../types";
import "../../styles/ops-core.css";

type Sort = "urgency" | "customer" | "stage" | "value" | "due";

export default function Jobs() {
  const { data: d, ui } = useOps();
  const { focus, banner } = useFocus("jobs");
  const [view, setView] = useState("board");
  const [q, setQ] = useState("");
  const [brand, setBrand] = useState("all");
  const [who, setWho] = useState("all");
  const [light, setLight] = useState("all");
  const [done, setDone] = useState(false);
  const [sort, setSort] = useState<Sort>("urgency");
  useEffect(() => { if (focus?.ids) { setView("list"); setDone(true); } if (focus?.id) openJob(focus.id); }, [focus?.seq]);

  const match = (j: Job) => {
    if (focus?.ids) return focus.ids.includes(j.id);
    const c = customerOf(d, j), p = propertyOf(d, j);
    const text = `${j.id} ${c.name} ${j.title} ${j.service} ${p.address} ${p.area}`.toLowerCase();
    return (!q || text.includes(q.toLowerCase())) && (brand === "all" || j.brand === brand) && (who === "all" || j.ownerId === who || j.glaziers.includes(who as Job["ownerId"])) && (light === "all" || health(d, j).light === light);
  };
  const compare: Record<Sort, (a: Job, b: Job) => number> = {
    urgency: byUrgency(d),
    customer: (a, b) => customerOf(d, a).name.localeCompare(customerOf(d, b).name),
    stage: (a, b) => stageIndex(a.stage) - stageIndex(b.stage),
    value: (a, b) => jobValue(d, b) - jobValue(d, a),
    due: (a, b) => a.nextDue.localeCompare(b.nextDue),
  };
  const list = d.jobs.filter((j) => (done || (j.stage !== "complete" && !j.cancelled)) && match(j)).sort(compare[sort]);
  const columns = stageSummary(d).map((s) => ({ ...s, jobs: s.jobs.filter(match) }));
  const filtered = q || brand !== "all" || who !== "all" || light !== "all";

  return (
    <div className="ui-page jb">
      <PageHead
        title="Jobs"
        sub={`${plural(liveJobs(d).length, "live job")} · ${money(liveJobs(d).reduce((t, j) => t + jobValue(d, j), 0))} in hand, inc VAT`}
        actions={<Btn variant="primary" onClick={() => setUi({ enquiryForm: true })}>New enquiry</Btn>}
      />
      {banner}
      <div className="jb-bar">
        <Seg size="sm" label="Layout" value={view} onPick={setView} items={[{ id: "board", label: "Board" }, { id: "list", label: "List" }]} />
        <SearchField value={q} onChange={setQ} placeholder="Customer, address or job number" />
        <select aria-label="Brand" value={brand} onChange={(e) => setBrand(e.target.value)}><option value="all">All brands</option>{Object.entries(BRANDS).map(([id, b]) => <option key={id} value={id}>{b.name}</option>)}</select>
        <select aria-label="Person" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="all">Everyone</option><option value={ui.persona}>Mine</option>
          {["ali", "danielle", "phil", "sean", "aoife", "niamh", "mark"].filter((p) => p !== ui.persona).map((p) => <option key={p} value={p}>{personName(p)}</option>)}
        </select>
        <select aria-label="Traffic light" value={light} onChange={(e) => setLight(e.target.value)}><option value="all">Any status</option><option value="red">Red</option><option value="amber">Amber</option><option value="green">Green</option></select>
        {view === "list" && <label className="jb-check"><input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} /> Include completed and cancelled</label>}
        {filtered && <Btn size="sm" variant="ghost" onClick={() => { setQ(""); setBrand("all"); setWho("all"); setLight("all"); }}>Clear filters</Btn>}
      </div>

      {view === "board" ? (
        <div className="jb-board">
          {columns.map((c) => (
            <section key={c.id} className="jb-col">
              <header><b>{c.label}</b><span>{c.jobs.length}</span></header>
              {c.id === "complete" && <p className="op-dim">Last 7 days</p>}
              {c.jobs.map((j) => {
                const step = stageStep(d, j);
                return (
                  <article key={j.id} className={cx("jb-card", "is-" + health(d, j).light)}>
                    <button type="button" className="jb-open" onClick={() => openJob(j.id)}>
                      <b>{customerOf(d, j).name}</b>
                      <span>{j.title}</span>
                      <span className="op-dim">{j.id} · {propertyOf(d, j).area}</span>
                    </button>
                    <div className="op-btns"><Rag d={d} job={j} /><BrandTag brand={j.brand} />{j.urgency === "emergency" && <Chip tone="bad">Emergency</Chip>}</div>
                    {j.stage !== "complete" && <p className="jb-next">{j.nextAction}<em>{personName(j.ownerId)} · {fmtWhen(j.nextDue)}</em></p>}
                    {step && <Btn size="sm" onClick={step.run}>{step.label}</Btn>}
                  </article>
                );
              })}
              {!c.jobs.length && <p className="jb-none">No jobs</p>}
            </section>
          ))}
        </div>
      ) : !list.length ? <Empty title="No jobs match" /> : (
        <div className="op-scroll">
          <table className="op-table jb-table">
            <thead><tr>
              {([["customer", "Customer"], ["stage", "Stage"], ["urgency", "Status"], ["due", "Next action and deadline"], ["value", "Value"]] as [Sort, string][]).map(([k, label]) => (
                <th key={k} aria-sort={sort === k ? "ascending" : "none"}><button type="button" onClick={() => setSort(k)}>{label}{sort === k ? " ↓" : ""}</button></th>
              ))}
              <th>Owner</th>
            </tr></thead>
            <tbody>{list.map((j) => (
              <tr key={j.id} onClick={() => openJob(j.id)}>
                <td><button type="button" className="op-link" onClick={() => openJob(j.id)}>{customerOf(d, j).name}</button><em>{j.id} · {j.title}</em></td>
                <td>{j.cancelled ? "Cancelled" : STAGE_LABEL[j.stage]}</td>
                <td><Rag d={d} job={j} /></td>
                <td>{j.stage === "complete" ? "Completed" : j.nextAction}<em>{fmtWhen(j.nextDue)}</em></td>
                <td>{money(jobValue(d, j))}</td>
                <td>{personName(j.ownerId)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
