/* Quotations and payments: from approved sizes to a sent quotation, the 50%
   deposit that releases the workshop, and the balance. Xero and Square are
   simulated throughout. */
import { useEffect, useState } from "react";
import "../../styles/ops-office.css";
import { Btn, Chip, Empty, IconBtn, PageHead, SearchField, Seg } from "../../components/ui";
import { daysBetween, fmtDay, fmtWhen } from "../clock";
import { BRANDS } from "../fixtures";
import {
  approvedSpec, byId, currentOrder, customerOf, depositPaid, health, invoicesOf, isLive, jobOf, jobValue, liveJobs, money, outstanding,
  outstandingRows, paidTotal, pendingSpec, personName, plural, priceLines, quoteOf, quoteTotals, stageIndex,
} from "../selectors";
import { actions, getState, goModule, openJob, useOps } from "../store";
import type { Invoice, Job, LineKind, OpsData, Quote, QuoteLine } from "../types";
import { BrandTag, cx, Field, Icon, ICON, MessageCard, Modal, QuoteSheet, Rag, Sim, StageChip, useFocus } from "../ui";

type View = "prep" | "drafts" | "sent" | "accepted" | "deposits" | "balances" | "history";
const VIEWS: { id: View; label: string }[] = [
  { id: "prep", label: "Awaiting preparation" }, { id: "drafts", label: "Drafts to approve" }, { id: "sent", label: "Awaiting response" },
  { id: "accepted", label: "Accepted" }, { id: "deposits", label: "Deposits outstanding" }, { id: "balances", label: "Final balances" }, { id: "history", label: "Payment history" },
];

interface Row { key: string; job: Job; line: string; amount: number; note?: string }

const sum = (rows: { amount: number }[]) => rows.reduce((t, r) => t + r.amount, 0);
const since = (iso?: string) => (iso ? plural(Math.max(0, daysBetween(iso)), "day") : "");
const day = (iso: string) => fmtDay(iso).replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase());

const needsPrep = (d: OpsData, j: Job) => !!approvedSpec(d, j.id) && !quoteOf(d, j.id) && stageIndex(j.stage) <= stageIndex("measured");

function rowsFor(d: OpsData): Record<Exclude<View, "history">, Row[]> {
  const live = liveJobs(d).sort((a, b) => a.nextDue.localeCompare(b.nextDue));
  const quoted = (status: Quote["status"], line: (q: Quote, j: Job) => string) =>
    live.filter((j) => quoteOf(d, j.id)?.status === status).map((j) => {
      const q = quoteOf(d, j.id)!;
      return { key: q.id, job: j, line: line(q, j), amount: quoteTotals(q).total, note: q.xeroRef };
    });
  const owed = (kind: Invoice["kind"]) => outstandingRows(d).filter((r) => r.invoice.kind === kind).sort((a, b) => a.invoice.due.localeCompare(b.invoice.due))
    .map((r) => ({ key: r.invoice.id, job: r.job, line: `Due ${day(r.invoice.due)}`, amount: r.invoice.amount, note: r.invoice.xeroRef }));
  return {
    prep: live.filter((j) => needsPrep(d, j)).map((j) => {
      const spec = approvedSpec(d, j.id)!;
      return { key: j.id, job: j, line: `${since(j.at.measured || spec.at)} since measure-up`, amount: quoteTotals({ lines: priceLines(j, spec), vat: d.vatRate }).total, note: "estimate" };
    }),
    drafts: quoted("draft", (q) => `Drafted ${day(q.createdAt)}`),
    sent: quoted("sent", (q) => `Sent ${day(q.sentAt || q.createdAt)}`),
    accepted: quoted("accepted", (q, j) => (depositPaid(d, j.id) ? `Deposit in, ${money(outstanding(d, j))} to come` : "Deposit not yet confirmed")),
    deposits: owed("deposit"),
    balances: owed("balance"),
  };
}

