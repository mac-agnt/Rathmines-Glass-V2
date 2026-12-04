import type { CSSProperties } from "react";
import { Btn, Chip, Drawer, type Tone } from "../../components/ui";
import "../../styles/records.css";

type Props = { v: any };

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const sentence = (s: string) => {
  const t = String(s || "").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const statusTone = (s: string): Tone => (/fail/i.test(s) ? "bad" : /approv|wait|pend/i.test(s) ? "warn" : /health|active|live/i.test(s) ? "ok" : "neutral");
const runTone = (r: string): Tone => (r === "ok" ? "ok" : r === "partial" ? "warn" : "bad");

/* An operation's record (workflow, routine, report or task): what it does, why,
   its numbers, its steps and its recent runs. Shown while v.detail.open. */
export default function RecordDetail({ v }: Props) {
  const d = v.detail || {};
  const steps = list(d.steps);
  return (
    <Drawer
      open={!!d.open}
      onClose={() => d.close?.()}
      title={d.name}
      sub={sentence(d.kindLabel)}
      width={580}
      actions={
        d.status ? (
          <Chip tone={statusTone(String(d.status))} dot>
            {d.status}
          </Chip>
        ) : null
      }
    >
      {d.what && <p className="rc-det-what">{d.what}</p>}
      {d.why && (
        <div className="rc-det-why">
          <b>Why it exists</b>
          <p>{d.why}</p>
        </div>
      )}

      <div className="rc-facts">
        {list(d.facts).map((f) => (
          <div key={f.k} className="rc-fact">
            <span>{sentence(f.k)}</span>
            <b style={{ color: f.color }} title={f.v}>
              {f.v}
            </b>
          </div>
        ))}
      </div>

      <h3 className="rc-h3">Workflow steps</h3>
      <ol className="rc-steps">
        {steps.map((s, i) => (
          <li key={i} className={["rc-step", i === 0 && "is-first", s.isGate && "is-gate"].filter(Boolean).join(" ")} style={{ "--i": i } as CSSProperties}>
            <span className="rc-step-rail">
              <span className="rc-step-n">{s.n}</span>
              <span className="rc-step-line" />
            </span>
            <div className="rc-step-body">
              <div className="rc-step-top">
                <b>{s.verb}</b>
                {s.isGate && (
                  <Chip tone="warn" dot>
                    Waits for a person
                  </Chip>
                )}
              </div>
              <p>{s.detail}</p>
            </div>
          </li>
        ))}
      </ol>

      <h3 className="rc-h3">Recent runs</h3>
      <div className="rc-runs">
        {list(d.runs).map((r, i) => (
          <div key={i} className="rc-run">
            <div className="rc-run-top">
              <span className="rc-run-dot" style={{ background: r.dot }} />
              <b>{r.started}</b>
              <span>{r.duration}</span>
              <Chip tone={runTone(String(r.result))}>{r.result === "ok" ? "OK" : sentence(r.result)}</Chip>
            </div>
            <div className="rc-run-meta">
              <span>{r.records}</span>
              <span>{r.cost}</span>
            </div>
            {r.hasError && <div className="rc-run-err">{r.error}</div>}
          </div>
        ))}
      </div>

      <Btn className="rc-audit">Full audit log</Btn>
    </Drawer>
  );
}
