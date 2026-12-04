import AgentFace from "../../components/AgentFace";
import { InsightList, InsightTiles, leadFigure } from "../../components/insight";
import { ORCH } from "../../logic/orgData";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { pickAnswer } from "../../logic/data";
import { Btn, Chip, IconBtn, Menu, Seg, type MenuItem, type Tone } from "../../components/ui";
import "../../styles/agents.css";
import "../../styles/agent.css";

type Props = { v: any };
type Answer = {
  text?: string;
  tool?: string;
  effect?: string;
  cols?: string[];
  rows?: string[][];
  actions?: [string, number][];
  confirm?: boolean;
  confirmSummary?: string;
};
type Row = { name: string; meta: string; issue: string; bad: boolean };

const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const str = (x: unknown) => (x == null ? "" : String(x));
const titleCase = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
/** The logic only marks your side of the chat through its row style. */
const isYou = (m: any) => str(m.wrapStyle).includes("flex-end");

const P = {
  x: "M6 6l12 12 M18 6 6 18",
  pulse: "M2 12h4l2.5-6 3.5 12 3-8 2 2h5",
  history: "M3 12a9 9 0 1 0 3-6.7 M3 4v4.5h4.5 M12 7.5V12l3 2",
  chat: "M4 5h16v11H8l-4 4V5Z",
  out: "M7 17 17 7 M8 7h9v9",
  right: "M5 12h14 M13 6l6 6-6 6",
  clip: "m20.5 11.5-8.2 8.2a5 5 0 0 1-7-7l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9",
  mic: "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Z M6 11a6 6 0 0 0 12 0 M12 17v3",
  up: "M12 19V5 M5 12l7-7 7 7",
  chev: "m9 6 6 6-6 6",
};

