/* Customers: one record per customer across Rathmines Glass, Mirrors Dublin and
   Slim Glaze Heritage. A directory beside the whole history of one record. */
import { useEffect, useMemo, useState } from "react";
import "../../styles/ops-office.css";
import { Avatar, Btn, Chip, Empty, PageHead, SearchField, Seg } from "../../components/ui";
import { daysBetween, fmtDay, fmtWhen, ms, NOW, TODAY } from "../clock";
import { BRANDS } from "../fixtures";
import {
  byId, health, isLive, jobValue, money, outstanding, personName, plural, quoteTotals, STAGE_LABEL,
} from "../selectors";
import { actions, getState, goModule, openJob, setUi, useOps } from "../store";
import type { BrandId, Customer, Enquiry, OpsData } from "../types";
import { BrandTag, JobRow, MessageCard, useFocus } from "../ui";

interface Rec {
  id: string;
  ids: string[];
  main: Customer;
  names: string[];
  brands: BrandId[];
  jobs: OpsData["jobs"];
  properties: OpsData["properties"];
  enquiries: Enquiry[];
  quotes: OpsData["quotes"];
  invoices: OpsData["invoices"];
  payments: OpsData["payments"];
  messages: OpsData["messages"];
  tasks: OpsData["tasks"];
  due: number;
  actions: number;
  last: string;
  search: string;
}

const digits = (s: string) => s.replace(/\D/g, "");
const keys = (c: { phone: string; email: string; name: string }) =>
  [digits(c.phone).length > 6 && "p:" + digits(c.phone), c.email.trim() && "e:" + c.email.trim().toLowerCase(), c.name.trim().length > 3 && "n:" + c.name.trim().toLowerCase()].filter(Boolean) as string[];

const waiting = (e: Enquiry) => e.status === "new" || e.status === "callback";

/** Entries sharing a phone, email or name are folded into one record. */
function records(d: OpsData): Rec[] {
  const groups: Customer[][] = [];
  const seen = new Map<string, Customer[]>();
  d.customers.forEach((c) => {
    let g = keys(c).map((k) => seen.get(k)).find(Boolean);
    if (!g) groups.push((g = []));
    g.push(c);
    keys(c).forEach((k) => seen.set(k, g!));
  });
  return groups.map((g) => {
    const ids = g.map((c) => c.id);
    const mine = new Set(g.flatMap(keys));
    const jobs = d.jobs.filter((j) => ids.includes(j.customerId)).sort((a, b) => Number(isLive(b)) - Number(isLive(a)) || (b.at.enquiry || "").localeCompare(a.at.enquiry || ""));
    const jobIds = new Set(jobs.map((j) => j.id));
    const enquiries = d.enquiries.filter((e) => (e.customerId && ids.includes(e.customerId)) || (e.jobId && jobIds.has(e.jobId)) || (!e.customerId && !e.jobId && keys(e).some((k) => mine.has(k)))).sort((a, b) => b.at.localeCompare(a.at));
    const enquiryIds = new Set(enquiries.map((e) => e.id));
    const invoices = d.invoices.filter((i) => jobIds.has(i.jobId));
    const payments = d.payments.filter((p) => jobIds.has(p.jobId)).sort((a, b) => b.at.localeCompare(a.at));
    const messages = d.messages.filter((m) => m.status !== "discarded" && ((m.customerId && ids.includes(m.customerId)) || (m.jobId && jobIds.has(m.jobId)) || (m.enquiryId && enquiryIds.has(m.enquiryId)))).sort((a, b) => b.at.localeCompare(a.at));
    const tasks = d.tasks.filter((t) => t.status === "open" && ((t.jobId && jobIds.has(t.jobId)) || (t.enquiryId && enquiryIds.has(t.enquiryId)))).sort((a, b) => a.due.localeCompare(b.due));
    const properties = d.properties.filter((p) => ids.includes(p.customerId));
    const brands = [...new Set([...jobs.map((j) => j.brand), ...enquiries.map((e) => e.brand)])];
    const due = invoices.filter((i) => i.status === "requested" && jobs.some((j) => j.id === i.jobId && !j.cancelled)).reduce((t, i) => t + i.amount, 0);
    const actionCount = tasks.length + messages.filter((m) => m.status === "draft").length + enquiries.filter((e) => waiting(e) && !tasks.some((t) => t.enquiryId === e.id)).length + jobs.filter((j) => isLive(j) && j.missing.length).length;
    const last = [...jobs.flatMap((j) => Object.values(j.at) as string[]), ...enquiries.map((e) => e.at), ...messages.map((m) => m.at), ...payments.map((p) => p.at)].sort().pop() || "";
    const main = g[0];
    const search = [...g.flatMap((c) => [c.name, c.contact, c.phone, c.email, digits(c.phone)]), ...properties.map((p) => `${p.address} ${p.area}`), ...jobs.map((j) => `${j.id} ${j.title}`)].join(" ").toLowerCase();
    return { id: main.id, ids, main, names: [...new Set(g.map((c) => c.name))], brands, jobs, properties, enquiries, quotes: d.quotes.filter((q) => jobIds.has(q.jobId)), invoices, payments, messages, tasks, due, actions: actionCount, last, search };
  }).filter((r) => r.jobs.length || r.enquiries.length || r.messages.length);
}

