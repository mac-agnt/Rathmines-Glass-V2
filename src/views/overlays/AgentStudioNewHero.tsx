import { useEffect, useRef } from "react";
import AgentFace from "../../components/AgentFace";
import { Btn, IconBtn } from "../../components/ui";

type Props = { v: any };

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const str = (x: unknown) => (x == null ? "" : String(x));
/** The logic marks your side of the brief, and a picked option, through its style strings. */
const yours = (m: any) => str(m.rowStyle).includes("flex-end");
const picked = (o: any) => str(o.style).includes("accent-faint");

const Check = ({ size = 11 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

/* New agent › Job: you say the job in plain words, it asks what to cover and
   when to land, and the answers turn into the tasks it will run. */
export default function AgentStudioNewHero({ v }: Props) {
  const d = v.draftAgent || {};
  const thread = list(v.briefThread);
  const tasks = list(v.briefTasks);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el && thread.length) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [thread.length]);

  return (
    <>
      <section className="ag-field">
        <div className="ag-field-head">
          <h3>Tell it the job</h3>
          <span>{v.taskCount}</span>
        </div>
        <div className="ag-brief">
          <div className="ag-brief-thread" ref={box}>
            {v.briefEmpty && (
              <div className="ag-brief-intro">
                <AgentFace shape={d.shape} state={d.state} tint={d.tint} size={32} />
                <div>
                  <p>Good to meet you. What is the main thing you want help with?</p>
                  <small>Say it plainly. It will ask the follow-ups it needs.</small>
                </div>
              </div>
            )}
            {thread.map((m, i) =>
              m.isCard ? (
                <div key={i} className={m.answered ? "ag-q is-done" : "ag-q"}>
                  <div className="ag-q-head">
                    <b>{m.title}</b>
                    {m.live && <small>{m.sub}</small>}
                    {m.answered && (
                      <span className="ag-q-answer">
                        <Check />
                        {m.answerSummary}
                      </span>
                    )}
                  </div>
                  {m.live && (
                    <>
                      <div role="group" aria-label={str(m.title)}>
                        {list(m.options).map((o) => {
                          const on = picked(o);
                          return (
                            <button key={str(o.label)} type="button" className="ag-q-opt" aria-pressed={on} onClick={o.pick}>
                              <span className="ag-q-key">{on ? <Check size={10} /> : o.key}</span>
                              <span>
                                <b>{o.label}</b>
                                <small>{o.meta}</small>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="ag-q-foot">
                        <span>Pick any that fit</span>
                        <Btn size="sm" variant="primary" onClick={m.confirm}>
                          {m.confirmLabel}
                        </Btn>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div key={i} className={yours(m) ? "ag-bmsg is-you" : "ag-bmsg"}>
                  <div>{m.text}</div>
                </div>
              ),
            )}
          </div>
          <div className="ag-brief-input">
            <div className="ag-composer">
              <input value={str(v.briefDraft)} onChange={v.setBriefDraft} onKeyDown={v.onBriefKey} placeholder={v.briefPlaceholder} aria-label={str(v.briefPlaceholder) || "Brief"} />
              <button type="button" className={str(v.briefDraft).trim() ? "ag-send is-ready" : "ag-send is-plain"} onClick={v.sendBrief} aria-label="Send" title="Send">
                <svg className="is-up" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 19V5 M5 12l7-7 7 7" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </section>

      {v.hasTasks && (
        <section className="ag-field">
          <div className="ag-field-head">
            <h3>What it will run</h3>
            <span>{tasks.length === 1 ? "1 task" : tasks.length + " tasks"}</span>
          </div>
          <div className="ag-tasks">
            {tasks.map((t, i) => (
              <div key={i} className="ag-task">
                <span>
                  <Check size={12} />
                </span>
                <span>
                  <b>{t.title}</b>
                  <small>{t.meta}</small>
                </span>
                <IconBtn label={"Remove " + str(t.title)} onClick={t.remove}>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12 M18 6 6 18" />
                  </svg>
                </IconBtn>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
