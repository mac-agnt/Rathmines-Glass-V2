import AgentFace from "../../components/AgentFace";
import { Btn, Chip } from "../../components/ui";

type Props = { v: any };

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const str = (x: unknown) => (x == null ? "" : String(x));
const sentence = (s: string) => {
  const t = s.trim().toLowerCase();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
};

const R = 36;
const C = 2 * Math.PI * R;

/* Training: the ring fills phase by phase while the agent reads the ontology and
   writes its own prompt; finished phases land in the log underneath. */
export default function AgentStudioTraining({ v }: Props) {
  const d = v.draftAgent || {};
  const busy = !!v.trainBusy;
  const done = !!v.trainSteps && !busy;
  const pct = busy ? (parseFloat(str(v.trainPct)) || 0) / 100 : done ? 1 : 0;
  return (
    <section className={busy ? "ag-train is-busy" : done ? "ag-train is-done" : "ag-train"}>
      <div className="ag-train-top">
        <div className="ag-ring">
          {busy && <span className="ag-ring-halo" aria-hidden="true" />}
          <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
            <circle className="ag-ring-track" cx="42" cy="42" r={R} />
            <circle className="ag-ring-fill" cx="42" cy="42" r={R} strokeDasharray={C.toFixed(1)} strokeDashoffset={(C * (1 - pct)).toFixed(1)} />
          </svg>
          {busy && <span className="ag-ring-spin" aria-hidden="true" />}
          <span className="ag-ring-face">
            <AgentFace shape={d.shape} state={d.state} tint={d.tint} size={42} />
          </span>
        </div>
        <div className="ag-train-text" aria-live="polite">
          <div className="ag-train-title">
            <b>{v.trainTitle}</b>
            <Chip tone={busy ? "accent" : done ? "ok" : "neutral"} dot={busy || done}>
              {busy ? sentence(str(v.trainPhaseLabel)) : done ? "Ready" : "Not trained yet"}
            </Chip>
            {busy && <em>{v.trainPct}</em>}
          </div>
          <p>{v.trainBody}</p>
        </div>
        {v.trainIdle && (
          <Btn
            variant={done ? "secondary" : "primary"}
            icon={
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={done ? "M20 11a8 8 0 1 0-2.3 5.7 M20 5v6h-6" : "M12 3.5 13.6 8 18 9.6 13.6 11.2 12 15.7 10.4 11.2 6 9.6 10.4 8Z"} />
              </svg>
            }
            onClick={v.train}
          >
            {v.trainLabel}
          </Btn>
        )}
      </div>
      {v.trainSteps && (
        <div className="ag-log">
          {list(v.trainLog).map((s, i) => (
            <div key={i} className="ag-log-row">
              <i>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
              </i>
              <span>{s.text}</span>
              <small>{s.meta}</small>
            </div>
          ))}
          {busy && (
            <div className="ag-log-row is-now">
              <i aria-hidden="true" />
              <span>{v.trainBody}</span>
              <small>{v.trainPct}</small>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
