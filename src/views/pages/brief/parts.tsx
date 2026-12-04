import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import AgentFace from "../../../components/AgentFace";
import { Btn, Card, Chip, type Tone } from "../../../components/ui";
import { ICONS } from "../../../logic/data";
import { Ico } from "../work/Ico";
import * as M from "./model";

/* Pieces of Dashboards › Briefing. Each takes plain props; Brief.tsx owns state and actions. */

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const rise = (i: number) => ({ "--i": i }) as CSSProperties;

const STATUS: Record<M.Status, [string, Tone]> = { calm: ["Calm", "ok"], watch: ["Watch", "warn"], act: ["Act now", "bad"] };

export function Status({ status }: { status: M.Status }) {
  const [label, tone] = STATUS[status];
  return (
    <Chip tone={tone} dot className="bf-status">
      {label}
    </Chip>
  );
}

/** A source: its tinted badge and its name. `bare` keeps only the badge, `named` only the name
    (for rows whose face is already the badge). */
export function Src({ k, bare, named }: { k: string; bare?: boolean; named?: boolean }) {
  const s = M.SOURCES[k];
  if (!s) return null;
  return (
    <span className={bare ? "bf-src is-bare" : named ? "bf-src is-named" : "bf-src"} title={bare ? s.name : undefined}>
      {!named && <em style={{ color: s.tint }}>{s.abbr}</em>}
      {!bare && <span>{s.name}</span>}
    </span>
  );
}

