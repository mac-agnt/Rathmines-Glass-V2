/* Activity: the running log of what people, agents and automations did, newest first.
   Read straight from the job records; every line with a job opens it. */
import { useState } from "react";
import AgentFace from "../../components/AgentFace";
import { Avatar, Btn, Card, Empty, PageHead, SearchField, Seg } from "../../components/ui";
import { agentById } from "../../views/pages/brief/model";
import "../../styles/ops-work.css";
import { fmtDay, timeOf, TODAY } from "../clock";
import { PEOPLE } from "../fixtures";
import { customerOf, jobOf, plural } from "../selectors";
import { openJob, useOps } from "../store";
import type { Activity } from "../types";

type Filter = "all" | Activity["kind"];
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "person", label: "People" },
  { id: "agent", label: "Agents" },
  { id: "automation", label: "Automations" },
];
const AGENT_ID: Record<string, string> = { "Enquiry Agent": "enquiry", "Operations Agent": "operations", "Dispatch Agent": "dispatch", "Quotation Agent": "quotation", "Customer Communications Agent": "comms" };
const PAGE = 40;

function Face({ a }: { a: Activity }) {
  if (a.kind === "agent") {
    const bot = agentById(AGENT_ID[a.actor] || "operations");
    if (bot) return <AgentFace shape={bot.shape} tint={bot.tint} state="idle" size={28} />;
  }
  if (a.kind === "automation") {
    return (
      <span className="ow-auto" title="Automation" aria-hidden="true">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13 3 5 14h6l-1 7 8-11h-6l1-7Z" />
        </svg>
      </span>
    );
  }
  const p = PEOPLE.find((x) => x.name === a.actor);
  return <Avatar name={a.actor} color={p?.tint} size={28} />;
}

export default function ActivityFeed() {
  const { data: d } = useOps();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [actor, setActor] = useState("");
  const [shown, setShown] = useState(PAGE);

  const all = d.activity.slice().sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id, "en", { numeric: true }));
  const nameFor = (a: Activity) => {
    const j = jobOf(d, a.jobId);
    return j ? customerOf(d, j).name : "";
  };
  const q = query.trim().toLowerCase();
  const list = all.filter(
    (a) => (filter === "all" || a.kind === filter) && (!actor || a.actor === actor) && (!q || [a.text, a.actor, a.jobId || "", nameFor(a)].join(" ").toLowerCase().includes(q)),
  );
  const page = list.slice(0, shown);
  const days = [...new Set(page.map((a) => a.at.slice(0, 10)))];
  const todays = all.filter((a) => a.at.slice(0, 10) === TODAY);
  const actors = [...new Set(all.map((a) => a.actor))]
    .map((name) => ({ name, n: all.filter((a) => a.actor === name).length, last: all.find((a) => a.actor === name)! }))
    .sort((a, b) => b.n - a.n);
  const clear = () => {
    setFilter("all");
    setQuery("");
    setActor("");
  };

  return (
    <div className="ui-page is-wide ow-act">
      <PageHead title="Activity" sub={`${plural(all.length, "event")} on record · ${todays.length} today · ${todays.filter((a) => a.kind === "agent").length} by agents today`}>
        <Seg label="Who did it" value={filter} onPick={(id) => { setFilter(id as Filter); setShown(PAGE); }}
          items={FILTERS.map((f) => ({ id: f.id, label: f.label, count: f.id === "all" ? all.length : all.filter((a) => a.kind === f.id).length }))} />
        <SearchField value={query} onChange={(v) => { setQuery(v); setShown(PAGE); }} placeholder="Search text, customer or job number" />
      </PageHead>

      <div className="ow-act-body">
        <div className="ow-log">
          {!list.length && (
            <Card>
              <Empty title="Nothing matches" sub="Try another word or clear the filters." action={<Btn onClick={clear}>Clear filters</Btn>} />
            </Card>
          )}
          {days.map((day) => (
            <section key={day} aria-label={fmtDay(day)}>
              <h2>{fmtDay(day)}</h2>
              <ol>
                {page.filter((a) => a.at.slice(0, 10) === day).map((a) => {
                  const j = jobOf(d, a.jobId);
                  return (
                    <li key={a.id}>
                      <time>{timeOf(a.at)}</time>
                      <Face a={a} />
                      <div>
                        <p>{a.text}</p>
                        <span>{a.actor}{a.kind === "automation" ? " automation" : ""}</span>
                      </div>
                      {j ? (
                        <button type="button" className="ow-rec" onClick={() => openJob(j.id, "history")}>
                          <b>{customerOf(d, j).name}</b>
                          <em>{j.id}</em>
                        </button>
                      ) : (
                        <span className="ow-rec is-none">No job yet</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
          {list.length > shown && <Btn onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, list.length - shown)} more</Btn>}
        </div>

        <aside>
          <Card title="Who did what" meta={actor ? "Filtered to " + actor : "Press a name to filter"} pad={false}>
            <ul className="ow-actors">
              {actors.map((x) => (
                <li key={x.name}>
                  <button type="button" aria-pressed={actor === x.name} onClick={() => { setActor(actor === x.name ? "" : x.name); setShown(PAGE); }}>
                    <Face a={x.last} />
                    <span>{x.name}</span>
                    <b>{x.n}</b>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  );
}
