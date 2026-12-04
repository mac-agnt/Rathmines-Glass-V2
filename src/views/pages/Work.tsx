import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Btn, Card, Check, Chip, Empty, IconBtn, Menu, PageHead, SearchField, Seg, Tabs, initialsOf, type MenuItem, type Tone } from "../../components/ui";
import { usePersist } from "../../components/usePersist";
import { PEOPLE, WORK_TASKS } from "../../logic/data";
import { arr } from "../../runtime/template";
import "../../styles/tasks.css";
import WorkViewer, { PATH, Who, estimate, sentence, type TaskSheetData } from "../overlays/WorkViewer";
import Calendar from "./work/calendar/Calendar";
import Canvas from "./work/canvas/Canvas";
import { Ico } from "./work/Ico";
import Signatures from "./work/Signatures";
import { EndOfDay, FOCUS_MAX, FocusCard, FocusMark, TimerCard, type DeckTask } from "./work/tasks/Deck";

type Props = { v: any };

export default function Work({ v }: Props) {
  // Canvas, Signatures and Calendar run on their own state and draw their own layout.
  if (v.work?.isCanvas) return <Canvas v={v} />;
  if (v.work?.isSignatures) return <Signatures v={v} />;
  if (v.work?.isSchedules) return <Calendar v={v} />;
  if (v.work?.isTasks) return <Tasks v={v} />;
  return <OtherSection v={v} />;
}

/* A Work tab without its own screen yet: the head and its views. */
function OtherSection({ v }: Props) {
  const views = arr(v.work?.views);
  return (
    <div className="ui-page">
      <PageHead title={v.work?.title} sub={v.work?.blurb}>
        {views.length > 0 && (
          <div className="tk-views">
            <Tabs label="Views" value={views.find((w: any) => w.active)?.label ?? ""} onPick={(id) => views.find((w: any) => w.label === id)?.pick?.()} items={views.map((w: any) => ({ id: w.label, label: w.label }))} />
          </div>
        )}
      </PageHead>
    </div>
  );
}

/* ── the task model ────────────────────────────────────────────────────── */

type Seed = { id: string; title: string; status: string; late?: boolean; view: string; done?: boolean };
type Task = {
  key: string; // seed id, or "n:" + title for a task added this session
  rkey: string; // unique per row
  title: string;
  client: string;
  due: string;
  late: boolean;
  day: string;
  mins: string;
  who: string;
  priority: string;
  status: string;
  open: string; // the status it shows when not done and not moved
  done: boolean;
  seed: boolean;
  toggle: () => void;
  start: () => void;
};
type Mode = "list" | "board";
type Filters = { status: string; owner: string; due: string; sort: string; q: string };
type Landing = "done" | "new";

const SEED = WORK_TASKS as unknown as Seed[];
const SEED_BY_TITLE = new Map(SEED.map((s) => [s.title, s]));
const NAMES = (PEOPLE as unknown as string[][]).map((p) => p[0]);
const ALL = "All tasks";
const DONE = "Done";
const ORDER = ["Not started", "In progress", "Review", DONE];
const STATUS_TONE: Record<string, Tone> = { "Not started": "neutral", "In progress": "info", Review: "warn", Done: "ok" };
const DEFAULTS: Filters = { status: "any", owner: "any", due: "any", sort: "due", q: "" };
const prioTone = (p: string): Tone => (p === "High" ? "warn" : "neutral");
const toneOf = (s: string): Tone => STATUS_TONE[s] ?? "neutral";
const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

const isToday = (t: Task) => !t.done && /today|12:00/i.test(t.due);
const isLate = (t: Task) => t.late && !t.done;
const noDue = (t: Task) => /no due/i.test(t.due);
const DUE_TEST: Record<string, (t: Task) => boolean> = {
  overdue: isLate,
  today: isToday,
  later: (t) => !isLate(t) && !isToday(t) && !noDue(t),
  none: noDue,
};
const dueRank = (t: Task) => (isLate(t) ? 0 : isToday(t) ? 1 : noDue(t) ? 3 : 2);
const PRIO_RANK: Record<string, number> = { High: 0, Medium: 1, Low: 2 };

function sortTasks(list: Task[], by: string) {
  const key = (t: Task) => (by === "priority" ? PRIO_RANK[t.priority] ?? 3 : by === "title" ? 0 : dueRank(t));
  return list
    .map((t, i) => ({ t, i }))
    .sort((a, b) => Number(a.t.done) - Number(b.t.done) || key(a.t) - key(b.t) || (by === "title" ? a.t.title.localeCompare(b.t.title) : 0) || a.i - b.i)
    .map((x) => x.t);
}

/** Who "MK" is: a teammate from PEOPLE, else the owner (new tasks are theirs). */
const nameFor = (ini: string, me: string) => NAMES.find((n) => initialsOf(n) === ini) || (me && ini.charAt(0) === me.charAt(0).toUpperCase() ? me : ini);

/* v.workTasks is the logic's list for the current view. It carries no ids, so
   a seed task is matched back to WORK_TASKS by title; a status moved on the
   board is an override on top of what the logic says. */
