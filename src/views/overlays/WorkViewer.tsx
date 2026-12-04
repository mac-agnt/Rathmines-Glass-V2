import { useEffect, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Avatar, Btn, Chip, Seg, Tabs, hueOf, type Tone } from "../../components/ui";
import { arr } from "../../runtime/template";
import { Ico } from "../pages/work/Ico";
import "../../styles/tasks.css";

/* The work viewer: one right-side sheet for a piece of work.
   AppShell mounts it for an approval (v.workViewer: the work, the thinking and
   the trail, then Approve). Work › Tasks mounts it with a task. Both use the
   Drawer look from ui.css; this sheet adds a footer and leave(then), so a
   decision slides the sheet away before it lands. */

const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

/** "PURCHASE ORDER" → "Purchase order". */
export const sentence = (s: unknown) => {
  const t = String(s ?? "");
  return t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : t;
};

/** "Mins" is the seed's placeholder for a task with no estimate. */
export const estimate = (mins: string) => (!mins || /^mins$/i.test(mins) ? "No estimate" : mins);

export const PATH = {
  play: "M7 4.5v15l13-7.5-13-7.5Z",
  pause: "M9 5.5v13 M15 5.5v13",
  arrow: "M5 12h13 M13 6.5 18.5 12 13 17.5",
  warn: "M12 4.8 21 20H3l9-15.2Z M12 10.5v4 M12 17h.01",
};

const toneOfDot = (d: unknown): Tone => {
  const s = String(d ?? "");
  return /--ok/.test(s) ? "ok" : /--warn/.test(s) ? "warn" : /--bad/.test(s) ? "bad" : "neutral";
};

/** An avatar from initials (tasks carry "AN", not a full name). */
export function Who({ ini, name, size = 24 }: { ini: string; name?: string; size?: number }) {
  const label = name || ini;
  return (
    <span
      className="ui-av"
      role="img"
      aria-label={label}
      title={label}
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.36)), background: hueOf(label) }}
    >
      {ini}
    </span>
  );
}

/* ── the sheet ─────────────────────────────────────────────────────────── */

export type Leave = (then?: () => void) => void;

export function Sheet({ label, title, sub, icon, footer, width = 560, onClose, leaveRef, children }: {
  label: string;
  title: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  footer?: ReactNode;
  width?: number;
  onClose: () => void;
  leaveRef?: MutableRefObject<Leave | null>;
  children: ReactNode;
}) {
  const [leaving, setLeaving] = useState(false);
  const gone = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const closeBtn = useRef<HTMLButtonElement>(null);
  const leave = useRef<Leave>(() => {});
  leave.current = (then) => {
    if (gone.current) return;
    gone.current = true;
    setLeaving(true);
    window.setTimeout(() => (then ?? closeRef.current)(), 210);
  };
  if (leaveRef) leaveRef.current = (then) => leave.current(then);

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") leave.current();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      if (back && back.isConnected) back.focus({ preventScroll: true });
    };
  }, []);

  // Portalled to the themed root: page entrance animations would otherwise trap a fixed sheet.
  return createPortal(
    <div className={cls("ui-drawer", leaving && "is-leaving")} role="dialog" aria-modal="true" aria-label={label}>
      <div className="ui-scrim" onClick={() => leave.current()} />
      <aside className="ui-sheet tk-sheet" style={{ width: `min(${width}px, calc(calc(100 * var(--avw)) - 24px))` }}>
        <header className="ui-sheet-head">
          <div className="tk-sheet-title">
            {icon && <span className="tk-sheet-icon">{icon}</span>}
            <div>
              <h2>{title}</h2>
              {sub && <p>{sub}</p>}
            </div>
          </div>
          <div className="ui-sheet-actions">
            <button ref={closeBtn} type="button" className="ui-icon-btn" aria-label="Close" title="Close" onClick={() => leave.current()}>
              <Ico d="x" size={14} sw={2.2} />
            </button>
          </div>
        </header>
        <div className="ui-sheet-body">{children}</div>
        {footer && <footer className="tk-sheet-foot">{footer}</footer>}
      </aside>
    </div>,
    document.querySelector("[data-theme]") || document.body,
  );
}