function Spark({ data, tone }: { data: number[]; tone: M.Tone }) {
  const w = 56, h = 20, n = Math.max(1, data.length - 1);
  const pts = data.map((d, i) => [(i / n) * w, h - 3 - d * (h - 6)]);
  const last = pts[pts.length - 1];
  return (
    <svg className="bf-spark" data-tone={tone} width={w} height={h} viewBox={"0 0 " + w + " " + h} aria-hidden="true">
      <polyline points={pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ")} />
      <circle cx={last[0]} cy={last[1]} r="2.2" />
    </svg>
  );
}

function Avatar({ who, state, size }: { who: string; state?: M.TeamState; size?: number }) {
  const p = M.PEOPLE[who];
  if (!p) return null;
  const onAccent = p.tint.startsWith("var(");
  return (
    <span
      className="bf-av"
      data-state={state}
      title={p.name}
      style={{ background: p.tint, color: onAccent ? "var(--on-accent)" : "#0b0e10", width: size, height: size }}
    >
      {p.initials}
    </span>
  );
}

/** The face of an item: the person, their initials, or the tool it came from. */
function ItemFace({ it }: { it: M.Item }) {
  if (it.person && M.PEOPLE[it.person]) return <Avatar who={it.person} size={34} />;
  if (it.initials)
    return (
      <span className="bf-av" style={{ background: it.tint || "var(--surface-2)", color: "#0b0e10", width: 34, height: 34 }}>
        {it.initials}
      </span>
    );
  const s = M.SOURCES[it.source];
  return (
    <span className="bf-face-src" style={{ color: s ? s.tint : "var(--dim)" }}>
      {s ? s.abbr : "·"}
    </span>
  );
}

type Act = (id: string, a: M.Action, sync?: M.Sync) => void;

function Done({ label }: { label: string }) {
  return (
    <Chip tone="ok" className="bf-done">
      <Ico d="check" size={12} sw={2.6} />
      {label}
    </Chip>
  );
}

/** "+€8.4k" gets an arrow; "Best this year" does not. */
function Delta({ text, tone }: { text: string; tone: M.Tone }) {
  const signed = /^[+−-]/.test(text);
  return (
    <span className="bf-delta" data-tone={tone}>
      {signed && (
        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={/^\+/.test(text) ? "M7 17 17 7 M8 7h9v9" : "M7 7l10 10 M17 8v9H8"} />
        </svg>
      )}
      {signed ? text.replace(/^[+−-]/, "") : text}
    </span>
  );
}

/* ---------- section heads ---------- */

const AREA_ICON: Record<M.AreaId, string> = {
  inbox: "M4 6.5h16v11H4v-11Z M4 7l8 6 8-6",
  messages: "M5 5h14a1.5 1.5 0 0 1 1.5 1.5V15a1.5 1.5 0 0 1-1.5 1.5h-8.5L6 20v-3.5H5A1.5 1.5 0 0 1 3.5 15V6.5A1.5 1.5 0 0 1 5 5Z M8 10h8 M8 13h5",
  money: "M16.8 7.4a6.2 6.2 0 1 0 0 9.2 M5 10.4h8.2 M5 13.6h8.2",
  customers: "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z M2.8 19.5c.7-3 3.1-4.7 6.2-4.7s5.5 1.7 6.2 4.7 M16 4.8a3.3 3.3 0 0 1 0 6.4 M17.6 14.9c2 .5 3.3 2 3.7 4.6",
  operations: ICONS.navWork as string,
};
export const AGENTS_ICON = ICONS.agents as string;
export const NEEDS_ICON = ICONS.approvals as string;

export function SectionHead({ icon, title, count, sources, aside }: { icon: string; title: string; count?: number; sources?: string[]; aside?: ReactNode }) {
  return (
    <div className="bf-area-head">
      <span className="bf-area-ico" aria-hidden="true">
        <Ico d={icon} size={15} sw={1.8} />
      </span>
      <h2 className="bf-area-title">{title}</h2>
      {count !== undefined && <b className="bf-count">{count}</b>}
      {sources && (
        <span className="bf-area-srcs">
          {sources.map((k) => (
            <Src key={k} k={k} bare />
          ))}
        </span>
      )}
      {aside && <span className="bf-area-aside">{aside}</span>}
    </div>
  );
}

/* ---------- needs you ---------- */

const KIND: Record<M.Kind, [string, Tone]> = {
  decision: ["Decision", "accent"],
  deadline: ["Deadline", "warn"],
  overdue: ["Overdue", "bad"],
  risk: ["Risk", "warn"],
};

/** How much of Needs you is handled: one segment per item, filled once it is done. */
export function NeedsProgress({ marks }: { marks: boolean[] }) {
  const done = marks.filter(Boolean).length;
  return (
    <span className="bf-prog">
      <span className="bf-segs" aria-hidden="true">
        {marks.map((on, i) => (
          <i key={i} data-on={on ? "1" : undefined} />
        ))}
      </span>
      <small>
        {done} of {marks.length} handled
      </small>
    </span>
  );
}

type NeedProps = { n: M.Need; index: number; done: boolean; label: string; said?: string; fill: (t: string) => string; onAct: Act };

export function NeedRow({ n, index, done, label, said, fill, onAct }: NeedProps) {
  const [kind, tone] = KIND[n.kind];
  return (
    <li className="bf-need" data-kind={n.kind} data-done={done ? "1" : undefined} data-say={n.id} data-said={said}>
      <span className="bf-num" aria-hidden="true">
        {done ? <Ico d="check" size={13} sw={2.6} /> : index}
      </span>
      <div className="bf-need-body">
        <div className="bf-need-title">
          <span>{fill(n.title)}</span>
          {n.joined && !done && <Chip tone="accent">{n.joined.length} tools, one story</Chip>}
        </div>
        {!done && n.why && <p className="bf-need-why">{fill(n.why)}</p>}
        {!done && n.joined && (
          <ul className="bf-joined">
            {n.joined.map(([k, t]) => (
              <li key={k}>
                <Src k={k} bare />
                <span>{fill(t)}</span>
              </li>
            ))}
          </ul>
        )}
        {!done && (
          <div className="bf-need-foot">
            <Chip tone={tone} dot>
              {kind}
            </Chip>
            {n.sources?.map((k) => (
              <Src key={k} k={k} />
            ))}
          </div>
        )}
      </div>
      <div className="bf-need-acts">
        {done ? (
          <Done label={label} />
        ) : (
          <>
            <Btn variant="primary" size="sm" onClick={() => onAct(n.id, n.primary, n.sync)}>
              {n.primary.label}
            </Btn>
            {n.secondary && (
              <Btn size="sm" onClick={() => onAct(n.id, n.secondary!)}>
                {n.secondary.label}
              </Btn>
            )}
          </>
        )}
      </div>
    </li>
  );
}

export function Briefed({ next }: { next: string }) {
  return (
    <div className="bf-briefed" role="status">
      <span className="bf-briefed-ico" aria-hidden="true">
        <Ico d="check" size={16} sw={2.6} />
      </span>
      <div>
        <b>You are briefed.</b>
        <span>That is everything that needed you. Next brief {next}.</span>
      </div>
    </div>
  );
}

/* ---------- areas ---------- */

export function StatRow({ m }: { m: M.Stat }) {
  return (
    <div className="bf-stat">
      <span className="bf-stat-label">{m.label}</span>
      <span className="bf-stat-value">{m.value}</span>
      <Delta text={m.delta} tone={m.tone} />
      <span className="bf-stat-note">{m.note}</span>
      <Spark data={m.spark} tone={m.tone} />
    </div>
  );
}

type ItemProps = { it: M.Item; done: boolean; label: string; fill: (t: string) => string; onAct: Act };

export function ItemRow({ it, done, label, fill, onAct }: ItemProps) {
  const sourceFace = !(it.person && M.PEOPLE[it.person]) && !it.initials;
  return (
    <article className="bf-item" data-done={done ? "1" : undefined}>
      <ItemFace it={it} />
      <div className="bf-item-body">
        <div className="bf-item-meta">
          <b>{it.who}</b>
          {it.org && <span>{it.org}</span>}
          <Chip tone={it.tag[1]}>{it.tag[0]}</Chip>
          <span className="bf-item-src">
            <Src k={it.source} named={sourceFace} />
            <time>{fill(it.at)}</time>
          </span>
        </div>
        <h3 className="bf-item-title">{fill(it.title)}</h3>
        <p className="bf-item-text">{fill(it.text)}</p>
        {it.note && (
          <p className="bf-item-note">
            <Ico d="sparkle" size={13} sw={1.8} />
            <span>{fill(it.note)}</span>
          </p>
        )}
      </div>
      {it.action && (
        <div className="bf-item-act">
          {done ? (
            <Done label={label} />
          ) : (
            <Btn size="sm" onClick={() => onAct(it.id, it.action!, it.sync)}>
              {it.action.label}
            </Btn>
          )}
        </div>
      )}
    </article>
  );
}

type AreaProps = {
  a: M.Area;
  i: number;
  said?: string;
  fill: (t: string) => string;
  isDone: (x: M.Item) => boolean;
  label: (x: M.Item) => string;
  onAct: Act;
};

export function AreaSection({ a, i, said, fill, isDone, label, onAct }: AreaProps) {
  return (
    <section className="bf-area" id={"bf-" + a.id} data-area={a.id} data-say={a.id} data-said={said} aria-label={a.title}>
      <Card className="bf-card" style={rise(i)}>
        <SectionHead icon={AREA_ICON[a.id]} title={a.title} count={a.items.length} sources={a.sources} />
        <p className="bf-area-sum">{fill(a.summary)}</p>
        {a.numbers && a.numbers.length > 0 && (
          <div className="bf-stats">
            {a.numbers.map((m) => (
              <StatRow key={m.label} m={m} />
            ))}
          </div>
        )}
        <div className="bf-items">
          {a.items.map((it) => (
            <ItemRow key={it.id} it={it} done={isDone(it)} label={label(it)} fill={fill} onAct={onAct} />
          ))}
        </div>
        {a.footer && <p className="bf-area-foot">{fill(a.footer)}</p>}
      </Card>
    </section>
  );
}

export function AgentRow({ a, fill }: { a: M.AgentNote; fill: (t: string) => string }) {
  const def = M.agentById(a.id);
  return (
    <div className="bf-agent">
      {def && <AgentFace shape={def.shape} tint={def.tint} state="complete" size={30} />}
      <p className="bf-agent-text">
        <b>{def ? def.name : a.id}</b>
        {fill(a.did)}
      </p>
      <span className="bf-agent-mins">{M.fmtMins(a.mins)}</span>
    </div>
  );
}

/** The sticky contents bar: every section with its count. One thumb slides to the
    section in view, following the scroll and the voice. */
export function SectionBar({ active, counts, go }: { active: string; counts: Record<string, number>; go: (id: string) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  const shape = M.SECTIONS.map((s) => counts[s.id]).join(",");
  useLayoutEffect(() => {
    const root = track.current;
    const t = thumb.current;
    if (!root || !t) return;
    const place = () => {
      const on = root.querySelector<HTMLElement>('[aria-current="true"]');
      if (!on) {
        t.style.opacity = "0";
        return;
      }
      if (!placed.current) t.style.transition = "none";
      t.style.width = on.offsetWidth + "px";
      t.style.transform = "translateX(" + on.offsetLeft + "px)";
      t.style.opacity = "1";
      if (!placed.current) {
        void t.offsetWidth;
        t.style.transition = "";
        placed.current = true;
      }
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(root);
    return () => ro.disconnect();
  }, [active, shape]);
  // When the bar is wider than the column, keep the active tab in view and fade the edge
  // that has more tabs behind it.
  useEffect(() => {
    const root = track.current;
    if (!root || root.scrollWidth <= root.clientWidth + 2) return;
    const on = root.querySelector<HTMLElement>('[aria-current="true"]');
    if (on) root.scrollTo({ left: on.offsetLeft - (root.clientWidth - on.offsetWidth) / 2, behavior: still() ? "auto" : "smooth" });
  }, [active]);
  useEffect(() => {
    const root = track.current;
    if (!root) return;
    const mark = () => {
      const over = root.scrollWidth > root.clientWidth + 2;
      root.dataset.more = !over ? "" : root.scrollLeft < 4 ? "end" : root.scrollLeft + root.clientWidth >= root.scrollWidth - 4 ? "start" : "both";
    };
    mark();
    const ro = new ResizeObserver(mark);
    ro.observe(root);
    root.addEventListener("scroll", mark, { passive: true });
    return () => {
      ro.disconnect();
      root.removeEventListener("scroll", mark);
    };
  }, []);
  return (
    <nav className="bf-bar" aria-label="Sections of the brief">
      <div className="bf-bar-track" ref={track}>
        <span className="bf-bar-thumb" ref={thumb} aria-hidden="true" />
        {M.SECTIONS.map((s) => (
          <button key={s.id} type="button" className="bf-bar-tab" aria-current={active === s.id ? "true" : undefined} onClick={() => go(s.id)}>
            {s.tab}
            {counts[s.id] !== undefined && <b>{counts[s.id]}</b>}
          </button>
        ))}
      </div>
    </nav>
  );
}

/* ---------- rail ---------- */

export function ComingCard({ list, said, i }: { list: M.Upcoming[]; said?: string; i: number }) {
  return (
    <div className="bf-say" data-say="coming" data-said={said}>
      <Card className="bf-card" style={rise(i)} title="Coming up" meta="From the office calendar">
        {list.map((u, k) => (
          <div className="bf-tl" key={u.id} data-next={k === 0 ? "1" : undefined} data-kind={u.kind}>
            <div className="bf-tl-when">
              <span>{u.day}</span>
              <b>{u.time}</b>
            </div>
            <div className="bf-tl-what">
              {u.title}
              <small>{u.note}</small>
            </div>
            {u.who.length > 0 && (
              <div className="bf-faces">
                {u.who.slice(0, 3).map((w) => (
                  <Avatar key={w} who={w} size={22} />
                ))}
              </div>
            )}
          </div>
        ))}
        {!list.length && <p className="bf-empty">Nothing in the diary.</p>}
      </Card>
    </div>
  );
}

const TEAM: Record<M.TeamState, [string, Tone]> = { in: ["In", "neutral"], free: ["Free", "accent"], out: ["Out", "neutral"], stretched: ["Stretched", "warn"] };

export function TeamCard({ team, fill, i }: { team: M.BriefData["team"]; fill: (t: string) => string; i: number }) {
  return (
    <Card className="bf-card" style={rise(i)} title="Team" meta={fill(team.summary)}>
      {team.people.map((p) => (
        <div className="bf-person" key={p.who}>
          <Avatar who={p.who} state={p.state} />
          <p className="bf-person-text">
            <b>{(M.PEOPLE[p.who]?.name || p.who).split(" ")[0]}</b>
            {fill(p.note)}
          </p>
          <Chip tone={TEAM[p.state][1]}>{TEAM[p.state][0]}</Chip>
        </div>
      ))}
    </Card>
  );
}

export function SourcesCard({ at, i }: { at: string; i: number }) {
  const all = Object.entries(M.SOURCES);
  const failed = all.filter(([, s]) => s.failed).length;
  return (
    <Card className="bf-card" style={rise(i)} title="Read from" meta={all.length + " tools at " + at}>
      {all.map(([k, s]) => (
        <div className="bf-srcrow" key={k} data-failed={s.failed ? "1" : undefined}>
          <Src k={k} bare />
          <span className="bf-srcrow-name">{s.name}</span>
          {s.failed ? (
            <Chip tone="bad" dot>
              Failed {s.synced}
            </Chip>
          ) : (
            <span className="bf-srcrow-at">{s.synced}</span>
          )}
          {s.failed && <p>{s.failed}</p>}
        </div>
      ))}
      {failed === 0 && <p className="bf-empty">Every tool came through.</p>}
    </Card>
  );
}