function Icon({ d, size = 14, w = 2, className }: { d: string; size?: number; w?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/* A table answer becomes rows of: the name, what else matters, and the issue in red. */
const SUFFIX = /^(over|late|oldest)$/i;
const ISSUE_COL = /^(over|late|status)$/i;
const BAD = /unassigned|failed|overdue|late|stop|expired/i;
function answerRows(a: Answer): { kv: boolean; items: Row[] } {
  const cols = a.cols || [];
  const rows = a.rows || [];
  if (!rows.length) return { kv: false, items: [] };
  if (cols.length < 3) return { kv: true, items: rows.map((r) => ({ name: str(r[0]), meta: "", issue: str(r[1]), bad: false })) };
  const ii = cols.findIndex((c) => ISSUE_COL.test(c));
  const cell = (r: string[], j: number) => (SUFFIX.test(cols[j] || "") ? `${r[j]} ${cols[j].toLowerCase()}` : str(r[j]));
  return {
    kv: false,
    items: rows.map((r) => ({
      name: str(r[0]),
      meta: r
        .map((_, j) => j)
        .filter((j) => j > 0 && j !== ii)
        .map((j) => cell(r, j))
        .join(" · "),
      issue: ii > 0 ? cell(r, ii) : "",
      bad: ii > 0 && (/^(over|late)$/i.test(cols[ii]) || BAD.test(str(r[ii]))),
    })),
  };
}

const toneOf = (c: unknown): Tone => {
  const s = str(c);
  return s.includes("accent") ? "accent" : s.includes("bad") ? "bad" : s.includes("warn") ? "warn" : s.includes("ok") ? "ok" : s.startsWith("#") ? "info" : "neutral";
};

/** Writes the draft through the logic's own setter, then sends once that draft has landed. */
function useSendLater(draft: string, setDraft: any, send: any) {
  const pending = useRef<string | null>(null);
  useEffect(() => {
    if (pending.current !== null && draft === pending.current) {
      pending.current = null;
      if (send) send();
    }
  });
  return (text: string) => {
    if (draft === text) {
      if (send) send();
      return;
    }
    pending.current = text;
    if (setDraft) setDraft({ target: { value: text } });
  };
}

/** A fresh answer waits behind a typing indicator for a beat. */
function useHeld(len: number, replyLast: boolean) {
  const [held, setHeld] = useState(-1);
  const seen = useRef(len);
  useEffect(() => {
    const prev = seen.current;
    seen.current = len;
    if (len <= prev || !replyLast) return;
    setHeld(len - 1);
    const t = window.setTimeout(() => setHeld(-1), 750);
    return () => {
      window.clearTimeout(t);
      setHeld(-1);
    };
    // replyLast describes the same render as len.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [len]);
  return held;
}

/* Helios, docked to the right like a copilot: chat about what is on screen with
   answers that carry their rows and one action, or a short list of your work. */
export default function HeliosMini({ v }: Props) {
  const box = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [leaving, setLeaving] = useState(false);
  const chat = !v.miniIsWork;
  const thread = list(v.miniThread);
  const tabs = list(v.miniTabs);
  const recent = list(v.miniRecent);
  const sugs = list(v.miniSuggestions);
  const draft = str(v.miniDraft);
  const listening = str(v.miniMicStyle).includes("accent-soft");
  const seen = list(v.crumbs).slice(1).join(" › ") || titleCase(str(v.miniContext).replace(/^sees\s+/i, "")) || "this page";

  const askLater = useSendLater(draft, v.setMiniDraft, v.sendMini);
  const last = thread[thread.length - 1];
  const held = useHeld(thread.length, !!last && !isYou(last));

  const close = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => v.toggleMini(), 180);
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    input.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      const el = box.current;
      if (e.key !== "Escape" || !el || !el.contains(document.activeElement) || el.querySelector(".ui-menu")) return;
      closeRef.current();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  // Opening the chat (or coming back to it from Work) lands on the latest message.
  const scrolled = useRef(false);
  useEffect(() => {
    if (!chat) scrolled.current = false;
  }, [chat]);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (!scrolled.current) {
      scrolled.current = true;
      el.scrollTop = el.scrollHeight;
    } else el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [thread.length, held, chat]);

  const history: MenuItem[] = [
    ...recent.map((r): MenuItem => ({ label: str(r.title) || "Recent conversation", icon: <Icon d={P.chat} size={14} w={1.7} />, onSelect: r.open })),
    ...(recent.length ? ["divider" as const] : []),
    { label: "Open full conversation", icon: <Icon d={P.out} size={13} />, kbd: "O", onSelect: v.goHomeChat },
  ];

  return (
    <aside ref={box} className={cls("ag-mini", leaving && "is-leaving")} aria-label="Helios">
      <header className="ag-mini-head">
        {/* Helios itself: at work while it answers, watching you the rest of the time. */}
        <span className="ag-mini-orb">
          <AgentFace look="hero" shape={ORCH.shape} tint={ORCH.tint} state={held >= 0 ? "working" : "idle"} size={36} />
        </span>
        <div className="ag-mini-title">
          <div>
            <b>Helios</b>
            <Chip tone="accent">Beta</Chip>
          </div>
          <small>Sees {seen}</small>
        </div>
        <div className="ag-mini-tools">
          <Menu
            label="Chat history"
            align="end"
            items={history}
            trigger={(open, toggle) => (
              <IconBtn label="Chat history" onClick={toggle} aria-expanded={open} aria-haspopup="menu">
                <Icon d={P.history} size={15} w={1.8} />
              </IconBtn>
            )}
          />
          <IconBtn label="Close Helios" onClick={close}>
            <Icon d={P.x} size={13} w={2.4} />
          </IconBtn>
        </div>
      </header>

      <div className="ag-mini-tabs">
        <Seg
          size="sm"
          label="Helios view"
          value={str(tabs[chat ? 0 : 1]?.label)}
          onPick={(id) => tabs.find((t) => str(t.label) === id)?.pick()}
          items={tabs.map((t) => ({ id: str(t.label), label: t.label }))}
        />
      </div>

      {chat ? (
        <>
          <div className="ag-mini-body" ref={scroller}>
            {v.miniEmpty ? (
              <div className="ag-hello">
                <h3>{v.miniGreeting}</h3>
                <p>Reads what you can see. Ask about this page, or pick one of these.</p>
                <div className="ag-picks">
                  {sugs.map((s, i) => (
                    <button key={str(s.label)} type="button" className="ag-pick" style={{ "--i": i } as CSSProperties} onClick={s.run}>
                      <Icon d={P.right} size={13} />
                      {s.label}
                    </button>
                  ))}
                </div>
                {v.miniHasRecent && (
                  <div className="ag-recents">
                    <h4>Recent chats</h4>
                    {recent.map((r, i) => (
                      <button key={i} type="button" className="ag-recent" onClick={r.open}>
                        <Icon d={P.chat} size={13} w={1.7} />
                        <span>{r.title}</span>
                        <small>{r.date}</small>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="ag-mthread">
                {thread.map((m, i) => {
                  if (isYou(m))
                    return (
                      <div key={i} className="ag-msg is-you">
                        <div className="ag-bubble">{m.text}</div>
                      </div>
                    );
                  if (i === held)
                    return (
                      <div key={"typing" + i} className="ag-think" role="status">
                        <AgentFace look="hero" shape={ORCH.shape} tint={ORCH.tint} state="working" size={28} greet={false} />
                        <span className="ag-think-line" aria-hidden="true">
                          Working on it
                        </span>
                        <span className="ag-sr">Helios is typing</span>
                      </div>
                    );
                  // The answer's rows and actions come from the same lookup that wrote its text.
                  const q = i > 0 && isYou(thread[i - 1]) ? str(thread[i - 1].text) : "";
                  const found = q ? (pickAnswer(q) as unknown as Answer) : null;
                  const a = found && found.text === m.text ? found : null;
                  const rows = a ? answerRows(a) : { kv: false, items: [] as Row[] };
                  const acts = a ? [...(a.actions || [])].sort((x, y) => y[1] - x[1]) : [];
                  return (
                    <div key={i} className="ag-ans">
                      <span className="ag-ans-who">
                        <span className="ag-ans-face">
                          <AgentFace shape={ORCH.shape} tint={ORCH.tint} state="idle" size={20} />
                        </span>
                        Helios
                      </span>
                      <p>{m.text}</p>
                      {rows.items.length > 0 &&
                        (rows.kv ? (
                          <InsightTiles className="ag-ans-figs" source={a?.tool} items={rows.items.map((r) => ({ label: r.name, value: r.issue }))} />
                        ) : (
                          <InsightList
                            className="ag-ans-list"
                            rows={rows.items.map((r) => {
                              const fig = leadFigure(r.issue);
                              return {
                                title: r.name,
                                note: r.meta || undefined,
                                figure: fig ? fig.figure.text : undefined,
                                unit: fig ? fig.rest : undefined,
                                tone: r.bad ? ("bad" as const) : ("plain" as const),
                                action: !fig && r.issue ? <span className={r.bad ? "in-row-tag is-bad" : "in-row-tag"}>{r.issue}</span> : undefined,
                              };
                            })}
                          />
                        ))}
                      {a?.confirm && a.confirmSummary && (
                        <div className="ag-ans-hold">
                          <Chip tone="warn" dot>
                            Waits for your yes
                          </Chip>
                          <p>{a.confirmSummary}</p>
                        </div>
                      )}
                      {acts.length > 0 && (
                        <div className="ag-ans-acts">
                          {acts.map(([label, primary]) => (
                            <Btn key={label} size="sm" variant={primary ? "primary" : "secondary"} onClick={() => askLater(label)}>
                              {label}
                            </Btn>
                          ))}
                        </div>
                      )}
                      {a?.tool && (
                        <span className="ag-ans-meta">
                          {a.tool}
                          {a.effect ? " · " + a.effect : ""}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="ag-mini-foot">
            {!v.miniEmpty && !draft.trim() && (
              <div className="ag-sugs" role="group" aria-label="Suggested questions">
                {sugs.map((s, i) => (
                  <button key={str(s.label)} type="button" className="ag-sug" style={{ "--i": i } as CSSProperties} onClick={s.run}>
                    {s.label}
                  </button>
                ))}
              </div>
            )}
            <div className="ag-composer">
              <IconBtn label="Attach a record or file" onClick={v.miniAttach}>
                <Icon d={P.clip} size={15} w={1.8} />
              </IconBtn>
              <input
                ref={input}
                value={draft}
                onChange={v.setMiniDraft}
                onKeyDown={v.onMiniKey}
                placeholder={listening ? "Listening…" : "Ask your business anything"}
                aria-label="Ask Helios"
              />
              <IconBtn label={listening ? "Stop dictating" : "Dictate"} className={listening ? "is-on" : undefined} onClick={v.miniDictate} aria-pressed={listening}>
                <Icon d={P.mic} size={15} w={1.8} />
              </IconBtn>
              <button type="button" className={draft.trim() ? "ag-send is-ready" : "ag-send is-plain"} onClick={v.sendMini} aria-label="Send" title="Send">
                <Icon className="is-up" d={P.up} size={16} w={2.2} />
              </button>
            </div>
            <div className={cls("ag-mini-status", listening && "is-on")}>
              <i />
              {listening ? "Listening" : "Enter to send · reads only what you can see"}
            </div>
          </div>
        </>
      ) : (
        <div className="ag-mini-body">
          {list(v.miniWorkSections).map((s, i) => (
            <section key={str(s.title)} className="ag-wl" style={{ "--i": i } as CSSProperties}>
              <button type="button" className="ag-wl-head" aria-expanded={!!s.open} onClick={s.toggle}>
                <span>
                  <Icon d={str(s.icon)} size={15} w={1.7} />
                </span>
                <b>{s.title}</b>
                <Chip tone={toneOf(s.statusColor)} dot>
                  {s.statusText}
                </Chip>
                <Icon d={P.chev} size={13} w={2.2} />
              </button>
              {s.open && (
                <div className="ag-wl-body">
                  {s.isEmpty && <div className="ag-wl-empty">{s.emptyText}</div>}
                  {list(s.rows).map((r, j) => (
                    <div key={j} className="ag-wl-row">
                      <i className={r.isCheck ? undefined : "is-dot"} aria-hidden="true" />
                      <span>{r.title}</span>
                      {r.hasTag && <Chip tone={/high/i.test(str(r.tag)) ? "warn" : "neutral"}>{r.tag}</Chip>}
                    </div>
                  ))}
                  {s.hasLink && (
                    <Btn size="sm" variant="ghost" onClick={s.linkGo}>
                      {s.linkLabel}
                      <Icon d={P.out} size={11} w={2.2} />
                    </Btn>
                  )}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </aside>
  );
}