/** Links arrive with a customer id or a job id. */
const recordFor = (list: Rec[], id?: string) => (id ? list.find((r) => r.ids.includes(id) || r.jobs.some((j) => j.id === id)) : undefined);

const order = (a: Rec, b: Rec) =>
  Number(b.jobs.some(isLive) || b.actions > 0) - Number(a.jobs.some(isLive) || a.actions > 0) || b.actions - a.actions || b.last.localeCompare(a.last);

export default function Customers() {
  const { data: d } = useOps();
  const { focus, banner } = useFocus("customers");
  const all = useMemo(() => records(d).sort(order), [d]);
  const target = () => recordFor(records(getState().data), focus?.id || focus?.ids?.[0])?.id || "";
  const [sel, setSel] = useState(() => target() || records(getState().data).sort(order)[0]?.id || "");
  const [text, setText] = useState("");
  const [brand, setBrand] = useState("all");
  const [only, setOnly] = useState("all");
  useEffect(() => { const t = target(); if (t) { setSel(t); setText(""); setBrand("all"); setOnly("all"); } }, [focus?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const focused = focus?.ids?.length ? new Set(focus.ids.map((id) => recordFor(all, id)?.id)) : null;
  const needle = text.trim().toLowerCase();
  const match = (r: Rec) =>
    (!focused || focused.has(r.id)) && (!needle || r.search.includes(needle)) &&
    (only === "all" || (only === "action" ? r.actions > 0 || r.due > 0 : only === "live" ? r.jobs.some(isLive) : r.brands.length > 1));
  const base = all.filter(match);
  const list = base.filter((r) => brand === "all" || r.brands.includes(brand as BrandId));
  const record = all.find((r) => r.ids.includes(sel)) || list[0];
  const clear = () => { setText(""); setBrand("all"); setOnly("all"); setUi({ focus: null }); };

  return (
    <div className="ui-page is-wide">
      <PageHead
        title="Customers"
        sub={`${plural(all.length, "customer")}, one record each · ${all.filter((r) => r.jobs.some(isLive)).length} with live work · ${all.filter((r) => r.actions > 0).length} with an open action · ${all.filter((r) => r.brands.length > 1).length} using more than one brand`}
        actions={<Btn variant="primary" onClick={() => setUi({ enquiryForm: true })}>New enquiry</Btn>}
      >
        <Seg label="Brand" value={brand} onPick={setBrand} items={[{ id: "all", label: "All brands", count: base.length }, ...(Object.keys(BRANDS) as BrandId[]).map((b) => ({ id: b, label: BRANDS[b].short, color: BRANDS[b].colour, count: base.filter((r) => r.brands.includes(b)).length }))]} />
      </PageHead>
      {banner}
      <div className="of-split">
        <div className="of-panel of-dir">
          <div className="of-dir-tools">
            <SearchField value={text} onChange={setText} placeholder="Name, phone, address or job" />
            <Seg label="Show" size="sm" value={only} onPick={setOnly} items={[{ id: "all", label: "All" }, { id: "action", label: "Needs action" }, { id: "live", label: "Live" }, { id: "multi", label: "Multi-brand" }]} />
          </div>
          <nav className="of-list" aria-label="Customer directory">
            {!list.length && <Empty title="No customer matches" sub="Try a shorter search or another brand." action={<Btn size="sm" onClick={clear}>Clear filters</Btn>} />}
            {list.map((r) => {
              const live = r.jobs.filter(isLive);
              return (
                <button key={r.id} type="button" className="of-item" aria-current={r.id === record?.id} onClick={() => setSel(r.id)}>
                  <Avatar name={r.main.name} size={30} />
                  <span className="of-item-main">
                    <b>{r.main.name}</b>
                    <span>{live.length ? `${plural(live.length, "live job")}, ${STAGE_LABEL[live[0].stage].toLowerCase()}` : r.jobs.length ? plural(r.jobs.length, "past job") : "Enquiry only"}</span>
                  </span>
                  <span className="of-item-end">
                    <span className="of-dots">{r.brands.map((b) => <i key={b} style={{ background: BRANDS[b].colour }} title={BRANDS[b].short} />)}</span>
                    <small>{r.actions ? plural(r.actions, "action") : r.due ? money(r.due) + " due" : ""}</small>
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
        <section className="of-panel of-pane" aria-label="Customer record">
          {record ? <Record key={record.id} d={d} r={record} /> : <Empty title="No customer selected" />}
        </section>
      </div>
    </div>
  );
}

function Record({ d, r }: { d: OpsData; r: Rec }) {
  const c = r.main;
  const [allJobs, setAllJobs] = useState(false);
  const [title, setTitle] = useState("");
  const paid = r.payments.reduce((t, p) => t + p.amount, 0);
  const toCome = r.jobs.reduce((t, j) => t + (isLive(j) ? outstanding(d, j) : 0), 0);
  const live = r.jobs.filter(isLive);
  const drafts = r.messages.filter((m) => m.status === "draft");
  const unanswered = r.enquiries.filter(waiting);
  const open = r.invoices.filter((i) => i.status === "requested" && r.jobs.some((j) => j.id === i.jobId && !j.cancelled));
  const jobs = allJobs ? r.jobs : r.jobs.slice(0, 6);
  /* An inbound email that is also the enquiry is shown once, as the enquiry. */
  const comms = r.messages.filter((m) => m.status !== "draft" && !(m.direction === "in" && r.enquiries.some((e) => e.id === m.enquiryId && e.body === m.body)));
  const nothing = !live.length && !r.tasks.length && !drafts.length && !unanswered.length && !open.length;
  const addTask = () => { if (actions.addTask({ title, ownerId: live[0]?.ownerId || getState().ui.persona, due: `${TODAY}T17:00`, jobId: (live[0] || r.jobs[0])?.id })) setTitle(""); };

  return (
    <>
      <div className="of-title">
        <div className="op-btns" style={{ flexWrap: "nowrap", alignItems: "center", gap: 12 }}>
          <Avatar name={c.name} size={42} />
          <div>
            <h2>{c.name}</h2>
            <p>{c.type} · {c.contact !== c.name ? c.contact + " · " : ""}{c.phone || "No phone"}{c.email ? " · " + c.email : ""}</p>
          </div>
        </div>
      </div>
      <div className="of-chips">
        {r.brands.map((b) => <BrandTag key={b} brand={b} />)}
        {r.brands.length > 1 && <Chip tone="accent">One record across {r.brands.length} brands</Chip>}
        {r.ids.length > 1 && <Chip>{r.ids.length} matching entries merged{r.names.length > 1 ? `: ${r.names.join(", ")}` : ""}</Chip>}
      </div>
      <div className="of-figs">
        <div className="ui-stat"><span className="ui-stat-label">Jobs</span><b className="ui-stat-value">{r.jobs.length}</b><span className="ui-stat-note">{live.length} live</span></div>
        <div className="ui-stat"><span className="ui-stat-label">Paid to date</span><b className="ui-stat-value">{money(paid)}</b><span className="ui-stat-note">{plural(r.payments.length, "payment")}</span></div>
        <div className="ui-stat"><span className="ui-stat-label">Requested, unpaid</span><b className="ui-stat-value">{money(r.due)}</b><span className="ui-stat-note">{plural(open.length, "invoice")}</span></div>
        <div className="ui-stat"><span className="ui-stat-label">Still to come on live work</span><b className="ui-stat-value">{money(toCome)}</b><span className="ui-stat-note">Includes estimates</span></div>
      </div>

      <div className="of-block">
        <h3 className="of-h">Outstanding actions</h3>
        {nothing && <p className="op-dim">Nothing outstanding for this customer.</p>}
        {unanswered.map((e) => (
          <div key={e.id} className="of-action">
            <div><b>{e.subject}</b>{e.status === "callback" ? "Callback owed" : "Unanswered enquiry"} · {personName(e.ownerId)}{e.callbackDue ? ` · ${ms(e.callbackDue) < ms(NOW) ? "overdue since" : "due"} ${fmtWhen(e.callbackDue)}` : ""}</div>
            <Btn size="sm" onClick={() => goModule("desk", { id: e.id })}>Open on the desk</Btn>
          </div>
        ))}
        {live.map((j) => (
          <div key={j.id} className="of-action">
            <i className={"op-light is-" + health(d, j).light} title={health(d, j).label} />
            <div><b>{j.nextAction}</b>{j.id} · {personName(j.ownerId)} · due {fmtWhen(j.nextDue)} · {health(d, j).label}{j.missing.length ? ` · missing ${j.missing.join(", ").toLowerCase()}` : ""}</div>
            <Btn size="sm" onClick={() => openJob(j.id)}>Open job</Btn>
          </div>
        ))}
        {open.map((i) => (
          <div key={i.id} className="of-action">
            <div><b>{money(i.amount)} {i.kind === "deposit" ? "deposit" : "balance"} unpaid</b>{i.xeroRef} · {daysBetween(i.due) > 0 ? `${plural(daysBetween(i.due), "day")} overdue` : `due ${fmtDay(i.due)}`}</div>
            <Btn size="sm" onClick={() => goModule("quotes", { id: i.jobId })}>Open payments</Btn>
          </div>
        ))}
        {r.tasks.map((t) => (
          <label key={t.id} className="op-task"><input type="checkbox" checked={false} onChange={() => actions.toggleTask(t.id)} /><span>{t.title}</span><em>{personName(t.ownerId)} · {fmtWhen(t.due)}</em></label>
        ))}
        {drafts.map((m) => <MessageCard key={m.id} id={m.id} />)}
        {r.jobs.length > 0 && (
          <div className="of-actions">
            <label className="op-field"><span>Add a task due today</span><input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && title.trim() && addTask()} /></label>
            <Btn size="sm" disabled={!title.trim()} onClick={addTask}>Add task</Btn>
          </div>
        )}
      </div>

      <div className="of-block">
        <h3 className="of-h">Jobs <span>{r.jobs.length}</span></h3>
        {r.jobs.length ? (
          <div className="op-list">{jobs.map((j) => <JobRow key={j.id} d={d} job={j} onOpen={() => openJob(j.id)} meta={`${j.id} · ${j.title} · ${BRANDS[j.brand].short} · ${money(jobValue(d, j))}`} />)}</div>
        ) : <p className="op-dim">No jobs yet.</p>}
        {r.jobs.length > 6 && <div><Btn size="sm" variant="ghost" onClick={() => setAllJobs(!allJobs)}>{allJobs ? "Show fewer" : `Show all ${r.jobs.length}`}</Btn></div>}
      </div>

      <div className="of-cols">
        <div className="of-block">
          <h3 className="of-h">Properties <span>{r.properties.length}</span></h3>
          <div>
            {!r.properties.length && <p className="op-dim">No address recorded.</p>}
            {r.properties.map((p) => (
              <div key={p.id} className="of-line-item"><div><b>{p.address}</b>, {p.area}<span className="of-sub">{p.access || "No access notes"} · {plural(r.jobs.filter((j) => j.propertyId === p.id).length, "job")}</span></div></div>
            ))}
          </div>
        </div>
        <div className="of-block">
          <h3 className="of-h">Quotations <span>{r.quotes.length}</span></h3>
          <div>
            {!r.quotes.length && <p className="op-dim">No quotation on record.</p>}
            {r.quotes.map((q) => (
              <div key={q.id} className="of-line-item">
                <div><button type="button" className="op-link" onClick={() => goModule("quotes", { id: q.jobId })}>{q.xeroRef}</button> · {q.jobId}<span className="of-sub">{q.status === "draft" ? "Draft, not sent" : q.status === "sent" ? "Awaiting response" : q.status === "accepted" ? "Accepted" : "Declined"} · {fmtDay(q.acceptedAt || q.sentAt || q.createdAt)}</span></div>
                <span>{money(quoteTotals(q).total)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="of-block">
          <h3 className="of-h">Enquiries <span>{r.enquiries.length}</span></h3>
          <div>
            {!r.enquiries.length && <p className="op-dim">No enquiries on the desk for this customer.</p>}
            {r.enquiries.map((e) => (
              <div key={e.id} className="of-line-item">
                <div><button type="button" className="op-link" onClick={() => (e.jobId ? openJob(e.jobId) : goModule("desk", { id: e.id }))}>{e.subject}</button><span className="of-sub">{fmtWhen(e.at)} · {e.channel} · {BRANDS[e.brand].short} · {e.status}{e.jobId ? " · " + e.jobId : ""}</span><span className="of-sub">{e.body}</span></div>
              </div>
            ))}
          </div>
        </div>
        <div className="of-block">
          <h3 className="of-h">Payments <span>{r.payments.length}</span></h3>
          <Payments r={r} />
        </div>
      </div>

      <div className="of-block">
        <h3 className="of-h">Communications <span>{comms.length}</span></h3>
        {!comms.length && <p className="op-dim">No messages sent or received yet. Drafts wait under outstanding actions.</p>}
        {comms.slice(0, 8).map((m) => <MessageCard key={m.id} id={m.id} />)}
        {comms.length > 8 && <p className="of-reason">Showing the latest 8. Older messages are on each job.</p>}
        {live[0] && <div><Btn size="sm" onClick={() => actions.draftFor(live[0].id, "update")}>Draft an update about {live[0].id}</Btn></div>}
      </div>
    </>
  );
}

function Payments({ r }: { r: Rec }) {
  const [all, setAll] = useState(false);
  if (!r.payments.length) return <p className="op-dim">No payments yet.</p>;
  return (
    <div>
      {(all ? r.payments : r.payments.slice(0, 5)).map((p) => (
        <div key={p.id} className="of-line-item">
          <div><button type="button" className="op-link" onClick={() => openJob(p.jobId, "money")}>{p.jobId}</button> · {byId(r.invoices, p.invoiceId)?.kind === "deposit" ? "deposit" : "balance"}<span className="of-sub">{fmtDay(p.at)} · {p.method}</span></div>
          <span>{money(p.amount)}</span>
        </div>
      ))}
      {r.payments.length > 5 && <Btn size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${r.payments.length}`}</Btn>}
    </div>
  );
}
