/* Work › Tasks: the office to-do list, read from the job records. Automations and agents add
   to it as work moves; the office adds the rest. Ticking a task off writes to the job history. */
import { useState } from "react";
import { Avatar, Btn, Card, Check, Chip, Empty, PageHead, SearchField, Seg } from "../../../../components/ui";
import "../../../../styles/ops-work.css";
import "../../../../styles/tasks.css";
import { fmtWhen, NOW, TODAY } from "../../../../ops/clock";
import { PEOPLE } from "../../../../ops/fixtures";
import { byId, customerOf, jobOf, liveJobs, personName, plural } from "../../../../ops/selectors";
import { actions, goModule, openJob, useOps } from "../../../../ops/store";
import type { PersonId, Task } from "../../../../ops/types";
import { Field, Modal } from "../../../../ops/ui";
import { Ico } from "../Ico";

type View = "open" | "overdue" | "today" | "done";
const late = (t: Task) => t.status === "open" && t.due < NOW;
const today = (t: Task) => t.status === "open" && t.due.slice(0, 10) === TODAY;
const TESTS: Record<View, (t: Task) => boolean> = { open: (t) => t.status === "open", overdue: late, today, done: (t) => t.status === "done" };
const VIEWS: [View, string][] = [["open", "Open"], ["overdue", "Overdue"], ["today", "Due today"], ["done", "Done"]];
const KIND: Record<Task["kind"], string> = { callback: "Callback", quote: "Quotation", deposit: "Deposit", fitting: "Fitting", balance: "Balance", remake: "Remake", review: "Review", general: "Office" };