/* ── entry ─────────────────────────────────────────────────────────────── */

export type TaskSheetData = {
  title: string;
  client: string;
  status: string;
  statuses: string[];
  statusTone: Tone;
  priority: string;
  prioTone: Tone;
  due: string;
  late: boolean;
  day: string;
  mins: string;
  who: string;
  whoName: string;
  done: boolean;
  timer: { on: boolean; running: boolean; clock: string; preset: number; toggle: () => void; finish: () => void };
  approval: { title: string; sub: string; open: () => void } | null;
  setStatus: (status: string) => void;
  reopen: () => void;
  start: () => void;
};

type Props = { v: any; task?: TaskSheetData | null; onClose?: () => void };

export default function WorkViewer({ v, task, onClose }: Props) {
  if (task) return <TaskSheet t={task} onClose={onClose ?? (() => {})} />;
  const w = v?.workViewer;
  if (!w?.open) return null;
  return <ApprovalSheet key={w.id} w={w} />;
}

/* ── an approval: the work, how it got here, who it passed through ─────── */

function ApprovalSheet({ w }: { w: any }) {
  const leave = useRef<Leave | null>(null);
  const tabs = arr(w.tabs);
  const tab = w.onThinking ? "1" : w.onTrail ? "2" : "0";
  const effects = String(w.effectCount ?? "");
  return (
    <Sheet
      label={String(w.title ?? "Approval")}
      title={w.title}
      sub={w.subject}
      icon={<Ico d={w.kindIcon} size={17} />}
      width={640}
      leaveRef={leave}
      onClose={() => w.close?.()}
      footer={
        <>
          <p>{w.footer}</p>
          {w.pending && (
            <>
              <Btn variant="ghost" onClick={() => leave.current?.()}>
                Request changes
              </Btn>
              <Btn variant="primary" icon={<Ico d="check" size={14} sw={2.2} />} onClick={() => leave.current?.(() => w.approve?.())}>
                Approve
              </Btn>
            </>
          )}
          {w.decided && (
            <Chip tone="ok" dot>
              Decided
            </Chip>
          )}
        </>
      }
    >
      <div className="tk-wv-chips">
        {w.label && <Chip tone="accent">{sentence(w.label)}</Chip>}
        {w.age && (
          <Chip>
            <Ico d="clock" size={12} />
            {w.age}
          </Chip>
        )}
        {effects && (
          <Chip tone={/^no effects/i.test(effects) ? "ok" : "warn"} dot>
            {effects}
          </Chip>
        )}
      </div>
      {w.hasFacts && (
        <div className="tk-wv-facts">
          {arr(w.facts).map((f: any) => (
            <div key={f.label} className="tk-wv-fact">
              <span>{f.label}</span>
              <b>{f.value}</b>
            </div>
          ))}
        </div>
      )}
      <Tabs label="Approval detail" value={tab} onPick={(id) => tabs[Number(id)]?.pick?.()} items={tabs.map((t: any, i: number) => ({ id: String(i), label: t.label }))} />
      {w.onWork && <TheWork w={w} />}
      {w.onThinking && <Thinking w={w} />}
      {w.onTrail && <Trail w={w} />}
    </Sheet>
  );
}