function readTasks(raw: any[], over: Record<string, string>): Task[] {
  const seen = new Map<string, number>();
  return raw.map((r) => {
    const title = String(r?.title ?? "");
    const seed = SEED_BY_TITLE.get(title);
    const key = seed ? seed.id : "n:" + title;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    const meta = arr(r?.meta);
    const done = String(r?.checkOpacity) === "1";
    const shown = String(r?.status ?? "");
    const base = seed ? seed.status : shown === DONE ? ORDER[0] : shown;
    const open = base === DONE ? ORDER[0] : base;
    return {
      key,
      rkey: n > 1 ? key + "#" + n : key,
      title,
      due: String(meta[0]?.label ?? ""),
      late: !!seed?.late,
      client: String(meta[1]?.label ?? ""),
      day: String(meta[2]?.label ?? ""),
      mins: String(meta[3]?.label ?? ""),
      who: String(r?.who ?? ""),
      priority: String(r?.priority ?? ""),
      status: done ? DONE : over[key] ?? open,
      open,
      done,
      seed: !!seed,
      toggle: () => r?.toggle?.(),
      start: () => r?.start?.(),
    };
  });
}

/* ── focus timer: the logic holds task, preset and running; the countdown
   is kept here so it survives leaving the page ────────────────────────── */

type Clock = { state: "idle" | "running" | "paused"; task: string | null; preset: number; total: number; remain: number; label: string; up: boolean };

function useFocusClock(t: any): Clock {
  const state: Clock["state"] = t?.state === "RUNNING" ? "running" : t?.state === "PAUSED" ? "paused" : "idle";
  const task = state === "idle" ? null : String(t?.title ?? "");
  const preset = parseInt(String(t?.display ?? ""), 10) || 0;
  const total = preset * 60000;
  const key = `${task}|${preset}`;
  const [c, setC] = usePersist<{ key: string; acc: number; since: number | null }>("tk:clock", { key: "", acc: 0, since: null });
  const [, tick] = useState(0);
  useEffect(() => {
    setC((p) => {
      if (state === "idle") return p.key === "" ? p : { key: "", acc: 0, since: null };
      let n = p.key === key ? p : { key, acc: 0, since: null };
      if (state === "running" && n.since === null) n = { ...n, acc: total && n.acc >= total ? 0 : n.acc, since: Date.now() };
      if (state === "paused" && n.since !== null) n = { ...n, acc: n.acc + Date.now() - n.since, since: null };
      return n;
    });
  }, [state, key, total, setC]);
  useEffect(() => {
    if (state !== "running") return;
    const id = window.setInterval(() => tick((x) => x + 1), 1000);
    return () => window.clearInterval(id);
  }, [state]);
  const live = c.key === key ? c : { acc: 0, since: state === "running" ? Date.now() : null };
  const remain = Math.max(0, total - (live.acc + (live.since !== null ? Date.now() - live.since : 0)));
  const up = state !== "idle" && total > 0 && remain <= 0;
  useEffect(() => {
    if (up && state === "running") t?.toggle?.();
  }, [up, state]);
  const secs = Math.ceil(remain / 1000);
  const label = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  return { state, task, preset, total, remain, label, up };
}

/* ── drag and drop between columns (pointer events, so the lifted card can tilt) ── */

type DragInfo = { key: string; from: string; x0: number; y0: number; cx: number; cy: number; ox: number; oy: number; w: number; pid: number; started: boolean; over: string | null };
type DragView = { key: string; from: string; over: string | null; w: number };