function Composer({ onClose }: { onClose: () => void }) {
  const { data: d, ui } = useOps();
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState<PersonId>(ui.persona);
  const [date, setDate] = useState(TODAY);
  const [time, setTime] = useState("17:00");
  const [job, setJob] = useState("");
  const ready = !!title.trim() && !!date && !!time;
  const add = () => {
    if (ready && actions.addTask({ title, ownerId: owner, due: `${date}T${time}`, jobId: job || undefined })) onClose();
  };
  return (
    <Modal
      title="New task"
      sub="It joins the office list and, if you pick a job, that job's history."
      onClose={onClose}
      width={560}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" disabled={!ready} title={ready ? undefined : "Name the task and pick when it is due"} onClick={add}>Add task</Btn>
        </>
      }
    >
      <form className="op-form" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Field label="Task" wide>
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ring the customer about the fitting date" />
        </Field>
        <Field label="Who">
          <select value={owner} onChange={(e) => setOwner(e.target.value as PersonId)}>
            {PEOPLE.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Job, if any">
          <select value={job} onChange={(e) => setJob(e.target.value)}>
            <option value="">Not tied to a job</option>
            {liveJobs(d).map((j) => <option key={j.id} value={j.id}>{j.id} {customerOf(d, j).name}</option>)}
          </select>
        </Field>
        <Field label="Due date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Time"><input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function Row({ t }: { t: Task }) {
  const { data: d } = useOps();
  const j = jobOf(d, t.jobId);
  const enquiry = t.enquiryId ? byId(d.enquiries, t.enquiryId) : undefined;
  const who = PEOPLE.find((p) => p.id === t.ownerId);
  const name = j ? customerOf(d, j).name : enquiry?.name;
  const open = j
    ? () => openJob(j.id, t.kind === "quote" || t.kind === "deposit" || t.kind === "balance" ? "money" : "overview")
    : enquiry
      ? () => goModule("desk", { id: enquiry.id, ids: [enquiry.id], label: enquiry.name })
      : undefined;
  return (
    <li className="ow-task" data-done={t.status === "done" ? "1" : undefined}>
      <Check checked={t.status === "done"} onChange={() => actions.toggleTask(t.id)} label={t.status === "done" ? `Reopen ${t.title}` : `Mark done: ${t.title}`} />
      <div className="ow-task-text">
        {open ? <button type="button" onClick={open}>{t.title}</button> : <b>{t.title}</b>}
        <span>{[name, j?.id, "From " + t.source].filter(Boolean).join(" · ")}</span>
      </div>
      <Chip>{KIND[t.kind]}</Chip>
      <em data-late={late(t) ? "1" : undefined}>{fmtWhen(t.due)}</em>
      <Avatar name={personName(t.ownerId)} color={who?.tint} size={26} />
      {open ? <Btn size="sm" onClick={open}>{j ? "Open job" : "Open enquiry"}</Btn> : <span className="ow-task-gap" />}
    </li>
  );
}

export default function Tasks() {
  const { data: d } = useOps();
  const [view, setView] = useState<View>("open");
  const [owner, setOwner] = useState<PersonId | "">("");
  const [query, setQuery] = useState("");
  const [composing, setComposing] = useState(false);

  const open = d.tasks.filter(TESTS.open);
  const mine = d.tasks.filter((t) => !owner || t.ownerId === owner);
  const q = query.trim().toLowerCase();
  const list = mine
    .filter(TESTS[view])
    .filter((t) => {
      const j = jobOf(d, t.jobId);
      return !q || [t.title, t.source, t.jobId || "", j ? customerOf(d, j).name : "", personName(t.ownerId)].join(" ").toLowerCase().includes(q);
    })
    .sort((a, b) => a.due.localeCompare(b.due));
  const groups: [string, Task[]][] =
    view === "done"
      ? [["Done", list]]
      : [["Overdue", list.filter(late)], ["Due today", list.filter((t) => !late(t) && today(t))], ["Later", list.filter((t) => !late(t) && !today(t))]];
  const loads = PEOPLE.map((p) => ({ p, open: open.filter((t) => t.ownerId === p.id) })).filter((x) => x.open.length || x.p.id === owner);
  const max = Math.max(1, ...loads.map((x) => x.open.length));

  return (
    <div className="ui-page is-wide tk-page ow-tasks">
      <PageHead
        title="Tasks"
        sub={`${plural(open.length, "open task")} · ${open.filter(late).length} overdue · ${open.filter(today).length} due today`}
        actions={<Btn variant="solid" icon={<Ico d="plus" size={14} sw={2.2} />} onClick={() => setComposing(true)}>New task</Btn>}
      >
        <Seg label="Which tasks" value={view} onPick={(id) => setView(id as View)} items={VIEWS.map(([id, label]) => ({ id, label, count: mine.filter(TESTS[id]).length }))} />
        <SearchField value={query} onChange={setQuery} placeholder="Search tasks, customers, jobs" />
      </PageHead>

      <div className="ow-tasks-body">
        <div className="op-stack">
          {!list.length && (
            <Card>
              <Empty
                title={q ? "Nothing matches" : view === "done" ? "Nothing ticked off yet" : "Nothing waiting here"}
                sub={owner ? `Showing ${personName(owner)} only.` : "Tasks arrive from automations, agents and the office."}
                action={q || owner || view !== "open" ? <Btn onClick={() => { setQuery(""); setOwner(""); setView("open"); }}>Show all open</Btn> : <Btn onClick={() => setComposing(true)}>Add a task</Btn>}
              />
            </Card>
          )}
          {groups.filter(([, g]) => g.length).map(([label, g]) => (
            <section key={label} aria-label={label}>
              <h2>{label}<span>{g.length}</span></h2>
              <ul>{g.map((t) => <Row key={t.id} t={t} />)}</ul>
            </section>
          ))}
        </div>
        <aside>
          <Card title="Who has what" meta={owner ? "Press again to show everyone" : "Press a name to filter"} pad={false}>
            <ul className="ow-actors">
              {loads.map(({ p, open: o }) => (
                <li key={p.id}>
                  <button type="button" aria-pressed={owner === p.id} onClick={() => setOwner(owner === p.id ? "" : p.id)}>
                    <Avatar name={p.name} color={p.tint} size={28} />
                    <span>
                      {p.name}
                      <i style={{ transform: `scaleX(${o.length / max})` }} data-late={o.some(late) ? "1" : undefined} />
                    </span>
                    <b>{o.length}</b>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
      {composing && <Composer onClose={() => setComposing(false)} />}
    </div>
  );
}
