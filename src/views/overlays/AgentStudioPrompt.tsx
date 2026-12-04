import type { CSSProperties } from "react";
import { Btn, Chip } from "../../components/ui";

type Props = { v: any };

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const str = (x: unknown) => (x == null ? "" : String(x));
const sentence = (s: string) => {
  const t = s.trim().toLowerCase();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
};
const yours = (m: any) => str(m.rowStyle).includes("flex-end");

/* Tune › Prompt: the system prompt the agent wrote for itself, editable by hand,
   and a line to ask for a change that the agent pins to that prompt. */
export default function AgentStudioPrompt({ v }: Props) {
  const tunes = list(v.tuneThread);
  return (
    <>
      <section className="ag-field">
        <div className="ag-field-head">
          <h3>Pinned system prompt</h3>
          <span>{sentence(str(v.sysMeta))}</span>
        </div>
        <div className="ag-prompt">
          <div className="ag-prompt-bar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z M14 3v5h5" />
            </svg>
            <b>prompt.md</b>
            <span>{v.sysLines}</span>
            <span>{v.sysTokens}</span>
            <span className="ui-spacer" />
            {v.sysClean && <Chip>Saved with the agent</Chip>}
            {v.sysEdited && (
              <>
                <Chip tone="accent" dot>
                  Edited · applies next run
                </Chip>
                <Btn size="sm" variant="ghost" onClick={v.revertPrompt}>
                  Revert
                </Btn>
              </>
            )}
          </div>
          <textarea value={str(v.sysPrompt)} onChange={v.setSysPrompt} spellCheck={false} aria-label="System prompt" />
        </div>
      </section>

      <section className="ag-field">
        <div className="ag-field-head">
          <h3>Ask for a change</h3>
          <span>{v.hasTuneThread ? v.tuneCountLabel + " pinned" : "It writes the change into the prompt"}</span>
        </div>
        {v.hasTuneThread && (
          <div className="ag-tune-thread" aria-live="polite">
            {tunes.map((m, i) => (
              <div key={i} className={yours(m) ? "ag-bmsg is-you" : "ag-bmsg"}>
                <div>{m.text}</div>
              </div>
            ))}
          </div>
        )}
        <div className="ag-sugs is-wrap" role="group" aria-label="Suggested changes">
          {list(v.quickTunes).map((q, i) => (
            <button key={str(q.label)} type="button" className="ag-sug" style={{ "--i": i } as CSSProperties} onClick={q.apply}>
              {q.label}
            </button>
          ))}
        </div>
        <div className="ag-composer">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3.5 13.6 8 18 9.6 13.6 11.2 12 15.7 10.4 11.2 6 9.6 10.4 8Z M18.5 15.5l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7Z" />
          </svg>
          <input value={str(v.tuneDraft)} onChange={v.setTuneDraft} onKeyDown={v.onTuneKey} placeholder="Ask for a change, like “stop mentioning margin”" aria-label="Ask for a change" />
          <button type="button" className={str(v.tuneDraft).trim() ? "ag-send is-ready" : "ag-send is-plain"} onClick={v.sendTune} aria-label="Send" title="Send">
            <svg className="is-up" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 19V5 M5 12l7-7 7 7" />
            </svg>
          </button>
        </div>
      </section>
    </>
  );
}