/** The view that holds the next thing to do for a job. */
function viewFor(d: OpsData, jobId: string): View {
  const open = d.invoices.find((i) => i.jobId === jobId && i.status === "requested");
  if (open) return open.kind === "deposit" ? "deposits" : "balances";
  const q = quoteOf(d, jobId);
  if (q) return q.status === "draft" ? "drafts" : q.status === "sent" ? "sent" : "accepted";
  const j = jobOf(d, jobId);
  return j && !isLive(j) ? "history" : "prep";
}
/** Links arrive with a job, quotation or invoice id. */
const jobIdFor = (d: OpsData, id?: string) => (jobOf(d, id) ? id! : byId(d.quotes, id)?.jobId || byId(d.invoices, id)?.jobId || "");

export default function Quotes() {
  const { data: d } = useOps();
  const { focus, banner } = useFocus("quotes");
  const target = () => {
    const data = getState().data;
    const job = jobIdFor(data, focus?.id || focus?.ids?.[0]);
    return job ? { view: viewFor(data, job), job } : null;
  };
  const first = () => {
    const r = rowsFor(getState().data);
    return { view: (r.prep.length ? "prep" : r.drafts.length ? "drafts" : "sent") as View, job: "" };
  };
  const [at, setAt] = useState(() => target() || first());
  useEffect(() => { const t = target(); if (t) setAt(t); }, [focus?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const only = focus?.ids?.length ? new Set(focus.ids.map((id) => jobIdFor(d, id))) : null;
  const all = rowsFor(d);
  const rows = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, only ? v.filter((r) => only.has(r.job.id)) : v])) as typeof all;
  const payments = d.payments.filter((p) => !only || only.has(p.jobId));
  const recent = payments.filter((p) => daysBetween(p.at) <= 30);

  const go = (view: View, job = "") => setAt({ view, job });
  const list = at.view === "history" ? [] : rows[at.view];
  const pinned = at.job && jobOf(d, at.job);
  const jobId = pinned ? at.job : list[0]?.job.id || "";
  /* Pin the job on screen, so an action that moves it to another view does not swap it out. */
  useEffect(() => { if (!at.job && jobId) setAt((s) => ({ ...s, job: jobId })); }, [at.job, jobId]);

  const waiting = liveJobs(d).filter((j) => j.stage === "measured" && !approvedSpec(d, j.id) && !quoteOf(d, j.id) && (!only || only.has(j.id)));

  return (
    <div className="ui-page is-wide">
      <PageHead
        title="Quotations and payments"
        sub={`${plural(all.prep.length, "quotation")} to prepare · ${plural(all.sent.length, "quotation")} with customers · ${money(sum(all.deposits))} in deposits and ${money(sum(all.balances))} in balances outstanding`}
        actions={<Sim>Xero and Square simulated</Sim>}
      />
      {banner}
      <div className="of-panel of-pipe" role="group" aria-label="Money pipeline">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" className="of-stage" aria-pressed={at.view === v.id} onClick={() => go(v.id)}>
            <span>{v.label}</span>
            <b>{v.id === "history" ? payments.length : rows[v.id].length}</b>
            <small>{v.id === "history" ? `${money(sum(recent))} in 30 days` : money(sum(rows[v.id]))}</small>
          </button>
        ))}
      </div>
      {at.view === "history" ? (
        <History key={focus?.seq || 0} d={d} only={only} initial={at.job} />
      ) : (
        <div className="of-split">
          <nav className="of-panel of-list" aria-label={VIEWS.find((v) => v.id === at.view)!.label}>
            <div className="of-group">{VIEWS.find((v) => v.id === at.view)!.label}<span>{list.length}</span></div>
            {!list.length && <p className="of-none">Nothing in this view.</p>}
            {list.map((r) => (
              <button key={r.key} type="button" className="of-item" aria-current={r.job.id === jobId} onClick={() => go(at.view, r.job.id)}>
                <i className={"op-light is-" + health(d, r.job).light} title={health(d, r.job).label} />
                <span className="of-item-main"><b>{customerOf(d, r.job).name}</b><span>{r.job.id} · {r.job.title}</span><span>{r.line}</span></span>
                <span className="of-item-end">{money(r.amount)}<small>{r.note}</small></span>
              </button>
            ))}
            {at.view === "prep" && waiting.length > 0 && (
              <>
                <div className="of-group">Waiting on measurement review<span>{waiting.length}</span></div>
                {waiting.map((j) => (
                  <button key={j.id} type="button" className="of-item" aria-current={j.id === jobId} onClick={() => go("prep", j.id)}>
                    <i className={"op-light is-" + health(d, j).light} />
                    <span className="of-item-main"><b>{customerOf(d, j).name}</b><span>{j.id} · {j.title}</span><span>{pendingSpec(d, j.id) ? "Sizes submitted, not approved" : "Re-measure needed"}</span></span>
                  </button>
                ))}
              </>
            )}
            {at.view === "balances" && <p className="of-none">A balance is requested automatically when installation is recorded.</p>}
          </nav>
          <section className="of-panel of-pane" aria-label="Quotation and payments">
            {jobId ? <JobMoney key={jobId} jobId={jobId} go={go} /> : <Empty title="Nothing waiting here" sub="Pick another stage of the pipeline above." />}
          </section>
        </div>
      )}
    </div>
  );
}

