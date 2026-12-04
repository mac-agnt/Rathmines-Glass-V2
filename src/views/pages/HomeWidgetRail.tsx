import { useState, type CSSProperties, type ReactNode } from "react";
import "../../styles/home.css";
import "../../styles/ops-core.css";
import { Btn, Card, Check, Chip, IconBtn } from "../../components/ui";
import { fmtWhen, TODAY } from "../../ops/clock";
import { actions, goModule, goPage, openJob, setUi, useOps } from "../../ops/store";
import { apptEnd, briefing, customerOf, dayAppts, jobOf, liveJobs, money, openTasks, outstandingRows, personName, plural, VISIT_LABEL, type BriefItem } from "../../ops/selectors";
import BriefWidget from "./brief/BriefWidget";
import { Ico } from "./work/Ico";
import HomeBots from "./HomeBots";

/* Home's right rail. Today's briefing from the live records sits first, then the
   widgets the office manager chose. Every line opens the records behind it. */

type Props = { v: any };
type W = { i: number; edit: boolean; leaving: boolean; remove: () => void };

const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const sentence = (s: unknown) => {
  const t = String(s ?? "").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const OPEN = "M7 17 17 7 M8 7h9v9";

/** Lets a card play its way out before the handler removes it. */
function useLeave() {
  const [out, setOut] = useState<Record<string, true>>({});
  const leave = (key: string, run: () => void) => {
    if (out[key]) return;
    setOut((o) => ({ ...o, [key]: true }));
    window.setTimeout(() => {
      run();
      setOut((o) => {
        const n = { ...o };
        delete n[key];
        return n;
      });
    }, still() ? 0 : 200);
  };
  return [out, leave] as const;
}

const Remove = ({ what, on }: { what: string; on: () => void }) => (
  <IconBtn label={"Remove " + what} className="hm-x" onClick={on}><Ico d="x" size={12} sw={2.4} /></IconBtn>
);
const OpenPage = ({ what, on }: { what: string; on: () => void }) => (
  <IconBtn label={"Open " + what} className="hm-x" onClick={on}><Ico d={OPEN} size={13} sw={2.1} /></IconBtn>
);
const card = (p: W) => ({ className: cls("hm-w", p.edit && "is-edit", p.leaving && "is-leaving"), style: { "--i": p.i } as CSSProperties });

/** One briefing line: opens the record when there is one, the filtered module when there are several. */
function openBrief(b: BriefItem) {
  if (b.id === "enquiries") return goModule("desk", b.enquiryIds.length === 1 ? { id: b.enquiryIds[0] } : { ids: b.enquiryIds, label: b.title });
  if (b.jobIds.length === 1) return openJob(b.jobIds[0]);
  goModule(b.go, { ids: b.jobIds, label: b.title });
}

function TodayWidget() {
  const { data: d, ui } = useOps();
  const [all, setAll] = useState(false);
  const items = briefing(d);
  const forgotten = liveJobs(d).find((j) => j.id === "RG-1042" && j.stage === "measured");
  const shown = all ? items : items.slice(0, 5);
  return (
    <Card className="hm-w" title="Today's briefing" meta={`${personName(ui.persona)} · ${plural(items.length, "thing")} from the live records`}>
      <div className="ob-quick">
        <Btn size="sm" variant="primary" onClick={() => setUi({ enquiryForm: true })}>Record enquiry</Btn>
        <Btn size="sm" onClick={() => goModule("schedule")}>Schedule measure-up</Btn>
        <Btn size="sm" onClick={() => goModule("control", { ids: liveJobs(d).filter((j) => j.urgency !== "standard" || j.blocked).map((j) => j.id), label: "Urgent and blocked jobs" })}>Review urgent jobs</Btn>
        <Btn size="sm" onClick={() => goModule("schedule", { id: TODAY })}>Open the diary</Btn>
      </div>
      {forgotten && (
        <button type="button" className="ob-first" onClick={() => openJob(forgotten.id, "specs")}>
          <Chip tone="bad">Do first</Chip>
          <b>{customerOf(d, forgotten).name} is still waiting for a quotation</b>
          <span>Measured 5 days ago and they have emailed to ask. The measurements are approved; the Operations Agent flagged it.</span>
        </button>
      )}
      {shown.map((b) => (
        <button key={b.id} type="button" className="ob-line" onClick={() => openBrief(b)}>
          <i className={"op-light is-" + b.light} />
          <span><b>{b.title}</b><em>{b.detail}</em></span>
          <Ico d={OPEN} size={12} sw={2} />
        </button>
      ))}
      {!items.length && <p className="op-dim">Nothing is waiting on you.</p>}
      {items.length > 5 && <Btn size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${items.length - 5} more`}</Btn>}
    </Card>
  );
}

function WorkWidget(p: W) {
  const { data: d, ui } = useOps();
  const tasks = openTasks(d, ui.persona).slice(0, 5);
  return (
    <Card {...card(p)} title="My work" meta={plural(openTasks(d, ui.persona).length, "open task")}
      actions={p.edit ? <Remove what="My work" on={p.remove} /> : <OpenPage what="Work" on={() => goPage("Work", { workSection: "tasks" })} />}>
      {tasks.map((t) => (
        <div key={t.id} className="hm-task" onClick={() => (t.jobId ? openJob(t.jobId, "history") : goModule("desk", { id: t.enquiryId }))}>
          <span onClick={(e) => e.stopPropagation()}><Check checked={false} onChange={() => actions.toggleTask(t.id)} label={"Mark done: " + t.title} /></span>
          <span className="hm-task-title" title={t.title}>{t.title}</span>
          <span className={cls("hm-due", t.due < TODAY && "is-late")}>{fmtWhen(t.due).split(",")[0]}</span>
        </div>
      ))}
      {!tasks.length && <p className="op-dim">Your list is clear.</p>}
    </Card>
  );
}

function NumbersWidget(p: W) {
  const { data: d } = useOps();
  const owed = outstandingRows(d);
  const rows = [
    { k: "Live jobs", v: String(liveJobs(d).length), go: () => goModule("control") },
    { k: "Unanswered enquiries", v: String(d.enquiries.filter((e) => e.status === "new" || e.status === "callback").length), go: () => goModule("desk") },
    { k: "Visits today", v: String(dayAppts(d, TODAY).length), go: () => goModule("schedule", { id: TODAY }) },
    { k: "Requested, unpaid", v: money(owed.reduce((t, r) => t + r.invoice.amount, 0)), go: () => goModule("quotes") },
  ];
  return (
    <Card {...card(p)} title="Today's numbers" meta="Illustrative demonstration records" actions={p.edit ? <Remove what="Today's numbers" on={p.remove} /> : undefined}>
      <div className="ob-nums">{rows.map((r) => <button key={r.k} type="button" onClick={r.go}><b>{r.v}</b><span>{r.k}</span></button>)}</div>
    </Card>
  );
}

function VisitsWidget(p: W) {
  const { data: d } = useOps();
  const list = dayAppts(d, TODAY);
  return (
    <Card {...card(p)} title="Today's visits" meta={plural(list.length, "booked visit")}
      actions={p.edit ? <Remove what="Today's visits" on={p.remove} /> : <OpenPage what="the diary" on={() => goModule("schedule", { id: TODAY })} />}>
      {list.map((a) => {
        const j = jobOf(d, a.jobId)!;
        return (
          <button key={a.id} type="button" className="ob-line" onClick={() => openJob(j.id, "visits")}>
            <time>{a.start}</time>
            <span><b>{customerOf(d, j).name}</b><em>{VISIT_LABEL[a.type]} to {apptEnd(a)} · {a.crew.map(personName).join(" and ")}</em></span>
          </button>
        );
      })}
    </Card>
  );
}

function ActivityWidget(p: W) {
  const { data: d } = useOps();
  const list = d.activity.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  return (
    <Card {...card(p)} title="Activity" meta="Across the business"
      actions={p.edit ? <Remove what="Activity" on={p.remove} /> : <OpenPage what="Activity" on={() => goPage("Activity")} />}>
      {list.map((a) => (
        <button key={a.id} type="button" className="ob-line" onClick={() => (a.jobId ? openJob(a.jobId, "history") : goPage("Activity"))}>
          <span><b>{a.actor}</b><em>{a.text} · {fmtWhen(a.at)}</em></span>
        </button>
      ))}
    </Card>
  );
}

export default function HomeWidgetRail({ v }: Props) {
  const edit = !!v.widgetEdit;
  const [out, leave] = useLeave();
  const show = v.show || {};
  let n = 1;
  const w = (key: string, remove: () => void): W => ({ i: n++, edit, leaving: !!out[key], remove: () => leave(key, remove) });
  const parts: ReactNode[] = [<TodayWidget key="today" />];
  // The inbox slot is the agents widget: what needs you arrives on the face of the agent that raised it.
  if (show.inbox) parts.push(<HomeBots key="inbox" v={v} {...w("inbox", v.removeInbox)} />);
  if (show.brief) {
    const p = w("brief", v.removeBrief);
    parts.push(<BriefWidget key="brief" v={v} index={p.i} leaving={p.leaving} onRemove={p.remove} />);
  }
  if (show.work) parts.push(<WorkWidget key="work" {...w("work", v.removeWork)} />);
  if (show.kpi) parts.push(<NumbersWidget key="kpi" {...w("kpi", v.removeKpi)} />);
  if (show.visits) parts.push(<VisitsWidget key="visits" {...w("visits", v.removeVisits)} />);
  if (show.activity) parts.push(<ActivityWidget key="activity" {...w("activity", v.removeActivity)} />);

  return (
    <aside className="hm-rail" aria-label="Widgets">
      <div className="hm-railbar">
        <span>{sentence(v.widgetHint)}</span>
        <IconBtn label="Change background" className="hm-x" onClick={v.toggleBgMenu}><Ico d="image" size={14} sw={1.8} /></IconBtn>
        <Btn size="sm" variant={edit ? "primary" : "secondary"} aria-pressed={edit} icon={<Ico d={edit ? "check" : "pen"} size={13} sw={edit ? 2.4 : 1.8} />} onClick={v.toggleWidgetEdit}>{v.widgetEditLabel}</Btn>
      </div>
      {edit && (
        <div className="hm-add">
          <p>Add a widget</p>
          <div>
            {(v.widgetChoices || []).map((c: { label: string; add: () => void }) => (
              <button key={c.label} type="button" className="hm-add-chip" onClick={c.add}><Ico d="plus" size={12} sw={2.4} />{c.label}</button>
            ))}
            {v.noWidgetChoices && <span>Every widget is on the board.</span>}
          </div>
        </div>
      )}
      {parts}
    </aside>
  );
}
