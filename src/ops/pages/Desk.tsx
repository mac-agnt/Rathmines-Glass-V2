/* Customer Desk: every call, missed call and email across the three brands,
   with the customer's history beside the message. */
import { useEffect, useState } from "react";
import { Btn, Chip, Empty, PageHead, SearchField, Seg } from "../../components/ui";
import { fmtWhen, NOW, ms, rel } from "../clock";
import { BRANDS } from "../fixtures";
import { actions, classify, findDuplicate, goModule, openCustomer, openJob, setUi, useOps } from "../store";
import { byId, liveJobs, personName, plural } from "../selectors";
import { BrandTag, cx, Field, Icon, ICON, JobRow, MessageCard, OfficeSelect, Sim, useFocus } from "../ui";
import type { BrandId, Enquiry, OpsData, Urgency } from "../types";
import "../../styles/ops-core.css";

const CHANNEL = { phone: "Phone", missed: "Missed call", email: "Email", overflow: "Overflow assistant" } as const;
const CH_ICON = { phone: ICON.phone, missed: ICON.missed, email: ICON.mail, overflow: ICON.overflow };
const open = (e: Enquiry) => e.status === "new" || e.status === "callback";
const URGENCY = { emergency: ["bad", "Emergency"], urgent: ["warn", "Urgent"], standard: ["neutral", "Standard"] } as const;