type Go = (view: View, job?: string) => void;

function JobMoney({ jobId, go }: { jobId: string; go: Go }) {
  const { data: d } = useOps();
  const j = jobOf(d, jobId)!;
  const quotes = d.quotes.filter((q) => q.jobId === jobId);
  const q = quoteOf(d, jobId) || quotes[quotes.length - 1];
  const invoices = invoicesOf(d, jobId);
  return (
    <>
      <div className="of-title">
        <div>
          <h2>{customerOf(d, j).name}</h2>
          <p>{j.id} · {j.title} · {money(jobValue(d, j))} {q ? "inc VAT" : "estimate"}</p>
        </div>
        <Btn size="sm" onClick={() => openJob(j.id, "money")}>Open job</Btn>
      </div>
      <div className="of-chips">
        <StageChip job={j} />
        <Rag d={d} job={j} />
        <BrandTag brand={j.brand} />
        {j.urgency === "emergency" && <Chip tone="bad">Emergency</Chip>}
        {q && <Chip tone={q.status === "accepted" ? "ok" : q.status === "declined" ? "bad" : q.status === "draft" ? "warn" : "info"}>{q.xeroRef} {q.status === "sent" ? "awaiting response" : q.status}</Chip>}
      </div>
      <Inbound d={d} j={j} />
      {q?.status === "draft" ? (
        <>
          <ReleaseGate job={j} />
          <Builder key={q.id + q.vat + JSON.stringify(q.lines)} quote={q} job={j} onSent={() => go("sent", j.id)} />
        </>
      ) : q || invoices.length ? (
        <Issued job={j} quote={q} go={go} />
      ) : j.cancelled ? (
        <Empty title="This job was cancelled" sub={j.cancelled} />
      ) : approvedSpec(d, j.id) ? (
        <Prepare job={j} go={go} />
      ) : (
        <Empty
          title="Not ready to quote"
          sub={pendingSpec(d, j.id) ? "The measurements are waiting for review. Approve them first." : "A quotation needs approved measurements."}
          action={<Btn variant="primary" onClick={() => goModule("measure", { id: j.id })}>Open measurements</Btn>}
        />
      )}
      <Drafts d={d} jobId={j.id} />
    </>
  );
}