function useCardDrag(onDrop: (rkey: string, to: string) => void) {
  const [drag, setDrag] = useState<DragView | null>(null);
  const info = useRef<DragInfo | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;
  const suppress = useRef(false);
  const auto = useRef<{ el: HTMLElement | null; v: number; raf: number }>({ el: null, v: 0, raf: 0 });

  const api = useMemo(() => {
    const colAt = (x: number, y: number) => ((document.elementFromPoint(x, y) as HTMLElement | null)?.closest("[data-tk-col]") as HTMLElement | null)?.dataset.tkCol ?? null;
    const pos = () => {
      const d = info.current;
      return d ? `translate3d(${d.cx - d.ox}px, ${d.cy - d.oy}px, 0)` : "";
    };
    const place = () => {
      if (ghost.current) ghost.current.style.transform = pos();
    };
    const track = () => {
      const d = info.current;
      if (!d?.started) return;
      const over = colAt(d.cx, d.cy);
      if (over === d.over) return;
      d.over = over;
      setDrag((p) => (p ? { ...p, over } : p));
    };
    const step = () => {
      const a = auto.current;
      if (!a.el || !a.v || !info.current?.started) {
        a.raf = 0;
        return;
      }
      a.el.scrollTop += a.v;
      track();
      a.raf = requestAnimationFrame(step);
    };
    const steer = (y: number) => {
      const a = auto.current;
      if (!a.el) return;
      const r = a.el.getBoundingClientRect();
      const edge = 64;
      a.v = y < r.top + edge ? -Math.ceil((r.top + edge - y) / 5) : y > r.bottom - edge ? Math.ceil((y - (r.bottom - edge)) / 5) : 0;
      if (a.v && !a.raf) a.raf = requestAnimationFrame(step);
    };
    function finish(commit: boolean) {
      const d = info.current;
      info.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", escape, true);
      cancelAnimationFrame(auto.current.raf);
      auto.current.raf = 0;
      auto.current.v = 0;
      document.documentElement.classList.remove("tk-grabbing");
      if (!d?.started) return;
      // The click that follows a drag must not open the card.
      suppress.current = true;
      window.setTimeout(() => {
        suppress.current = false;
      }, 0);
      setDrag(null);
      if (commit && d.over && d.over !== d.from) dropRef.current(d.key, d.over);
    }
    function move(e: PointerEvent) {
      const d = info.current;
      if (!d || e.pointerId !== d.pid) return;
      d.cx = e.clientX;
      d.cy = e.clientY;
      if (!d.started) {
        if (Math.hypot(d.cx - d.x0, d.cy - d.y0) < 6) return;
        d.started = true;
        d.over = d.from;
        document.documentElement.classList.add("tk-grabbing");
        window.getSelection()?.removeAllRanges();
        setDrag({ key: d.key, from: d.from, over: d.from, w: d.w });
      }
      place();
      track();
      steer(d.cy);
    }
    function up(e: PointerEvent) {
      if (info.current && e.pointerId === info.current.pid) finish(true);
    }
    function cancel() {
      finish(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key !== "Escape" || !info.current?.started) return;
      e.preventDefault();
      e.stopPropagation();
      finish(false);
    }
    const down = (e: ReactPointerEvent<HTMLElement>, key: string, from: string) => {
      if (e.button !== 0 || e.pointerType === "touch" || info.current) return;
      const hit = (e.target as HTMLElement).closest("button, input, a, [role='menu']");
      if (hit && !hit.classList.contains("tk-card-open")) return;
      const r = e.currentTarget.getBoundingClientRect();
      info.current = { key, from, x0: e.clientX, y0: e.clientY, cx: e.clientX, cy: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, w: r.width, pid: e.pointerId, started: false, over: null };
      auto.current.el = e.currentTarget.closest("[data-scroll-main]") as HTMLElement | null;
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", cancel);
      window.addEventListener("keydown", escape, true);
    };
    return { down, finish, place, pos };
  }, []);

  useEffect(() => () => api.finish(false), [api]);
  useLayoutEffect(() => {
    if (drag) api.place();
  }, [drag, api]);
  return { drag, down: api.down, pos: api.pos, ghost, suppress };
}

/* ── pieces ────────────────────────────────────────────────────────────── */

function Prio({ v }: { v: any }) {
  const p = String(v.newPriority ?? "Medium");
  return (
    <button type="button" className={cls("tk-prio", p === "High" && "is-high", p === "Low" && "is-low")} onClick={v.cyclePriority} aria-label={`Priority ${p}. Change priority`} title="Change priority">
      <Ico d="flag" size={12} />
      <span>Priority</span>
      {p}
    </button>
  );
}

type PickOption = { id: string; label: string };

function Pick({ name, value, idle, options, onPick, icon, align }: { name: string; value: string; idle?: string; options: PickOption[]; onPick: (id: string) => void; icon?: ReactNode; align?: "start" | "end" }) {
  const current = options.find((o) => o.id === value) ?? options[0];
  const on = idle !== undefined && value !== idle;
  const items: MenuItem[] = options.map((o) => ({
    label: o.label,
    icon: o.id === value ? <Ico d="check" size={13} sw={2.2} /> : <span className="tk-blank" />,
    onSelect: () => onPick(o.id),
  }));
  return (
    <Menu
      label={name}
      align={align}
      items={items}
      trigger={(open, toggle) => (
        <button type="button" className={cls("ui-btn is-sm tk-filter", on && "is-on")} aria-haspopup="menu" aria-expanded={open} aria-label={`${name}: ${current?.label ?? ""}`} onClick={toggle}>
          {icon}
          {on && <span>{name}</span>}
          <b>{current?.label}</b>
          <Ico d="chevronDown" size={12} sw={2} />
        </button>
      )}
    />
  );
}

function Composer({ v, inputRef, status, onSubmit, onClose }: { v: any; inputRef: RefObject<HTMLInputElement>; status: string; onSubmit: (e?: ReactKeyboardEvent<HTMLInputElement>) => void; onClose: () => void }) {
  return (
    <div className="tk-compose">
      <input
        ref={inputRef}
        autoFocus
        value={v.newTask ?? ""}
        onChange={v.setNewTask}
        placeholder="Add a task"
        aria-label={`New task in ${status}`}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSubmit(e);
          else if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
          }
        }}
      />
      <div className="tk-compose-row">
        <Prio v={v} />
        <span className="ui-spacer" />
        <IconBtn label="Close" className="tk-x" onClick={onClose}>
          <Ico d="x" size={13} sw={2.2} />
        </IconBtn>
        <Btn size="sm" variant="primary" onClick={() => onSubmit()}>
          Add
        </Btn>
      </div>
    </div>
  );
}

type CardTimer = { running: boolean; label: string } | null;