export default function Desk() {
  const { data: d } = useOps();
  const { focus, banner } = useFocus("desk");
  const [tab, setTab] = useState("open");
  const [brand, setBrand] = useState("all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState("");
  const [reading, setReading] = useState(false);
  useEffect(() => {
    if (focus?.id) { setSel(focus.id); setReading(true); setTab("all"); }
    else if (focus?.ids) { setTab("all"); setSel(focus.ids[0] || ""); }
  }, [focus?.seq]);

  const rank = { emergency: 0, urgent: 1, standard: 2 };
  const list = d.enquiries
    .filter((e) => (focus?.ids ? focus.ids.includes(e.id) : tab === "all" || (tab === "open" ? open(e) : e.channel === tab)) && (brand === "all" || e.brand === brand) && (!q || `${e.name} ${e.subject} ${e.phone} ${e.location}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => Number(open(b)) - Number(open(a)) || rank[a.urgency] - rank[b.urgency] || b.at.localeCompare(a.at));
  const current = byId(d.enquiries, sel) || list[0];
  const waiting = d.enquiries.filter(open);

  return (
    <div className="ui-page cd">
      <PageHead
        title="Customer Desk"
        sub={`${plural(waiting.length, "enquiry", "enquiries")} waiting · ${waiting.filter((e) => e.channel === "missed").length} missed calls to return · three brands, one queue`}
        actions={<Btn variant="primary" onClick={() => setUi({ enquiryForm: true })}>Record phone enquiry</Btn>}
      />
      {banner}
      <div className="cd-sim">
        <Sim>Telephony and email are simulated and unverified</Sim>
        <Btn size="sm" variant="ghost" onClick={() => { const id = actions.simulateEmergencyCall(); setSel(id); setTab("open"); setReading(true); }}>Simulate smashed shopfront call</Btn>
        <Btn size="sm" variant="ghost" onClick={() => { actions.simulateMissedCall(); setTab("open"); setSel(""); }}>Simulate missed call</Btn>
      </div>
      <div className={cx("cd-split", reading && "is-reading")}>
        <aside className="cd-inbox" aria-label="Enquiries">
          <Seg size="sm" label="Queue" value={tab} onPick={(t) => { setTab(t); setSel(""); setUi({ focus: null }); }} items={[{ id: "open", label: "Waiting" }, { id: "missed", label: "Missed" }, { id: "phone", label: "Calls" }, { id: "email", label: "Email" }, { id: "overflow", label: "Overflow" }, { id: "all", label: "All" }]} />
          <div className="cd-filters">
            <SearchField value={q} onChange={setQ} placeholder="Name, number or street" />
            <select aria-label="Brand" value={brand} onChange={(e) => setBrand(e.target.value)}><option value="all">All brands</option>{Object.entries(BRANDS).map(([id, b]) => <option key={id} value={id}>{b.short}</option>)}</select>
          </div>
          <div className="cd-list">
            {!list.length && <Empty title="Nothing here" sub="Try another queue." />}
            {list.map((e) => {
              const late = open(e) && !!e.callbackDue && ms(e.callbackDue) < ms(NOW);
              return (
                <button key={e.id} type="button" className={cx("cd-item", current?.id === e.id && "is-on", !open(e) && "is-done")} onClick={() => { setSel(e.id); setReading(true); }}>
                  <Icon d={CH_ICON[e.channel]} />
                  <span>
                    <b>{e.name}</b>
                    <em>{e.subject}</em>
                    <span className="op-btns">
                      {e.urgency !== "standard" && <Chip tone={URGENCY[e.urgency][0]}>{URGENCY[e.urgency][1]}</Chip>}
                      {late && <Chip tone="bad">Callback overdue</Chip>}
                      {!open(e) && <Chip tone="ok">{e.jobId ? e.jobId : "Closed"}</Chip>}
                      <BrandTag brand={e.brand} />
                    </span>
                  </span>
                  <time>{rel(e.at)}</time>
                </button>
              );
            })}
          </div>
          <div className="cd-overflow">
            <b>Overflow assistant <Chip tone="info">Proposed enhancement</Chip></b>
            <p>When both managers are on calls, an assistant could take the caller's details and leave a callback task. It is not connected to any phone line. The overflow item in this queue shows what it would capture.</p>
          </div>
        </aside>
        {current ? <Detail key={current.id} d={d} e={current} back={() => setReading(false)} /> : <div className="cd-detail"><Empty title="Pick an enquiry" /></div>}
      </div>
    </div>
  );
}

function replyFor(e: Enquiry, from: string) {
  const first = e.name.split(" ")[0];
  const body = e.urgency === "emergency"
    ? "We have your report and are treating it as an emergency. Please keep people clear of the broken glass. I am checking which glazier can reach you and will confirm a time by phone."
    : e.service === "Unknown"
      ? "Sorry we missed your call. When would suit for us to ring you back, and what can we help with?"
      : `Thanks for getting in touch about ${e.service.toLowerCase()}. The next step is a measure-up. ${e.availability ? `You mentioned ${e.availability.toLowerCase()}, so I will suggest a time to match.` : "Which days suit you best?"}`;
  return `Hi ${first},\n\n${body}\n\nThanks,\n${from}\n${BRANDS[e.brand].name}`;
}

function Detail({ d, e, back }: { d: OpsData; e: Enquiry; back: () => void }) {
  const { ui: { persona } } = useOps();
  const [reply, setReply] = useState("");
  const [outcome, setOutcome] = useState("");
  const [urgency, setUrgency] = useState<Urgency>(e.urgency);
  const [brand, setBrand] = useState<BrandId>(e.brand);
  const [linkTo, setLinkTo] = useState("");
  const advice = classify(`${e.subject} ${e.body}`);
  const customer = byId(d.customers, e.customerId) || findDuplicate(d, e);
  const jobs = customer ? d.jobs.filter((j) => j.customerId === customer.id) : [];
  const related = d.enquiries.filter((x) => x.id !== e.id && ((customer && x.customerId === customer.id) || (e.phone && x.phone === e.phone)));
  const msgs = d.messages.filter((m) => m.enquiryId === e.id || (e.jobId && m.jobId === e.jobId));
  const job = byId(d.jobs, e.jobId);
  const emergency = (job ? job.urgency : urgency) === "emergency";
  const dispatch = () => {
    const id = e.jobId || actions.convertEnquiry(e.id, { urgency: "emergency", brand, service: "Emergency glazing" });
    if (!id) return;
    actions.proposeEmergency(id);
    goModule("schedule", { id });
  };

  return (
    <>
      <article className="cd-detail">
        <div className="cd-back"><Btn size="sm" variant="ghost" onClick={back}>Back to the queue</Btn></div>
        <header>
          <h2>{e.subject}</h2>
          <p className="op-dim">{CHANNEL[e.channel]} · {fmtWhen(e.at)} · {e.name}{e.phone ? " · " + e.phone : ""}{e.email ? " · " + e.email : ""}</p>
          <div className="op-btns"><Chip tone={URGENCY[e.urgency][0]} dot>{URGENCY[e.urgency][1]}</Chip><Chip>{e.service}</Chip><BrandTag brand={e.brand} /></div>
        </header>
        <p className="cd-body">{e.body}</p>
        <dl className="op-kv">
          <div><dt>Location</dt><dd>{e.location || "Not captured"}</dd></div>
          <div><dt>Availability</dt><dd>{e.availability || "Not captured"}</dd></div>
          <div><dt>Callback due</dt><dd>{e.callbackDue && open(e) ? fmtWhen(e.callbackDue) : "None"}</dd></div>
          <div><dt>Owner</dt><dd><OfficeSelect value={e.ownerId} onChange={(o) => actions.assignEnquiry(e.id, o)} /></dd></div>
        </dl>
        {e.captured && (
          <div className="op-callout">
            <div><b>Captured by the overflow assistant (simulated)</b>{e.captured.map(([k, v]) => <p key={k}>{k}: {v}</p>)}</div>
          </div>
        )}
        <div className={cx("op-callout", advice.urgency === "emergency" && "is-bad")}>
          <div>
            <b>Triage: {advice.urgency === "emergency" ? "treat as an emergency" : advice.urgency === "urgent" ? "urgent, not an emergency" : "standard enquiry"}</b>
            <p>{advice.why} Suggested service: {advice.service}. Suggested by the Enquiry Agent; you decide.</p>
          </div>
          {emergency && !(job && d.appointments.some((a) => a.jobId === job.id && a.status !== "cancelled")) && <Btn variant="primary" onClick={dispatch}>{e.jobId ? "Prepare dispatch plan" : "Create job and plan dispatch"}</Btn>}
        </div>

        {job ? (
          <div className="op-section"><h4>Job</h4><div className="op-list"><JobRow d={d} job={job} onOpen={() => openJob(job.id)} /></div></div>
        ) : (
          <div className="op-section">
            <h4>Turn into a job</h4>
            <div className="op-form is-inline">
              <Field label="Urgency"><select value={urgency} onChange={(x) => setUrgency(x.target.value as Urgency)}><option value="standard">Standard</option><option value="urgent">Urgent</option><option value="emergency">Emergency</option></select></Field>
              <Field label="Brand"><select value={brand} onChange={(x) => setBrand(x.target.value as BrandId)}>{Object.entries(BRANDS).map(([id, b]) => <option key={id} value={id}>{b.name}</option>)}</select></Field>
              <Btn variant={emergency ? "secondary" : "primary"} onClick={() => { const id = actions.convertEnquiry(e.id, { urgency, brand, service: e.service === "Unknown" ? advice.service : e.service }); if (id) openJob(id); }}>Create job</Btn>
            </div>
            {jobs.length > 0 && (
              <div className="op-form is-inline" style={{ marginTop: 10 }}>
                <Field label="Or add to an existing job"><select value={linkTo} onChange={(x) => setLinkTo(x.target.value)}><option value="">Choose</option>{jobs.map((j) => <option key={j.id} value={j.id}>{j.id} · {j.title}</option>)}</select></Field>
                <Btn disabled={!linkTo} onClick={() => actions.linkEnquiry(e.id, linkTo)}>Link</Btn>
              </div>
            )}
          </div>
        )}

        <div className="op-section">
          <h4>Reply</h4>
          {reply ? (
            <>
              <textarea className="cd-reply" rows={8} value={reply} onChange={(x) => setReply(x.target.value)} aria-label="Reply" />
              <div className="op-btns">
                <Btn variant="primary" onClick={() => { if (actions.sendReply(e.id, reply)) setReply(""); }}>Approve and send</Btn>
                <Btn variant="ghost" onClick={() => setReply("")}>Discard</Btn>
                <Sim>Simulated send</Sim>
              </div>
            </>
          ) : <Btn onClick={() => setReply(replyFor(e, personName(persona)))}>Draft reply with the Enquiry Agent</Btn>}
          {msgs.map((m) => <MessageCard key={m.id} id={m.id} />)}
        </div>

        {open(e) && (
          <div className="op-section">
            <h4>Callback</h4>
            <div className="op-form is-inline">
              <Field label="What was agreed"><input value={outcome} onChange={(x) => setOutcome(x.target.value)} placeholder="Spoke to them, measure-up to follow" /></Field>
              <Btn disabled={!outcome.trim()} onClick={() => actions.completeCallback(e.id, outcome)}>Close callback</Btn>
            </div>
          </div>
        )}
      </article>

      <aside className="cd-context" aria-label="Customer">
        {customer ? (
          <>
            <h3>{customer.name}</h3>
            <p className="op-dim">{customer.type} · {customer.phone}</p>
            {!e.customerId && <div className="op-callout is-warn"><div><b>Possible duplicate</b><p>Details match this customer. Creating a job reuses the record.</p></div></div>}
            <Btn size="sm" onClick={() => openCustomer(customer.id)}>Open customer record</Btn>
            <h4>Properties</h4>
            {d.properties.filter((p) => p.customerId === customer.id).map((p) => <p key={p.id} className="op-body">{p.address}, {p.area}</p>)}
            <h4>Jobs</h4>
            {jobs.length ? <div className="op-list">{jobs.map((j) => <JobRow key={j.id} d={d} job={j} onOpen={() => openJob(j.id)} right={<BrandTag brand={j.brand} />} meta={`${j.id} · ${liveJobs(d).includes(j) ? j.nextAction : "Closed"}`} />)}</div> : <p className="op-dim">No jobs yet.</p>}
            {related.length > 0 && <><h4>Earlier contact</h4>{related.map((x) => <p key={x.id} className="op-body">{fmtWhen(x.at)} · {x.subject}</p>)}</>}
          </>
        ) : (
          <>
            <h3>{e.name}</h3>
            <p className="op-dim">No existing record matches this phone, email or name.</p>
            <p className="op-body">A customer record is created with the job.</p>
          </>
        )}
      </aside>
    </>
  );
}