/** What the customer last wrote, when the office still owes them something. */
function Inbound({ d, j }: { d: OpsData; j: Job }) {
  const last = d.messages.filter((m) => m.jobId === j.id && m.direction === "in").sort((a, b) => b.at.localeCompare(a.at))[0];
  const q = quoteOf(d, j.id);
  if (!last || (q && q.status !== "draft")) return null;
  return <div className="op-callout is-warn"><div><b>Customer is waiting: {last.subject}</b><p>{last.body}</p><p className="op-dim">{fmtWhen(last.at)}</p></div></div>;
}

function Drafts({ d, jobId }: { d: OpsData; jobId: string }) {
  const list = d.messages.filter((m) => m.jobId === jobId && m.status === "draft");
  if (!list.length) return null;
  return (
    <div className="of-block">
      <h3 className="of-h">Messages waiting for approval <span>Nothing is sent without it</span></h3>
      {list.map((m) => <MessageCard key={m.id} id={m.id} />)}
    </div>
  );
}

function Prepare({ job: j, go }: { job: Job; go: Go }) {
  const { data: d } = useOps();
  const spec = approvedSpec(d, j.id)!;
  const lines = priceLines(j, spec);
  const t = quoteTotals({ lines, vat: d.vatRate });
  return (
    <>
      <div className="op-callout">
        <div>
          <b>Ready to prepare from approved revision {spec.rev}</b>
          <p>Measured by {personName(spec.by)} {day(spec.at)}, {since(j.at.measured || spec.at)} ago. {plural(spec.units.length, "unit")}. Owner: {personName(j.ownerId)}.</p>
        </div>
        <Btn size="sm" variant="ghost" onClick={() => goModule("measure", { id: j.id })}>View sizes</Btn>
      </div>
      <div className="of-table-wrap">
        <table className="op-table">
          <thead><tr><th>Illustrative line</th><th>Type</th><th>Qty</th><th>Unit ex VAT</th><th>Amount ex VAT</th></tr></thead>
          <tbody>{lines.map((l, i) => <tr key={i}><td>{l.desc}</td><td>{KIND[l.kind]}</td><td>{l.qty}</td><td>{money(l.unit)}</td><td>{money(Math.round(l.qty * l.unit))}</td></tr>)}</tbody>
        </table>
      </div>
      <Totals t={t} vat={d.vatRate} />
      <div className="of-actions">
        <Btn variant="primary" onClick={() => { if (actions.prepareQuote(j.id)) go("drafts", j.id); }}>Prepare quotation</Btn>
        <span className="of-reason">Creates an editable draft. It is not sent until you approve it.</span>
      </div>
    </>
  );
}

const KIND: Record<LineKind, string> = { glass: "Glass", labour: "Labour", materials: "Materials", external: "External" };

function Totals({ t, vat }: { t: ReturnType<typeof quoteTotals>; vat: number }) {
  return (
    <dl className="of-totals" aria-live="polite">
      <div><dt>Net</dt><dd>{money(t.net)}</dd></div>
      <div><dt>VAT {+(vat * 100).toFixed(2)}%</dt><dd>{money(t.vat)}</dd></div>
      <div><dt>Total inc VAT</dt><dd>{money(t.total)}</dd></div>
      <div className="is-key"><dt>Deposit, 50%</dt><dd>{money(t.deposit)}</dd></div>
      <div><dt>Balance</dt><dd>{money(t.balance)}</dd></div>
    </dl>
  );
}

interface Draft { key: number; desc: string; kind: LineKind; qty: string; price: string }
const lineOk = (l: Draft) => !!l.desc.trim() && +l.qty > 0 && l.price !== "" && +l.price >= 0;
const toLine = (l: Draft): QuoteLine => ({ desc: l.desc.trim(), kind: l.kind, qty: +l.qty || 0, unit: Math.round((+l.price || 0) * 100) });

