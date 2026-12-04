import { useState, type CSSProperties } from "react";
import { Btn, Card, Check, Chip, Drawer, Empty, IconBtn, Menu, Seg } from "../../../../components/ui";
import { arr } from "../../../../runtime/template";
import { PATH, estimate, sentence } from "../../../overlays/WorkViewer";
import { Ico } from "../Ico";

/* The top of Work › Tasks: today's focus (up to three things to ship), the focus
   timer as a card of its own, and the end-of-day wrap-up. Work.tsx owns the task
   model and passes in tasks and what to do with them. */

export type DeckTask = { key: string; rkey: string; title: string; client: string; due: string; late: boolean; mins: string; priority: string; done: boolean };
export type DeckClock = { state: "idle" | "running" | "paused"; task: string | null; preset: number; total: number; remain: number; label: string; up: boolean };

const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
export const FOCUS_MAX = 3;
const TARGET = "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z M12 12h.01";

/* ── today's focus ─────────────────────────────────────────────────────── */

export function FocusCard({ picks, candidates, clock, onAdd, onRemove, onSuggest, onToggle, onStart, onOpen }: {
  picks: DeckTask[];
  /** Open tasks not picked yet, best first. */
  candidates: DeckTask[];
  clock: DeckClock;
  onAdd: (key: string) => void;
  onRemove: (key: string) => void;
  onSuggest: () => void;
  onToggle: (t: DeckTask) => void;
  onStart: (t: DeckTask) => void;
  onOpen: (t: DeckTask) => void;
}) {
  const shipped = picks.filter((t) => t.done).length;
  const free = FOCUS_MAX - picks.length;
  const meta = !picks.length
    ? "Pick up to three things to ship today"
    : shipped === picks.length
      ? `${shipped} of ${picks.length} shipped. That is today done.`
      : `${shipped} of ${picks.length} shipped`;
  return (
    <Card
      className="tk-focus"
      style={{ "--i": 0 } as CSSProperties}
      title="Today's focus"
      meta={meta}
      actions={
        <>
          {picks.length > 0 && (
            <span className="tk-pips" role="img" aria-label={meta}>
              {picks.map((t) => (
                <i key={t.key} className={t.done ? "is-on" : undefined} />
              ))}
            </span>
          )}
          {free > 0 && candidates.length > 0 && (
            <Btn size="sm" icon={<Ico d="sparkle" size={13} />} onClick={onSuggest}>
              {picks.length ? "Fill the rest" : "Pick for me"}
            </Btn>
          )}
        </>
      }
    >
      <ol className="tk-fx-list">
        {picks.map((t, i) => {
          const live = clock.state !== "idle" && clock.task === t.title;
          return (
            <li key={t.key} className={cls("tk-fx", t.done && "is-done", live && "is-live")} style={{ "--i": i } as CSSProperties}>
              <Check checked={t.done} onChange={() => onToggle(t)} label={t.done ? `Reopen ${t.title}` : `Mark ${t.title} shipped`} />
              <button type="button" className="tk-fx-main" onClick={() => onOpen(t)}>
                <b>{t.title}</b>
                <small>
                  {t.client}
                  <i />
                  <span className={t.late && !t.done ? "is-late" : undefined}>{t.done ? "Shipped" : t.due}</span>
                  <i />
                  {estimate(t.mins)}
                </small>
              </button>
              {live ? (
                <Chip tone="accent">
                  {clock.state === "running" ? <i className="tk-live" /> : <Ico d={PATH.pause} size={11} sw={2.2} />}
                  <span className="tk-num">{clock.label}</span>
                </Chip>
              ) : (
                !t.done && (
                  <Btn size="sm" icon={<Ico d={PATH.play} size={11} sw={2} />} onClick={() => onStart(t)} aria-label={`Start the focus timer on ${t.title}`}>
                    Start
                  </Btn>
                )
              )}
              <IconBtn label={`Take ${t.title} off today's focus`} className="tk-x" onClick={() => onRemove(t.key)}>
                <Ico d="x" size={13} sw={2.2} />
              </IconBtn>
            </li>
          );
        })}
        {Array.from({ length: free }, (_, k) => {
          const n = picks.length + k + 1;
          const label = k > 0 ? "Open slot" : picks.length ? "Add another" : "Pick the first thing to ship";
          return (
            <li key={"slot" + n} className="tk-fx is-empty" style={{ "--i": n - 1 } as CSSProperties}>
              <Menu
                label="Add to today's focus"
                items={candidates.slice(0, 8).map((c) => ({ label: c.title, onSelect: () => onAdd(c.key) }))}
                trigger={(open, toggle) => (
                  <button type="button" className="tk-fx-add" aria-haspopup="menu" aria-expanded={open} disabled={!candidates.length} onClick={toggle}>
                    <span className="tk-fx-n">{n}</span>
                    <span>{candidates.length ? label : "Nothing left to pick"}</span>
                    <Ico d="plus" size={14} sw={2} />
                  </button>
                )}
              />
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/* ── focus timer ───────────────────────────────────────────────────────── */

export function TimerCard({ t, clock, next, choices, onStartTask, onDone }: {
  /** v.timer: the logic's presets, toggle, reset and labels. */
  t: any;
  clock: DeckClock;
  /** What Start picks up when nothing is running. */
  next: DeckTask | null;
  choices: DeckTask[];
  onStartTask: (t: DeckTask) => void;
  onDone: () => void;
}) {
  const presets = arr(t?.presets);
  const R = 38, C = 2 * Math.PI * R;
  const idle = clock.state === "idle", running = clock.state === "running";
  const frac = idle ? (clock.preset ? 1 : 0) : clock.total ? clock.remain / clock.total : 0;
  const title = idle ? "Nothing running" : String(t?.title ?? "");
  const sub = clock.up
    ? "Time is up. Finish to log the minutes, or pick another length."
    : idle
      ? next
        ? `Next up: ${next.title}`
        : "Add a task below, then start the clock on it."
      : running
        ? "Timing this task. Stopping logs the minutes against it."
        : "Paused. The minutes so far are kept.";
  const go = () => (idle && next ? onStartTask(next) : t?.toggle?.());
  return (
    <Card
      className={cls("tk-clock", running && "is-running")}
      style={{ "--i": 1 } as CSSProperties}
      title="Focus timer"
      actions={
        <Chip tone={running ? "accent" : clock.state === "paused" ? "warn" : "neutral"} dot>
          {sentence(t?.state)}
        </Chip>
      }
    >
      <div className="tk-clock-mid">
        <div className={cls("tk-ring", clock.state === "paused" && "is-paused")}>
          <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
            <circle className="tk-ring-track" cx="42" cy="42" r={R} />
            <circle className="tk-ring-fill" cx="42" cy="42" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
          </svg>
          <b>{idle ? t?.display : clock.label}</b>
        </div>
        <div className="tk-clock-text">
          <b>{title}</b>
          <p>{sub}</p>
          <Seg
            size="sm"
            label="Timer length"
            value={clock.preset ? `${clock.preset}m` : ""}
            onPick={(id) => presets.find((p: any) => p.label === id)?.pick?.()}
            items={presets.map((p: any) => ({ id: String(p.label), label: p.label }))}
          />
        </div>
      </div>
      <div className="tk-clock-acts">
        <Btn variant="primary" icon={<Ico d={running ? PATH.pause : PATH.play} size={13} sw={1.9} />} onClick={go}>
          {running ? "Pause" : idle ? (next ? "Start next up" : "Start") : "Resume"}
        </Btn>
        <Menu
          label="Time a different task"
          align="end"
          items={choices.slice(0, 8).map((c) => ({ label: c.title, onSelect: () => onStartTask(c) }))}
          trigger={(open, toggle) => (
            <Btn aria-haspopup="menu" aria-expanded={open} disabled={!choices.length} onClick={toggle}>
              {idle ? "Choose task" : "Switch task"}
              <Ico d="chevronDown" size={12} sw={2} />
            </Btn>
          )}
        />
        <IconBtn label="Reset the timer" onClick={t?.reset} disabled={idle && !clock.preset}>
          <Ico d="restore" size={15} />
        </IconBtn>
        <IconBtn label="Mark the task done" onClick={onDone} disabled={idle}>
          <Ico d="check" size={15} sw={2.1} />
        </IconBtn>
      </div>
    </Card>
  );
}

/* ── end of day ────────────────────────────────────────────────────────── */

export function EndOfDay({ open, onClose, shipped, carried, focus, sentAt, onSend, onOpen }: {
  open: boolean;
  onClose: () => void;
  shipped: DeckTask[];
  /** Still open and due: goes to the top of tomorrow. */
  carried: DeckTask[];
  focus: { done: number; total: number };
  sentAt: string | null;
  onSend: (note: string) => void;
  onOpen: (t: DeckTask) => void;
}) {
  const [note, setNote] = useState("");
  const row = (t: DeckTask, i: number) => (
    <li key={t.rkey} style={{ "--i": i } as CSSProperties}>
      <button type="button" onClick={() => onOpen(t)}>
        <b>{t.title}</b>
        <small>
          {t.client}
          {!t.done && (
            <>
              <i />
              <span className={t.late ? "is-late" : undefined}>{t.due}</span>
            </>
          )}
        </small>
      </button>
    </li>
  );
  const line = `${shipped.length} shipped, ${carried.length} carried to tomorrow` + (focus.total ? `, ${focus.done} of ${focus.total} focus done` : "");
  return (
    <Drawer open={open} onClose={onClose} title="End of day" sub={line} width={460}>
      <section className="tk-eod">
        <h3>
          Shipped <span>{shipped.length}</span>
        </h3>
        {shipped.length ? <ul className="tk-eod-list is-done">{shipped.map(row)}</ul> : <p className="tk-eod-none">Nothing ticked off yet.</p>}
      </section>
      <section className="tk-eod">
        <h3>
          Carried to tomorrow <span>{carried.length}</span>
        </h3>
        {carried.length ? <ul className="tk-eod-list">{carried.map(row)}</ul> : <p className="tk-eod-none">Nothing carries over.</p>}
      </section>
      {sentAt ? (
        <Empty icon={<Ico d="check" size={18} sw={2.2} />} title={`Wrap-up posted at ${sentAt}`} sub="The team sees what shipped and what moves to tomorrow." />
      ) : (
        <section className="tk-eod">
          <h3>Add a note</h3>
          <textarea className="tk-eod-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Anything the team should know before tomorrow" aria-label="Note for the team" />
          <div className="tk-eod-acts">
            <span>Posts to the team channel.</span>
            <Btn variant="primary" icon={<Ico d="send" size={13} />} onClick={() => onSend(note.trim())}>
              Post wrap-up
            </Btn>
          </div>
        </section>
      )}
    </Drawer>
  );
}

export const FocusMark = () => (
  <span className="tk-li-focus" title="In today's focus">
    <Ico d={TARGET} size={12} sw={1.9} />
    Focus
  </span>
);