function TheWork({ w }: { w: any }) {
  const cols = arr(w.cols);
  const right = cols.map((c: any) => /text-align:\s*right/.test(String(c?.style ?? "")));
  const grid = cols.map((_: any, i: number) => (i === 0 ? "minmax(0,2.2fr)" : "minmax(0,1fr)")).join(" ");
  const totals = arr(w.totals);
  return (
    <>
      <section className="tk-wv-panel">
        <h3>{w.headline}</h3>
        <p>{w.sub}</p>
        {w.isDoc && (
          <div className="tk-wv-doc">
            {arr(w.doc).map((d: any) => (
              <div key={d.heading}>
                <h4>{d.heading}</h4>
                <p>{d.body}</p>
              </div>
            ))}
          </div>
        )}
        {w.isTable && (
          <div className="tk-wv-table" style={{ "--cols": grid } as CSSProperties}>
            <div className="tk-wv-tr is-head">
              {cols.map((c: any, i: number) => (
                <span key={i} className={right[i] ? "is-r" : undefined}>
                  {c.label}
                </span>
              ))}
            </div>
            {arr(w.rows).map((r: any, ri: number) => (
              <div key={ri} className="tk-wv-tr" style={{ "--i": ri } as CSSProperties}>
                {arr(r.cells).map((c: any, ci: number) => (
                  <span key={ci} className={right[ci] ? "is-r" : undefined}>
                    {c.v}
                  </span>
                ))}
              </div>
            ))}
          </div>
        )}
        {w.isDiff && (
          <div className="tk-wv-diff">
            {arr(w.diff).map((d: any) => (
              <div key={d.field} className={cls("tk-wv-diffrow", d.same && "is-same")}>
                <span>{d.field}</span>
                <span className="tk-wv-from">{d.from}</span>
                {d.changed ? (
                  <>
                    <Ico d={PATH.arrow} size={13} sw={1.9} />
                    <span className="tk-wv-to">{d.to}</span>
                  </>
                ) : (
                  <Chip>Unchanged</Chip>
                )}
              </div>
            ))}
          </div>
        )}
        {w.hasTotals && (
          <div className="tk-wv-totals">
            {totals.map((t: any, i: number) => (
              <div key={t.label} className={cls("tk-wv-total", i === totals.length - 1 && "is-last")}>
                <span>{t.label}</span>
                <b>{t.value}</b>
              </div>
            ))}
          </div>
        )}
      </section>
      {w.risk && (
        <div className="tk-wv-risk">
          <Ico d={PATH.warn} size={15} sw={1.9} />
          <div>
            <b>What is not covered</b>
            {w.risk}
          </div>
        </div>
      )}
    </>
  );
}

function Thinking({ w }: { w: any }) {
  const steps = arr(w.thinking);
  return (
    <section className="tk-wv-panel">
      <h3>How it got here</h3>
      <p>Each check Pulse ran before this reached you</p>
      <ol className="tk-wv-steps">
        {steps.map((t: any, i: number) => (
          <li key={i} className="tk-wv-step" style={{ "--i": i } as CSSProperties}>
            <span className="tk-wv-step-n">
              <b>{t.n}</b>
              {i < steps.length - 1 && <i />}
            </span>
            <span className="tk-wv-step-text">
              <b>{t.step}</b>
              <span>{t.detail}</span>
            </span>
          </li>
        ))}
      </ol>
      <h4 className="tk-wv-h">Tools that ran or will run</h4>
      <div className="tk-wv-tools">
        {arr(w.tools).map((t: any) => (
          <Chip key={t.name} tone={t.effect === "external" ? "bad" : t.effect === "write" ? "warn" : "neutral"}>
            <b>{t.name}</b>
            {t.effect}
          </Chip>
        ))}
      </div>
      <p className="tk-wv-note">Reads already ran. Anything marked write or external runs only after you approve.</p>
    </section>
  );
}