function Builder({ quote: q, job: j, onSent }: { quote: Quote; job: Job; onSent: () => void }) {
  const { data: d } = useOps();
  const [lines, setLines] = useState<Draft[]>(() => q.lines.map((l, i) => ({ key: i, desc: l.desc, kind: l.kind, qty: String(l.qty), price: (l.unit / 100).toFixed(2) })));
  const [vatText, setVatText] = useState(String(+(q.vat * 100).toFixed(2)));
  const [confirm, setConfirm] = useState(false);
  const vatOk = vatText !== "" && +vatText >= 0 && +vatText <= 30;
  const vat = vatOk ? +vatText / 100 : q.vat;
  const parsed = lines.map(toLine);
  const preview: Quote = { ...q, lines: parsed, vat };
  const t = quoteTotals(preview);
  const problem = !lines.length ? "Add at least one line." : !lines.every(lineOk) ? "Every line needs a description, a quantity above zero and a price." : !vatOk ? "VAT must be between 0 and 30 per cent." : t.total <= 0 ? "The total must be above zero." : "";
  const dirty = JSON.stringify(parsed) !== JSON.stringify(q.lines) || Math.abs(vat - q.vat) > 1e-9;
  const spec = approvedSpec(d, j.id);
  const c = customerOf(d, j);
  const patch = (key: number, p: Partial<Draft>) => setLines((list) => list.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const save = () => actions.saveQuote(q.id, parsed, vat);
  const send = () => {
    setConfirm(false);
    if ((!dirty || save()) && actions.sendQuote(q.id)) onSent();
  };
  return (
    <>
      {spec && spec.rev !== q.specRev && <div className="op-callout is-warn"><div><b>Measurements have moved on</b><p>This draft was priced from revision {q.specRev}. Revision {spec.rev} is now approved, so check the lines.</p></div></div>}
      {pendingSpec(d, j.id) && <div className="op-callout is-warn"><div><b>A newer measurement revision is awaiting review</b><p>This draft still follows revision {q.specRev}.</p></div><Btn size="sm" onClick={() => goModule("measure", { id: j.id })}>Review</Btn></div>}
      <div className="of-builder">
        <div className="of-block">
          <h3 className="of-h">Quotation lines <span>Illustrative prices, ex VAT, from revision {q.specRev}</span></h3>
          <div className="of-lines">
            {lines.map((l, i) => (
              <div key={l.key} className="of-line">
                <input className="op-input of-desc" aria-label={`Line ${i + 1} description`} placeholder="Description" value={l.desc} onChange={(e) => patch(l.key, { desc: e.target.value })} />
                <select className="op-input" aria-label={`Line ${i + 1} type`} value={l.kind} onChange={(e) => patch(l.key, { kind: e.target.value as LineKind })}>
                  {(Object.keys(KIND) as LineKind[]).map((k) => <option key={k} value={k}>{k === "glass" ? "Glass quantity" : k === "external" ? "External cost" : KIND[k]}</option>)}
                </select>
                <input className="op-input" type="number" min={0} step="1" aria-label={`Line ${i + 1} quantity`} title="Quantity" value={l.qty} onChange={(e) => patch(l.key, { qty: e.target.value })} />
                <input className="op-input" type="number" min={0} step="0.01" aria-label={`Line ${i + 1} unit price in euro`} title="Unit price, euro ex VAT" value={l.price} onChange={(e) => patch(l.key, { price: e.target.value })} />
                <span className="of-amount">{lineOk(l) ? money(Math.round(+l.qty * Math.round(+l.price * 100))) : "Incomplete"}</span>
                <IconBtn label={`Remove line ${i + 1}`} onClick={() => setLines(lines.filter((x) => x.key !== l.key))}><Icon d={ICON.x} size={12} /></IconBtn>
              </div>
            ))}
          </div>
          <div className="op-btns">
            {(Object.keys(KIND) as LineKind[]).map((k) => (
              <Btn key={k} size="sm" variant="dashed" icon={<Icon d={ICON.plus} size={12} />} onClick={() => setLines([...lines, { key: Math.max(0, ...lines.map((l) => l.key)) + 1, desc: "", kind: k, qty: "1", price: "" }])}>{KIND[k]}</Btn>
            ))}
          </div>
          <div className="of-actions">
            <Field label="VAT on this quotation, %"><input type="number" min={0} max={30} step="0.1" value={vatText} onChange={(e) => setVatText(e.target.value)} /></Field>
            <Btn size="sm" disabled={!vatOk || Math.abs(vat - d.vatRate) < 1e-9} onClick={() => actions.setVat(vat)}>Make this the default</Btn>
          </div>
          <p className="of-reason">New quotations currently use {+(d.vatRate * 100).toFixed(2)}% VAT.</p>
          <Totals t={t} vat={vat} />
          <div className="of-actions">
            <Btn variant="primary" disabled={!!problem} onClick={() => setConfirm(true)}>Approve and send</Btn>
            <Btn disabled={!!problem || !dirty} onClick={save}>Save draft</Btn>
            {dirty && <Btn variant="ghost" onClick={() => { setLines(q.lines.map((l, i) => ({ key: i, desc: l.desc, kind: l.kind, qty: String(l.qty), price: (l.unit / 100).toFixed(2) }))); setVatText(String(+(q.vat * 100).toFixed(2))); }}>Undo changes</Btn>}
          </div>
          <p className={problem ? "op-bad-text" : "of-reason"}>{problem || (dirty ? "Unsaved changes. Approving saves them first." : "Saved. Nothing to save until you change a line.")}</p>
        </div>
        <div className="of-block">
          <h3 className="of-h">Customer preview <span>{BRANDS[j.brand].name}</span></h3>
          <QuoteSheet d={d} quote={preview} />
        </div>
      </div>
      {confirm && (
        <Modal
          title="Approve and send this quotation"
          sub={`${q.xeroRef} to ${c.name}`}
          onClose={() => setConfirm(false)}
          width={520}
          footer={<><Btn variant="ghost" onClick={() => setConfirm(false)}>Back to draft</Btn><Btn variant="primary" onClick={send}>Approve and send (simulated)</Btn></>}
        >
          <div className="of-block">
            <dl className="op-kv">
              <div><dt>To</dt><dd>{c.email || c.phone}</dd></div>
              <div><dt>Total inc VAT</dt><dd>{money(t.total)}</dd></div>
              <div><dt>Deposit requested on acceptance</dt><dd>{money(t.deposit)}</dd></div>
              <div><dt>Balance on completion</dt><dd>{money(t.balance)}</dd></div>
            </dl>
            <p className="op-body">Approval is recorded against your name. The Xero quotation and the email are simulated, so nothing leaves the browser.</p>
          </div>
        </Modal>
      )}
    </>
  );
}

function Issued({ job: j, quote: q, go }: { job: Job; quote?: Quote; go: Go }) {
  const { data: d } = useOps();
  const [declining, setDeclining] = useState<string | null>(null);
  const invoices = invoicesOf(d, j.id);
  const t = q ? quoteTotals(q) : null;
  const pay = (i: Invoice, method: "Square" | "Bank transfer") => { if (actions.confirmPayment(i.id, method)) go(i.kind === "deposit" ? "accepted" : "balances", j.id); };
  const firstOpen = invoices.find((i) => i.status === "requested");
  return (
    <>
      {q?.status === "declined" && <div className="op-callout is-bad"><div><b>Quotation declined</b><p>{j.cancelled}</p></div></div>}
      {q?.status === "sent" && t && (
        <>
          <div className="op-callout">
            <div><b>Waiting for the customer's answer</b><p>Sent {day(q.sentAt || q.createdAt)}{q.approvedBy ? `, approved by ${personName(q.approvedBy)}` : ""}. Acceptance requests a {money(t.deposit)} deposit automatically.</p></div>
          </div>
          <div className="of-actions">
            <Btn variant="primary" onClick={() => { if (actions.acceptQuote(q.id)) go("deposits", j.id); }}>Record acceptance</Btn>
            <Btn onClick={() => actions.draftFor(j.id, "reminder")}>Draft a reminder</Btn>
            {declining === null && <Btn variant="ghost" onClick={() => setDeclining("")}>Record decline</Btn>}
          </div>
          {declining !== null && (
            <div className="of-actions">
              <Field label="Why they declined"><input autoFocus value={declining} onChange={(e) => setDeclining(e.target.value)} placeholder="For example, going with another quote" /></Field>
              <Btn variant="danger" disabled={!declining.trim()} onClick={() => { if (actions.declineQuote(q.id, declining.trim())) go("sent"); }}>Confirm decline</Btn>
              <Btn variant="ghost" onClick={() => setDeclining(null)}>Keep open</Btn>
              <span className="of-reason">Declining closes the job and keeps its history. A reason is required.</span>
            </div>
          )}
        </>
      )}
      {invoices.length > 0 && (
        <div className="of-block">
          <h3 className="of-h">Invoices <span>{money(paidTotal(d, j.id))} paid, {money(j.cancelled ? 0 : outstanding(d, j))} to come</span></h3>
          {invoices.map((i) => (
            <div key={i.id} className="of-action">
              <div>
                <b>{i.kind === "deposit" ? "50% deposit" : "Final balance"} · {money(i.amount)}</b>
                {i.xeroRef} · {i.status === "paid" ? `paid ${day(i.paidAt!)}, ${d.payments.find((p) => p.invoiceId === i.id)?.method || "recorded"}` : `requested ${day(i.issuedAt)}, due ${day(i.due)}`}
              </div>
              {i.status === "paid" ? <Chip tone="ok">Paid</Chip> : (
                <div className="op-btns">
                  <Btn size="sm" variant={i.id === firstOpen?.id ? "primary" : "secondary"} onClick={() => pay(i, "Square")}>Confirm Square payment</Btn>
                  <Btn size="sm" onClick={() => pay(i, "Bank transfer")}>Confirm bank transfer</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => actions.draftFor(j.id, "reminder")}>Draft a reminder</Btn>
                </div>
              )}
            </div>
          ))}
          {firstOpen && <p className="of-reason">Confirm only once the money shows. No card is charged here.</p>}
        </div>
      )}
      {!j.cancelled && <ReleaseGate job={j} />}
      {q && (
        <div className="of-block">
          <h3 className="of-h">Quotation as the customer sees it</h3>
          <QuoteSheet d={d} quote={q} />
        </div>
      )}
    </>
  );
}