function TaskCard({ t, i, owner, timer, landing, dragging, ghost, menu, onOpen, onStart, onDown }: {
  t: Task;
  i: number;
  owner: string;
  timer: CardTimer;
  landing?: Landing;
  dragging?: boolean;
  ghost?: boolean;
  menu?: ReactNode;
  onOpen?: () => void;
  onStart?: () => void;
  onDown?: (e: ReactPointerEvent<HTMLElement>) => void;
}) {
  return (
    <article
      className={cls("tk-card", t.done && "is-done", dragging && "is-dragging", landing === "new" && "is-new", landing === "done" && "is-landed-done")}
      style={ghost ? undefined : ({ "--i": i } as CSSProperties)}
      onPointerDown={onDown}
      aria-hidden={ghost || undefined}
    >
      {!ghost && <button type="button" className="tk-card-open" aria-label={`Open ${t.title}`} onClick={onOpen} />}
      <div className="tk-card-top">
        <Chip>
          <span>{t.client}</span>
        </Chip>
        {t.done ? (
          <span className="tk-card-check" title="Done">
            <Ico d="check" size={11} sw={3} />
          </span>
        ) : (
          <Chip tone={prioTone(t.priority)}>
            <Ico d="flag" size={11} />
            {t.priority}
          </Chip>
        )}
      </div>
      <p className="tk-card-title">{t.title}</p>
      <div className={cls("tk-card-due", isLate(t) && "is-late")}>
        <Ico d="calendar" size={13} />
        {t.due}
      </div>
      <div className="tk-card-foot">
        <span className="tk-card-est">
          <Ico d="clock" size={13} />
          {estimate(t.mins)}
        </span>
        {timer ? (
          <Chip tone="accent">
            {timer.running ? <i className="tk-live" /> : <Ico d={PATH.pause} size={11} sw={2.2} />}
            <span className="tk-num">{timer.label}</span>
          </Chip>
        ) : (
          !t.done && (
            <Btn size="sm" className="tk-act" icon={<Ico d={PATH.play} size={11} sw={2} />} onClick={onStart} aria-label={`Start the focus timer on ${t.title}`}>
              Start
            </Btn>
          )
        )}
        {menu}
        <Who ini={t.who} name={owner} size={24} />
      </div>
    </article>
  );
}

/* ── the page ──────────────────────────────────────────────────────────── */