function Trail({ w }: { w: any }) {
  return (
    <section className="tk-wv-panel">
      <h3>Who it passed through</h3>
      <p>Every step is written against the person who took it</p>
      <ol className="tk-wv-trail">
        {arr(w.steps).map((s: any, i: number) => (
          <li key={i} className="tk-wv-person" style={{ "--i": i } as CSSProperties}>
            <Avatar name={String(s.who)} size={28} />
            <b>{s.who}</b>
            <Chip tone={toneOfDot(s.dot)} dot>
              {s.state}
            </Chip>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ── a task: status, the facts, the focus timer, a linked approval ─────── */

function TaskSheet({ t, onClose }: { t: TaskSheetData; onClose: () => void }) {
  const leave = useRef<Leave | null>(null);
  const timer = t.timer;
  return (
    <Sheet
      label={t.title}
      title={t.title}
      sub={t.client}
      icon={<Ico d="checkbox" size={17} />}
      width={540}
      leaveRef={leave}
      onClose={onClose}
      footer={
        <>
          <p>{t.done ? "Done. Reopen it to put it back on the board." : `Assigned to ${t.whoName}.`}</p>
          {t.done ? (
            <Btn variant="primary" icon={<Ico d="restore" size={14} />} onClick={t.reopen}>
              Reopen
            </Btn>
          ) : (
            <Btn variant="primary" icon={<Ico d="check" size={14} sw={2.2} />} onClick={() => t.setStatus("Done")}>
              Mark done
            </Btn>
          )}
        </>
      }
    >
      <div className="tk-wv-chips">
        <Chip tone={t.statusTone} dot>
          {t.status}
        </Chip>
        <Chip tone={t.prioTone}>
          <Ico d="flag" size={11} />
          {t.priority}
        </Chip>
        {t.late && !t.done && <Chip tone="bad">Overdue</Chip>}
      </div>
      <div className="tk-ts-row">
        <span className="tk-ts-label">Status</span>
        <Seg size="sm" label="Status" value={t.status} onPick={t.setStatus} items={t.statuses.map((s) => ({ id: s, label: s }))} />
      </div>
      <div className="tk-wv-facts is-2">
        <div className="tk-wv-fact">
          <span>Owner</span>
          <b>
            <Who ini={t.who} name={t.whoName} size={20} />
            {t.whoName}
          </b>
        </div>
        <div className="tk-wv-fact">
          <span>Due</span>
          <b className={t.late && !t.done ? "is-late" : undefined}>{t.due}</b>
        </div>
        <div className="tk-wv-fact">
          <span>Estimate</span>
          <b>{estimate(t.mins)}</b>
        </div>
        <div className="tk-wv-fact">
          <span>Planned for</span>
          <b>{t.day}</b>
        </div>
      </div>
      <div className={cls("tk-ts-timer", timer.on && "is-on")}>
        <div>
          <b>
            {timer.on && timer.running && <i className="tk-live" />}
            {timer.on ? `${timer.clock} left` : "Focus timer"}
          </b>
          <span>
            {timer.on
              ? timer.running
                ? "Running on this task. Finishing logs the minutes against it."
                : "Paused on this task."
              : t.done
                ? "This task is done."
                : `Start a ${timer.preset} minute session. The minutes are logged against this task.`}
          </span>
        </div>
        {timer.on ? (
          <>
            <Btn size="sm" icon={<Ico d={timer.running ? PATH.pause : PATH.play} size={12} />} onClick={timer.toggle}>
              {timer.running ? "Pause" : "Resume"}
            </Btn>
            <Btn size="sm" variant="ghost" onClick={timer.finish}>
              Finish
            </Btn>
          </>
        ) : (
          !t.done && (
            <Btn size="sm" icon={<Ico d={PATH.play} size={12} />} onClick={t.start}>
              Start
            </Btn>
          )
        )}
      </div>
      {t.approval && (
        <div className="tk-ts-row">
          <span className="tk-ts-label">Linked approval</span>
          <div className="tk-ts-link">
            <div>
              <b>{t.approval.title}</b>
              <span>{t.approval.sub}</span>
            </div>
            <Btn
              size="sm"
              icon={<Ico d="eye" size={14} />}
              onClick={() => {
                const open = t.approval?.open;
                leave.current?.(() => {
                  onClose();
                  open?.();
                });
              }}
            >
              Open
            </Btn>
          </div>
        </div>
      )}
    </Sheet>
  );
}