/** Standard work reaches the workshop only after a confirmed deposit. */
function ReleaseGate({ job: j }: { job: Job }) {
  const { data: d } = useOps();
  const [why, setWhy] = useState("");
  const paid = depositPaid(d, j.id), order = currentOrder(d, j.id), spec = approvedSpec(d, j.id), q = quoteOf(d, j.id), ex = j.releaseException;
  const held = !order && !j.history;
  const steps: [string, boolean][] = [
    ["Measurements approved", !!spec], ["Quotation accepted", q?.status === "accepted"], ["Deposit confirmed", paid], ["Work order released", !!order],
  ];
  const emergency = j.urgency === "emergency";
  if (j.stage === "complete") return null;
  return (
    <div className={cx("of-gate", held && !paid && "is-held")}>
      <h3 className="of-h">Production release <span>{emergency ? "Emergency job" : "Standard job"}</span></h3>
      <ol className="of-steps">
        {steps.map(([label, done]) => <li key={label} className={cx(done && "is-done")}><i>{done && <Icon d={ICON.check} size={11} />}</i>{label}{!done && <span className="op-dim">pending</span>}</li>)}
      </ol>
      {ex && <div className="op-callout is-warn"><div><b>Emergency exception: released without a deposit</b><p>Approved by {personName(ex.by)}, {fmtWhen(ex.at)}. {ex.reason}</p>{!paid && <p>The deposit is still unpaid.</p>}</div></div>}
      <p>
        {order ? `Work order ${order.id} is with the workshop${paid ? ", released on a confirmed deposit." : "."}`
          : paid ? "The deposit is in, but there is no work order. An approved measurement revision is needed."
          : "Held back from production. This job is not released to the workshop until the deposit is confirmed."}
      </p>
      {order && <div><Btn size="sm" onClick={() => goModule("workshop", { id: order.id })}>Open work order</Btn></div>}
      {!paid && !order && !ex && (emergency ? (
        <div className="of-actions">
          <Field label="Emergency exception: reason for releasing without a deposit"><input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Recorded against your name" /></Field>
          <Btn size="sm" disabled={!why.trim() || !spec} onClick={() => actions.approveEmergencyRelease(j.id, why)}>Approve emergency release</Btn>
          <span className="of-reason">{!spec ? "Approve the measurements first." : !why.trim() ? "A reason is required." : "This is logged on the job."}</span>
        </div>
      ) : (
        <div className="of-actions">
          <Btn size="sm" disabled>Release without deposit</Btn>
          <span className="of-reason">Not available: only an emergency job can skip the deposit, with a named approval.</span>
        </div>
      ))}
    </div>
  );
}

