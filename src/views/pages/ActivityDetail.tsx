import { useState } from "react";
import { Btn, Chip, Drawer, type Tone } from "../../components/ui";
import "../../styles/admin.css";

type Props = { v: any };

/* One event from Activity, opened from a stream row, a triage row or the audit
   trail. Shown while v.act.detailOpen; the Drawer handles Esc, the scrim and
   the slide out, then calls v.act.closeDetail. */

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const sentence = (s: unknown) => {
  const t = String(s ?? "").toLowerCase();
  return (t.charAt(0).toUpperCase() + t.slice(1)).replace(/\bai\b/gi, "AI").replace(/\bid\b/gi, "ID");
};
const STATUS_TONE: Record<string, Tone> = { completed: "ok", working: "accent", failed: "bad", "awaiting approval": "warn" };
const LOCK = "M6.5 10.5h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5Z M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3";

export default function ActivityDetail({ v }: Props) {
  const d = v.act?.detail || {};
  const facts = list(d.facts);
  const [undone, setUndone] = useState(false);
  const stream = String(d.eyebrow || "").split(" · ")[0];
  const source = facts.find((f) => f.k === "SOURCE SYSTEM")?.v;
  const sub = [stream && sentence(stream), source].filter(Boolean).join(" · ");

  return (
    <Drawer
      open={!!v.act?.detailOpen}
      onClose={() => v.act?.closeDetail?.()}
      title={d.title}
      sub={sub}
      width={540}
      actions={
        <Chip tone={STATUS_TONE[String(d.status)] || "neutral"} dot>
          {d.status}
        </Chip>
      }
    >
      <p className="ad-det-note">{d.note}</p>

      <section className="ad-det-box">
        <h3 className="ad-det-h">Why this happened</h3>
        <p>{d.why}</p>
      </section>

      <dl className="ad-det-facts">
        {facts.map((f) => (
          <div key={f.k}>
            <dt>{sentence(f.k)}</dt>
            <dd title={String(f.v)}>{f.v}</dd>
          </div>
        ))}
      </dl>

      {d.hasDiff && (
        <section>
          <h3 className="ad-det-h">Before and after</h3>
          <div className="ad-det-diff">
            <div>
              <span>Field</span>
              <span>Before</span>
              <span>After</span>
            </div>
            {list(d.diff).map((row) => (
              <div key={row.field}>
                <span>{row.field}</span>
                <span>
                  <s>{row.before}</s>
                </span>
                <span>
                  <b>{row.after}</b>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h3 className="ad-det-h">Related records</h3>
        <div className="ad-det-rel">
          {list(d.related).map((rl, i) => (
            <Chip key={i + String(rl)}>{rl}</Chip>
          ))}
        </div>
      </section>

      {undone && <p className="ad-det-undone">Reversed. The undo is written to the audit log as you.</p>}

      <footer className="ad-det-foot">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={LOCK} />
        </svg>
        <span title={d.audit}>{d.audit}</span>
        {d.canUndo && (
          <Btn size="sm" disabled={undone} onClick={() => setUndone(true)}>
            {undone ? "Undone" : "Undo"}
          </Btn>
        )}
      </footer>
    </Drawer>
  );
}
