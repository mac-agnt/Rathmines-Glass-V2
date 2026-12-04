import { useEffect, useRef, type CSSProperties } from "react";
import { Btn, Card, Chip, Empty, PageHead, Stat } from "../../../components/ui";
import { DASHBOARD_IDEAS, synthesizeCustomArea } from "../../../logic/data";
import { STAGES, health, jobOf, money, outstanding, plural } from "../../../ops/selectors";
import { openJob, useOps } from "../../../ops/store";
import type { Job } from "../../../ops/types";
import { JobRow, Sim } from "../../../ops/ui";
import "../../../styles/ops.css";
import "../../../styles/metrics-custom.css";

type Aspect = { id: string; label: string; custom?: boolean; active: boolean; pick: () => void };
type Area = { id: string; label: string; matched: boolean; jobIds: string[]; value: number; description: string };

/* A dashboard you added by naming it. The nine operational pages are drawn by ops/OpsModule;
   this one matches the words in its name against the live records and shows what it found.
   Adding and removing write through v, so the rail and this page stay in step. */
export default function Metrics({ v }: { v: any }) {
  const { data } = useOps();
  const area = synthesizeCustomArea(String(v.metricsAspect || "")) as Area | null;
  const aspects: Aspect[] = v.aspects || [];
  const current = aspects.find((x) => x.active);
  const ideas = (DASHBOARD_IDEAS as string[]).filter((name) => !aspects.some((x) => x.label.toLowerCase() === name.toLowerCase()));

  // Add dashboard can be pressed from the rail while this page is scrolled: bring the name box to you.
  const nameBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (v.filterMenuOpen) nameBox.current?.focus();
  }, [v.filterMenuOpen]);

  const jobs = (area?.jobIds || []).map((id) => jobOf(data, id)).filter((j): j is Job => !!j);
  const red = jobs.filter((j) => health(data, j).light === "red").length;
  const owed = jobs.reduce((t, j) => t + outstanding(data, j), 0);
  const stages = STAGES.map((s) => ({ ...s, n: jobs.filter((j) => j.stage === s.id).length })).filter((s) => s.n);
  const most = Math.max(1, ...stages.map((s) => s.n));

  return (
    <div className="ui-page mc">
      <PageHead
        title={area?.label || "Dashboard"}
        sub={area ? `${plural(jobs.length, "live job")} · ${money(area.value)} in value · ${red ? plural(red, "job") + " needing attention" : "nothing overdue or blocked"}` : "Name a dashboard to build it from the live records."}
        actions={
          <>
            {current?.custom && <Btn onClick={v.removeDashboard}>Remove dashboard</Btn>}
            <Btn variant="solid" onClick={v.toggleFilterMenu} aria-expanded={!!v.filterMenuOpen}>
              Add dashboard
            </Btn>
          </>
        }
      >
        <Sim>Illustrative</Sim>
      </PageHead>

      {v.filterMenuOpen && (
        <Card title="New dashboard" meta="Describe it in a few words. It joins the side rail for this session.">
          <form
            className="mc-new"
            onSubmit={(e) => {
              e.preventDefault();
              v.addCustomFilter();
            }}
          >
            <input ref={nameBox} className="mc-input" value={v.customFilter || ""} onChange={v.setCustomFilter} placeholder="For example, Rathmines sash repairs" aria-label="Dashboard name" />
            <Btn type="submit" variant="primary" disabled={!String(v.customFilter || "").trim()}>
              Create
            </Btn>
            <Btn type="button" variant="ghost" onClick={v.toggleFilterMenu}>
              Cancel
            </Btn>
          </form>
          {ideas.length > 0 && (
            <div className="mc-ideas" role="group" aria-label="Suggested dashboards">
              {ideas.map((name) => (
                <Btn key={name} size="sm" onClick={() => v.addDashboard(name)}>
                  {name}
                </Btn>
              ))}
            </div>
          )}
        </Card>
      )}

      {area && (
        <>
          <p className="mc-note">
            {!area.matched && (
              <Chip tone="warn" dot>
                No match
              </Chip>
            )}
            {area.description} Figures come straight from the demo records. Nothing here is a forecast.
          </p>

          <Card>
            <div className="mc-stats">
              <Stat label="Live jobs" value={jobs.length} />
              <Stat label="Quoted or estimated value" value={money(area.value)} />
              <Stat label="Still to be paid" value={money(owed)} />
              <Stat label="Overdue or blocked" value={red} tone={red ? "bad" : undefined} />
            </div>
          </Card>

          {jobs.length === 0 ? (
            <Card>
              <Empty title="No live job matches" sub="Records that match will appear here as they are added." />
            </Card>
          ) : (
            <div className="mc-grid">
              <Card title="By stage" meta={plural(stages.length, "stage")}>
                <ul className="mc-bars">
                  {stages.map((s, i) => (
                    <li key={s.id} style={{ "--i": i } as CSSProperties}>
                      <span>{s.label}</span>
                      <i aria-hidden="true">
                        <b style={{ transform: `scaleX(${s.n / most})` }} />
                      </i>
                      <em>{s.n}</em>
                    </li>
                  ))}
                </ul>
              </Card>
              <Card title="Jobs" meta="Most pressing first">
                <div className="op-list">
                  {jobs.map((j) => (
                    <JobRow key={j.id} d={data} job={j} onOpen={() => openJob(j.id)} />
                  ))}
                </div>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