function History({ d, only, initial }: { d: OpsData; only: Set<string> | null; initial: string }) {
  const [text, setText] = useState(initial);
  const [method, setMethod] = useState("all");
  const [limit, setLimit] = useState(25);
  const needle = text.trim().toLowerCase();
  const list = d.payments
    .filter((p) => !only || only.has(p.jobId))
    .filter((p) => method === "all" || p.method === method)
    .map((p) => { const j = jobOf(d, p.jobId)!; return { p, j, c: customerOf(d, j), inv: byId(d.invoices, p.invoiceId) }; })
    .filter((r) => !needle || `${r.c.name} ${r.j.id} ${r.inv?.xeroRef} ${r.p.ref}`.toLowerCase().includes(needle))
    .sort((a, b) => b.p.at.localeCompare(a.p.at));
  return (
    <div className="of-panel">
      <div className="of-toolbar">
        <SearchField value={text} onChange={setText} placeholder="Customer, job or invoice" />
        <Seg label="Payment method" size="sm" value={method} onPick={setMethod} items={[{ id: "all", label: "All" }, { id: "Square", label: "Square" }, { id: "Bank transfer", label: "Bank transfer" }]} />
        <span className="of-reason">{plural(list.length, "payment")}, {money(list.reduce((t, r) => t + r.p.amount, 0))}</span>
      </div>
      {list.length ? (
        <div className="of-table-wrap">
          <table className="op-table">
            <thead><tr><th>Received</th><th>Customer</th><th>For</th><th>Method</th><th>Xero invoice</th><th>Amount</th></tr></thead>
            <tbody>
              {list.slice(0, limit).map(({ p, j, c, inv }) => (
                <tr key={p.id} className="is-click" tabIndex={0} onClick={() => openJob(j.id, "money")} onKeyDown={(e) => e.key === "Enter" && openJob(j.id, "money")}>
                  <td>{fmtWhen(p.at)}</td>
                  <td><b>{c.name}</b><span className="of-sub">{j.id} · {j.title}</span></td>
                  <td>{inv?.kind === "deposit" ? "Deposit" : "Balance"}</td>
                  <td>{p.method}<span className="of-sub">{p.ref}</span></td>
                  <td>{inv?.xeroRef}</td>
                  <td><b>{money(p.amount)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No payments match" sub="Try another name or method." action={<Btn size="sm" onClick={() => { setText(""); setMethod("all"); }}>Clear filters</Btn>} />
      )}
      {list.length > limit && <div className="of-more"><Btn size="sm" onClick={() => setLimit(limit + 50)}>Show more, {list.length - limit} older</Btn></div>}
    </div>
  );
}