function Tasks({ v }: Props) {
  const me = String(v.greetingName ?? "");
  const clock = useFocusClock(v.timer);
  const [mode, setMode] = usePersist<Mode>("tk:mode", "list");
  const [view, setView] = usePersist<string>("tk:view", ALL);
  const [group, setGroup] = usePersist<string>("tk:group", "none");
  const [focus, setFocus] = usePersist<string[]>("tk:focus", []);
  const [eodSent, setEodSent] = usePersist<string | null>("tk:eod", null);
  const [eod, setEod] = useState(false);
  const [f, setF] = usePersist<Filters>("tk:filters", DEFAULTS);
  const [over, setOver] = usePersist<Record<string, string>>("tk:status", {});
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [compose, setCompose] = useState<string | null>(null);
  const [landed, setLanded] = useState<Record<string, Landing>>({});
  const addRef = useRef<HTMLInputElement>(null);
  const composeRef = useRef<HTMLInputElement>(null);
  const pendingNew = useRef<string | null>(null);

  const work = v.work ?? {};
  const views = arr(work.views);
  // The focus card, the timer and the counts need every task, whatever view is showing.
  // So the logic stays on All tasks and the view is applied here.
  const logicView: string = views.find((w: any) => w.active)?.label ?? ALL;
  useEffect(() => {
    if (logicView !== ALL) views.find((w: any) => w.label === ALL)?.pick?.();
  }, [logicView]);
  const pickView = setView;
  const stats = arr(work.stats);
  const chips = arr(work.filters).map(String); // ["Due date", "Any status", "Anyone", "Any due date"]
  const all = readTasks(arr(v.workTasks), over);
  const inView = (t: Task, label: string) => label === ALL || (label === DONE ? t.done : SEED_BY_TITLE.get(t.title)?.view === label);
  const tasks = all.filter((t) => inView(t, view));
  const sig = all.map((t) => t.rkey + (t.done ? "+" : "-")).join("|");
  const byKey = new Map(all.map((t) => [t.rkey, t]));
  const tasksRef = useRef(all);
  tasksRef.current = all;
  const countFor = (label: string) => all.filter((t) => inView(t, label)).length;

  const land = (rkey: string, kind: Landing) => {
    setLanded((l) => ({ ...l, [rkey]: kind }));
    window.setTimeout(
      () =>
        setLanded((l) => {
          if (!(rkey in l)) return l;
          const n = { ...l };
          delete n[rkey];
          return n;
        }),
      1000,
    );
  };
  useEffect(() => {
    const k = pendingNew.current;
    if (!k) return;
    const t = all.find((x) => x.key === k);
    if (!t) return;
    pendingNew.current = null;
    land(t.rkey, "new");
  }, [sig]);

  // A card that changes column remounts there, so its entrance is the landing; Done adds the check-off.
  const setStatus = (t: Task, to: string) => {
    if (to === t.status) return;
    if (to === DONE) {
      if (!t.done) t.toggle();
      // Shipping the task the clock is on stops the clock too.
      if (clock.state !== "idle" && clock.task === t.title) v.timer?.complete?.();
      land(t.rkey, "done");
      return;
    }
    setOver((o) => {
      const n = { ...o };
      if (to === t.open) delete n[t.key];
      else n[t.key] = to;
      return n;
    });
    if (t.done) t.toggle();
  };
  const reopen = (t: Task) => {
    if (t.done) t.toggle();
  };

  const dnd = useCardDrag((rkey, to) => {
    const t = tasksRef.current.find((x) => x.rkey === rkey);
    if (t) setStatus(t, to);
  });

  const columns = ORDER.slice(0, -1)
    .concat(Array.from(new Set(tasks.map((t) => t.status))).filter((s) => !ORDER.includes(s)))
    .concat(DONE);

  // Filters, search and sort.
  const q = f.q.trim().toLowerCase();
  const shown = sortTasks(
    tasks.filter(
      (t) =>
        (f.status === "any" || (f.status === "open" ? !t.done : t.status === f.status)) &&
        (f.owner === "any" || t.who === f.owner) &&
        (f.due === "any" || !!DUE_TEST[f.due]?.(t)) &&
        (!q || `${t.title} ${t.client}`.toLowerCase().includes(q)),
    ),
    f.sort,
  );
  const filtered = f.status !== "any" || f.owner !== "any" || f.due !== "any" || !!q;
  const clear = () => setF((x) => ({ ...DEFAULTS, sort: x.sort }));
  const owners = Array.from(new Set(tasks.map((t) => t.who).concat(f.owner === "any" ? [] : [f.owner]))).filter(Boolean);

  // The sheet follows its task; if the task leaves the list, the sheet goes too.
  useEffect(() => {
    if (openKey && !byKey.has(openKey)) setOpenKey(null);
  }, [openKey, sig]);

  // Adding: the logic owns the draft, the priority and the add.
  const openCompose = (status: string) => {
    if (compose === status) composeRef.current?.focus();
    setCompose(status);
  };
  const submit = (status: string | null, e?: ReactKeyboardEvent<HTMLInputElement>) => {
    const title = String(v.newTask ?? "").trim();
    if (!title) return;
    const key = SEED_BY_TITLE.get(title)?.id ?? "n:" + title;
    if (status && status !== ORDER[0]) setOver((o) => ({ ...o, [key]: status }));
    pendingNew.current = key;
    if (view !== ALL) pickView(ALL);
    if (e) v.onNewTaskKey?.(e);
    else v.addTask?.();
  };
  const newTask = () => {
    work.add?.();
    if (mode === "board") openCompose(ORDER[0]);
    else {
      addRef.current?.focus();
      addRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  };

  // Timer helpers.
  const timerFor = (t: Task): CardTimer => (clock.task === t.title && clock.state !== "idle" ? { running: clock.state === "running", label: clock.label } : null);
  const timerDone = () => {
    const t = all.find((x) => x.title === clock.task && !x.done);
    v.timer?.complete?.();
    if (t) setStatus(t, DONE);
  };

  // Today's focus: up to three tasks, picked by hand or by rank (mine, then due, then priority).
  const mine = (t: Task) => nameFor(t.who, me) === me;
  const rank = (a: Task, b: Task) => Number(!mine(a)) - Number(!mine(b)) || dueRank(a) - dueRank(b) || (PRIO_RANK[a.priority] ?? 3) - (PRIO_RANK[b.priority] ?? 3);
  const picks = focus.map((k) => all.find((t) => t.key === k)).filter((t): t is Task => !!t);
  const openRanked = all.filter((t) => !t.done).sort(rank);
  const candidates = openRanked.filter((t) => !focus.includes(t.key));
  const addFocus = (key: string) => setFocus((x) => (x.includes(key) || x.length >= FOCUS_MAX ? x : [...x, key]));
  const dropFocus = (key: string) => setFocus((x) => x.filter((k) => k !== key));
  const suggest = () => setFocus((x) => x.concat(candidates.slice(0, Math.max(0, FOCUS_MAX - x.length)).map((t) => t.key)));
  const nextUp = picks.find((t) => !t.done) ?? candidates[0] ?? null;
  const taskOf = (d: DeckTask) => byKey.get(d.rkey);
  const flip = (d: DeckTask) => {
    const t = taskOf(d);
    if (t) t.done ? reopen(t) : setStatus(t, DONE);
  };
  const carried = openRanked.filter((t) => isLate(t) || isToday(t) || focus.includes(t.key));

  const approvalFor = (t: Task): TaskSheetData["approval"] => {
    const codes = t.title.match(/\b[A-Z]{2,4}-\d{3,}\b/g) ?? [];
    const a = codes.length ? arr(v.workApprovals).find((x: any) => codes.some((c) => String(x?.title ?? "").includes(c))) : null;
    return a ? { title: String(a.title), sub: `${sentence(a.status)} · ${a.subject}`, open: () => a.openWork?.() } : null;
  };
  const sheet = (t: Task): TaskSheetData => {
    const on = !!timerFor(t);
    return {
      title: t.title,
      client: t.client,
      status: t.status,
      statuses: columns,
      statusTone: toneOf(t.status),
      priority: t.priority,
      prioTone: prioTone(t.priority),
      due: t.due,
      late: t.late,
      day: t.day,
      mins: t.mins,
      who: t.who,
      whoName: nameFor(t.who, me),
      done: t.done,
      timer: { on, running: on && clock.state === "running", clock: clock.label, preset: clock.preset || 25, toggle: () => v.timer?.toggle?.(), finish: () => v.timer?.complete?.() },
      approval: approvalFor(t),
      setStatus: (s) => setStatus(t, s),
      reopen: () => reopen(t),
      start: () => t.start(),
    };
  };
  const open = (t: Task) => {
    if (dnd.suppress.current) return;
    setOpenKey(t.rkey);
  };

  const cardMenu = (t: Task) => {
    const items: MenuItem[] = [
      { label: "Open", kbd: "O", icon: <Ico d="open" size={14} />, onSelect: () => setOpenKey(t.rkey) },
      ...(!t.done ? [{ label: "Start the timer", kbd: "S", icon: <Ico d={PATH.play} size={12} sw={2} />, onSelect: () => t.start() }] : []),
      ...(focus.includes(t.key)
        ? [{ label: "Take off today's focus", icon: <span className="tk-blank" />, onSelect: () => dropFocus(t.key) }]
        : !t.done && focus.length < FOCUS_MAX
          ? [{ label: "Add to today's focus", kbd: "F", icon: <span className="tk-blank" />, onSelect: () => addFocus(t.key) }]
          : []),
      "divider",
      ...columns.filter((s) => s !== t.status && s !== DONE).map((s) => ({ label: `Move to ${s}`, icon: <span className="tk-blank" />, onSelect: () => setStatus(t, s) })),
      t.done
        ? { label: "Reopen", kbd: "R", icon: <Ico d="restore" size={14} />, onSelect: () => reopen(t) }
        : { label: "Mark done", kbd: "D", icon: <Ico d="check" size={14} sw={2.2} />, onSelect: () => setStatus(t, DONE) },
    ];
    return (
      <Menu
        label={`Actions for ${t.title}`}
        align="end"
        items={items}
        trigger={(isOpen, toggle) => (
          <button type="button" className="ui-icon-btn tk-act" aria-label={`More actions for ${t.title}`} aria-haspopup="menu" aria-expanded={isOpen} onClick={toggle}>
            <Ico d="more" size={14} sw={2.6} />
          </button>
        )}
      />
    );
  };

  const meta = stats.slice(0, 4).map((x: any, i: number) => (
    <span key={x.label} className={i === 2 && Number(x.value) > 0 ? "tk-bad" : undefined}>
      {i > 0 && <i> · </i>}
      {x.value} {String(x.label).toLowerCase()}
    </span>
  ));
  const dragTask = dnd.drag ? byKey.get(dnd.drag.key) : undefined;
  const sheetTask = openKey ? byKey.get(openKey) : undefined;

  // List grouping.
  const groupOf = (t: Task) =>
    group === "status" ? t.status
    : group === "client" ? t.client
    : group === "priority" ? t.priority || "No priority"
    : isLate(t) ? "Overdue" : isToday(t) ? "Due today" : noDue(t) ? "No due date" : "Later";
  const groupOrder = group === "status" ? columns : group === "priority" ? ["High", "Medium", "Low"] : group === "due" ? ["Overdue", "Due today", "Later", "No due date"] : [];
  const sections =
    group === "none"
      ? [{ name: "", list: shown }]
      : Array.from(new Set(groupOrder.concat(shown.map(groupOf))))
          .map((name) => ({ name, list: shown.filter((t) => groupOf(t) === name) }))
          .filter((g) => g.list.length);

  const listRow = (t: Task, i: number) => {
    const tm = timerFor(t);
    const l = landed[t.rkey];
    const client = t.client && !/^no client$/i.test(t.client) ? "in " + t.client : "No client";
    return (
      <div key={t.rkey} className={cls("tk-li", t.done && "is-done", l === "new" && "is-new", l === "done" && "is-shipped")} style={{ "--i": Math.min(i, 12) } as CSSProperties} onClick={() => open(t)}>
        <Check checked={t.done} onChange={() => (t.done ? reopen(t) : setStatus(t, DONE))} label={t.done ? `Reopen ${t.title}` : `Mark ${t.title} done`} />
        <div className="tk-li-main">
          <small className="tk-li-in">{client}</small>
          <button
            type="button"
            className="tk-li-title"
            onClick={(e) => {
              e.stopPropagation();
              open(t);
            }}
          >
            {t.title}
          </button>
          <div className="tk-li-meta">
            <span className={isLate(t) ? "is-late" : undefined}>
              <Ico d="calendar" size={13} />
              {t.due}
            </span>
            <span>
              <Ico d="clock" size={13} />
              {estimate(t.mins)}
            </span>
            {focus.includes(t.key) && <FocusMark />}
          </div>
        </div>
        <div className="tk-li-side" onClick={(e) => e.stopPropagation()}>
          <Menu
            label={`Status of ${t.title}`}
            align="end"
            items={columns.map((c) => ({ label: c, icon: c === t.status ? <Ico d="check" size={13} sw={2.2} /> : <span className="tk-blank" />, onSelect: () => setStatus(t, c) }))}
            trigger={(isOpen, toggle) => (
              <button type="button" className={cls("ui-chip", "is-" + toneOf(t.status), "tk-status")} aria-haspopup="menu" aria-expanded={isOpen} aria-label={`Status ${t.status}. Change status of ${t.title}`} onClick={toggle}>
                <i className="ui-chip-dot" />
                {t.status}
                <Ico d="chevronDown" size={11} sw={2.2} />
              </button>
            )}
          />
          <span className="tk-hide-md">
            <Chip tone={prioTone(t.priority)}>
              <Ico d="flag" size={11} />
              {t.priority}
            </Chip>
          </span>
          <span className="tk-hide-sm">
            <Who ini={t.who} name={nameFor(t.who, me)} size={26} />
          </span>
          <span className="tk-li-go tk-hide-sm">
            {tm ? (
              <Chip tone="accent">
                {tm.running ? <i className="tk-live" /> : <Ico d={PATH.pause} size={11} sw={2.2} />}
                <span className="tk-num">{tm.label}</span>
              </Chip>
            ) : (
              !t.done && (
                <Btn size="sm" icon={<Ico d={PATH.play} size={11} sw={2} />} aria-label={`Start the focus timer on ${t.title}`} onClick={() => t.start()}>
                  Start
                </Btn>
              )
            )}
          </span>
          {cardMenu(t)}
        </div>
      </div>
    );
  };

  return (
    <div className="ui-page is-wide tk-page">
      <PageHead
        title={<span title={work.blurb}>{work.title ?? "Tasks"}</span>}
        sub={<span className="tk-meta">{meta}</span>}
        actions={
          <>
            <Btn icon={<Ico d="send" size={14} />} onClick={() => setEod(true)}>
              End of day
            </Btn>
            <Btn variant="solid" icon={<Ico d="plus" size={14} sw={2.2} />} onClick={newTask}>
              New task
            </Btn>
          </>
        }
      />

      <div className="tk-deck">
        <FocusCard
          picks={picks}
          candidates={candidates}
          clock={clock}
          onAdd={addFocus}
          onRemove={dropFocus}
          onSuggest={suggest}
          onToggle={flip}
          onStart={(d) => taskOf(d)?.start()}
          onOpen={(d) => setOpenKey(d.rkey)}
        />
        <TimerCard t={v.timer} clock={clock} next={nextUp} choices={openRanked.filter((t) => t.title !== clock.task)} onStartTask={(d) => taskOf(d)?.start()} onDone={timerDone} />
      </div>

      <div className="tk-bar">
        <Seg label="Task views" value={view} onPick={pickView} items={views.map((w: any) => ({ id: w.label, label: w.label, count: countFor(w.label) }))} />
        <span className="ui-spacer" />
        <Seg
          label="Layout"
          value={mode}
          onPick={(id) => setMode(id as Mode)}
          items={[
            {
              id: "list",
              label: (
                <>
                  <Ico d="list" size={14} />
                  List
                </>
              ),
            },
            {
              id: "board",
              label: (
                <>
                  <Ico d="pipeline" size={14} />
                  Board
                </>
              ),
            },
          ]}
        />
        <span className="tk-break" />
        <SearchField value={f.q} onChange={(q2) => setF((x) => ({ ...x, q: q2 }))} placeholder="Search tasks" />
        <Pick
          name="Status"
          value={f.status}
          idle="any"
          onPick={(status) => setF((x) => ({ ...x, status }))}
          options={[{ id: "any", label: chips[1] ?? "Any status" }, { id: "open", label: "Open" }, ...columns.map((c) => ({ id: c, label: c }))]}
        />
        <Pick
          name="Owner"
          value={f.owner}
          idle="any"
          onPick={(owner) => setF((x) => ({ ...x, owner }))}
          options={[{ id: "any", label: chips[2] ?? "Anyone" }, ...owners.map((o) => ({ id: o, label: nameFor(o, me) === me && me ? `${me} (you)` : nameFor(o, me) }))]}
        />
        <Pick
          name="Due"
          value={f.due}
          idle="any"
          onPick={(due) => setF((x) => ({ ...x, due }))}
          options={[
            { id: "any", label: chips[3] ?? "Any due date" },
            { id: "overdue", label: "Overdue" },
            { id: "today", label: "Due today" },
            { id: "later", label: "Later" },
            { id: "none", label: "No due date" },
          ]}
        />
        {filtered && (
          <Btn variant="ghost" size="sm" onClick={clear}>
            Clear
          </Btn>
        )}
        <span className="ui-spacer" />
        {filtered && (
          <span className="tk-result">
            {shown.length} of {tasks.length}
          </span>
        )}
        {mode === "list" && (
          <Pick
            name="Group by"
            value={group}
            idle="none"
            align="end"
            onPick={setGroup}
            options={[
              { id: "none", label: "Group" },
              { id: "status", label: "Status" },
              { id: "client", label: "Client" },
              { id: "priority", label: "Priority" },
              { id: "due", label: "Due date" },
            ]}
          />
        )}
        <Pick
          name="Sort"
          value={f.sort}
          align="end"
          icon={<Ico d="sort" size={13} />}
          onPick={(sort) => setF((x) => ({ ...x, sort }))}
          options={[
            { id: "due", label: chips[0] ?? "Due date" },
            { id: "priority", label: "Priority" },
            { id: "title", label: "Title" },
          ]}
        />
      </div>

      {mode === "board" ? (
        <div className="tk-board">
          {columns.map((s, ci) => {
            const list = shown.filter((t) => t.status === s);
            const isOver = !!dnd.drag && dnd.drag.over === s && dnd.drag.from !== s;
            return (
              <section key={s} className={cls("tk-col", isOver && "is-over")} data-tk-col={s} style={{ "--i": ci } as CSSProperties} aria-label={`${s}, ${list.length} tasks`}>
                <header className="tk-col-head">
                  <Chip tone={toneOf(s)} dot>
                    {s}
                  </Chip>
                  <span className="tk-col-count">
                    <span key={list.length} className="tk-bump">
                      {list.length}
                    </span>
                  </span>
                  {s !== DONE && (
                    <IconBtn label={`Add a task to ${s}`} className="tk-x" onClick={() => openCompose(s)}>
                      <Ico d="plus" size={14} sw={2} />
                    </IconBtn>
                  )}
                </header>
                <div className="tk-col-body">
                  {compose === s && <Composer v={v} inputRef={composeRef} status={s} onSubmit={(e) => submit(s, e)} onClose={() => setCompose(null)} />}
                  {list.map((t, i) => (
                    <TaskCard
                      key={t.rkey}
                      t={t}
                      i={i}
                      owner={nameFor(t.who, me)}
                      timer={timerFor(t)}
                      landing={landed[t.rkey]}
                      dragging={dnd.drag?.key === t.rkey}
                      menu={cardMenu(t)}
                      onOpen={() => open(t)}
                      onStart={() => t.start()}
                      onDown={(e) => dnd.down(e, t.rkey, t.status)}
                    />
                  ))}
                  {list.length === 0 && compose !== s && <div className="tk-col-empty">{dnd.drag ? "Drop here" : filtered ? "Nothing matches" : "No tasks"}</div>}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <Card pad={false} className="tk-list">
          <div className="tk-add">
            <Ico d="plus" size={16} sw={1.9} />
            <input
              ref={addRef}
              value={v.newTask ?? ""}
              onChange={v.setNewTask}
              onKeyDown={(e) => {
                if (e.key === "Enter") submit(null, e);
              }}
              placeholder="Add a task"
              aria-label="Add a task"
            />
            <Prio v={v} />
            <Btn variant="primary" size="sm" icon={<Ico d="plus" size={12} sw={2.4} />} onClick={() => submit(null)}>
              Add
            </Btn>
          </div>
          {sections.map((g) => (
            <section key={g.name || "all"} className="tk-group" aria-label={g.name || "Tasks"}>
              {g.name && (
                <header className="tk-group-head">
                  <b>{g.name}</b>
                  <span>{g.list.length}</span>
                </header>
              )}
              {g.list.map(listRow)}
            </section>
          ))}
          {shown.length === 0 &&
            (tasks.length === 0 || !filtered ? (
              <Empty icon={<Ico d="checkbox" size={18} />} title="Nothing in this view" sub="Add a task above, or switch view." />
            ) : (
              <Empty
                icon={<Ico d="search" size={17} />}
                title="No tasks match these filters"
                sub="Clear the filters to see every task in this view."
                action={
                  <Btn size="sm" onClick={clear}>
                    Clear filters
                  </Btn>
                }
              />
            ))}
        </Card>
      )}

      <EndOfDay
        open={eod}
        onClose={() => setEod(false)}
        shipped={all.filter((t) => t.done)}
        carried={carried}
        focus={{ done: picks.filter((t) => t.done).length, total: picks.length }}
        sentAt={eodSent}
        onSend={() => setEodSent(new Date().toLocaleTimeString("en-IE", { hour: "2-digit", minute: "2-digit", hour12: false }))}
        onOpen={(d) => {
          setEod(false);
          setOpenKey(d.rkey);
        }}
      />

      {dnd.drag &&
        dragTask &&
        createPortal(
          <div ref={dnd.ghost} className="tk-ghost" style={{ width: dnd.drag.w, transform: dnd.pos() }}>
            <TaskCard t={dragTask} i={0} owner={nameFor(dragTask.who, me)} timer={timerFor(dragTask)} ghost />
          </div>,
          document.querySelector("[data-theme]") || document.body,
        )}

      {sheetTask && <WorkViewer v={v} task={sheet(sheetTask)} onClose={() => setOpenKey(null)} />}
    </div>
  );
}
