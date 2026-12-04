import AgentFace from "../../components/AgentFace";
import { Btn, Chip } from "../../components/ui";

type Props = { v: any };

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const str = (x: unknown) => (x == null ? "" : String(x));
const sentence = (s: string) => {
  const t = s.trim().toLowerCase();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
};

/* Tune › Sync: the agent and the ontology it was trained on, what it has read, and a way to retrain. */
export default function AgentStudioTuneHero({ v }: Props) {
  const d = v.draftAgent || {};
  const busy = !!v.trainBusy;
  return (
    <section className="ag-sync">
      <div className="ag-sync-link" aria-hidden="true">
        <span className="ag-sync-node">
          <AgentFace shape={d.shape} state={d.state} tint={d.tint} size={40} />
        </span>
        <span className={busy ? "ag-sync-wire is-busy" : "ag-sync-wire"} />
        <span className="ag-sync-node">
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
            <circle cx="20" cy="20" r="14" stroke="var(--accent-line)" strokeWidth="1" strokeDasharray="2 4" />
            <path d="M20 20 20 6.5 M20 20 32 14 M20 20 30 29 M20 20 10 29 M20 20 8 14" stroke="var(--accent-line)" strokeWidth="1" />
            <path d="M20 6.5 32 14 M10 29 30 29" stroke="var(--accent-line)" strokeWidth=".7" opacity=".6" />
            <circle cx="20" cy="20" r="5" fill="var(--accent)" />
            <circle cx="20" cy="6.5" r="2.6" fill="var(--accent)" opacity=".9" />
            <circle cx="32" cy="14" r="2.2" fill="var(--accent)" opacity=".7" />
            <circle cx="30" cy="29" r="2.4" fill="var(--accent)" opacity=".8" />
            <circle cx="10" cy="29" r="2" fill="var(--accent)" opacity=".6" />
            <circle cx="8" cy="14" r="2.4" fill="var(--accent)" opacity=".75" />
          </svg>
        </span>
      </div>
      <h3>{(str(d.name) || "This agent") + " + the ontology"}</h3>
      <div className="ag-sync-state">
        <Chip tone={busy ? "accent" : "ok"} dot>
          {busy ? "Retraining · " + sentence(str(v.trainPhaseLabel)) : "Fully synced"}
        </Chip>
      </div>
      <div className="ag-sync-stats">
        {list(v.syncStats).map((t) => (
          <div key={str(t.label)}>
            <b>{t.value}</b>
            <span>{sentence(str(t.label))}</span>
          </div>
        ))}
      </div>
      <div className="ag-sync-foot">
        <p>{busy ? "Retraining now. It writes a fresh prompt when the last phase lands." : v.trainBody}</p>
        <Btn
          size="sm"
          icon={
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 11a8 8 0 1 0-2.3 5.7 M20 5v6h-6" />
            </svg>
          }
          onClick={v.retrain}
          disabled={busy}
        >
          Retrain
        </Btn>
      </div>
    </section>
  );
}
