import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import AgentFace from "../../components/AgentFace";
import { InsightTiles, readFigure } from "../../components/insight";
import { Btn, Chip, hueOf, type Tone } from "../../components/ui";
import { ORCH } from "../../logic/orgData";
import { Ico } from "./work/Ico";

/* Home's conversation. Your questions sit on the right; Pulse answers on the left as the agent
   it is: its ball goes to work while the tool runs, the answer is written out word by word the
   first time you see it (its verdict first, in ink), then the figures it rests on draw
   themselves in, a confirmation for write tools, and one primary action with a quiet second. */

type Cell = { v: string };
type Action = { label: string; bg: string; run: () => void };
type Msg = {
  isUser?: boolean;
  isHelios?: boolean;
  text: string;
  tool?: string;
  toolEffect?: string;
  toolDot?: string;
  hasTable?: boolean;
  cols?: string[];
  rows?: { cells: Cell[] }[];
  hasConfirm?: boolean;
  confirmSummary?: string;
  confirmHash?: string;
  hasActions?: boolean;
  actions?: Action[];
};

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const THINK = 860; // the tool runs before the first word lands
const STEP = 30; // one word every 30ms

/** Reveals an answer word by word the first time it is shown. `played` remembers what
    has been read, so leaving Home and coming back never replays an answer. */
function useReveal(id: string, text: string, played: Set<string>) {
  const words = useMemo(() => text.match(/\S+\s*/g) || [], [text]);
  const seen = played.has(id) || still();
  const [n, setN] = useState(seen ? words.length : 0);
  const [thinking, setThinking] = useState(!seen);
  useEffect(() => {
    if (played.has(id) || still()) {
      played.add(id);
      setN(words.length);
      setThinking(false);
      return;
    }
    let i = 0;
    let tick = 0;
    const wait = window.setTimeout(() => {
      setThinking(false);
      tick = window.setInterval(() => {
        i += 1;
        setN(i);
        if (i >= words.length) {
          window.clearInterval(tick);
          played.add(id);
        }
      }, STEP);
    }, THINK);
    return () => {
      window.clearTimeout(wait);
      window.clearInterval(tick);
    };
  }, [id]);
  return { text: words.slice(0, n).join(""), thinking, done: !thinking && n >= words.length };
}

/* ── structured rows ───────────────────────────────────────────────────── */

type Kind = "name" | "who" | "num" | "status" | "text";
const NUM = /^[+−-]?[€$£]?\d/;
const STATUS_COL = /status|state/i;
const WHO_COL = /organisation|customer|supplier|owner|assignee|contact|person/i;
const BAD_COL = /^(over|late|overdue)$/i;
// Every row is its own grid, so columns are fractions, never auto, to stay aligned.
const WIDTH: Record<Kind, string> = {
  name: "minmax(0,1.3fr)",
  who: "minmax(0,1.5fr)",
  num: "minmax(58px,.7fr)",
  status: "minmax(108px,.9fr)",
  text: "minmax(0,.9fr)",
};

function toneOf(s: string): Tone {
  const t = s.toLowerCase();
  if (/stop|fail|overdue|broken|blocked/.test(t)) return "bad";
  if (/unassigned|watch|pending|hold|late/.test(t)) return "warn";
  if (/scheduled|active|paid|done|sent|booked|won/.test(t)) return "ok";
  return "neutral";
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const initials = (s: string) =>
  s
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

function Rows({ cols, rows, source }: { cols: string[]; rows: { cells: Cell[] }[]; source?: string }) {
  const kinds: Kind[] = cols.map((c, ci) => {
    const vals = rows.map((r) => String(r.cells[ci]?.v ?? ""));
    if (ci > 0 && STATUS_COL.test(c)) return "status";
    if (WHO_COL.test(c)) return "who";
    if (ci > 0 && vals.every((x) => NUM.test(x) || x === "—")) return "num";
    return ci === 0 ? "name" : "text";
  });
  // The first column of amounts gets a bar under each figure, so the biggest reads at a glance.
  const barCol = kinds.indexOf("num");
  const amounts = barCol > 0 ? rows.map((r) => { const f = readFigure(String(r.cells[barCol]?.v ?? "")); return f.kind === "number" ? f.n : 0; }) : [];
  const top = Math.max(0, ...amounts);
  return (
    <div className="hm-table" role="table" style={{ "--cols": kinds.map((k) => WIDTH[k]).join(" ") } as CSSProperties}>
      <div className="hm-cap">
        <span>
          {rows.length} {rows.length === 1 ? "row" : "rows"}
        </span>
        {source && (
          <span className="hm-cap-src">
            <i aria-hidden="true" />
            {source}
          </span>
        )}
      </div>
      <div className="hm-tr is-head" role="row">
        {cols.map((c, ci) => (
          <span key={c + ci} role="columnheader" className={kinds[ci] === "num" ? "hm-td is-num" : "hm-td"}>
            {c}
          </span>
        ))}
      </div>
      {rows.map((r, ri) => (
        <div key={ri} className="hm-tr" role="row" style={{ "--i": ri } as CSSProperties}>
          {r.cells.map((cell, ci) => {
            const val = String(cell.v ?? "");
            const kind = kinds[ci] || "text";
            if (kind === "who")
              return (
                <span key={ci} role="cell" className="hm-td is-who">
                  <span className="ui-av" style={{ width: 24, height: 24, fontSize: 9, background: hueOf(val) }} aria-hidden="true">
                    {initials(val)}
                  </span>
                  <span>{val}</span>
                </span>
              );
            if (kind === "status")
              return (
                <span key={ci} role="cell" className="hm-td">
                  <Chip tone={toneOf(val)} dot>
                    {cap(val)}
                  </Chip>
                </span>
              );
            const bad = kind === "num" && BAD_COL.test(cols[ci] || "");
            if (ci === barCol && top > 0)
              return (
                <span key={ci} role="cell" className={"hm-td is-num has-bar" + (bad ? " is-bad" : "")}>
                  {val}
                  <i className="hm-bar" aria-hidden="true" style={{ "--v": amounts[ri] / top } as CSSProperties} />
                </span>
              );
            return (
              <span key={ci} role="cell" className={"hm-td" + (kind === "num" ? " is-num" : "") + (kind === "name" ? " is-name" : "") + (bad ? " is-bad" : "")}>
                {val}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function Actions({ actions }: { actions: Action[] }) {
  return (
    <div className="hm-acts">
      {actions.map((a, i) => (
        <Btn key={a.label} size="sm" variant={a.bg && a.bg !== "none" ? "primary" : "secondary"} style={{ "--i": i } as CSSProperties} onClick={a.run}>
          {a.label}
        </Btn>
      ))}
    </div>
  );
}

/* ── messages ──────────────────────────────────────────────────────────── */

/** The verdict is the first sentence: it is set in ink, the reasoning after it in body colour. */
function splitLead(full: string, shown: string) {
  const m = full.match(/^.*?[.!?](?=\s|$)/);
  const lead = m && m[0].length < full.length ? m[0] : "";
  if (!lead) return { lead: "", rest: shown };
  return shown.length <= lead.length ? { lead: shown, rest: "" } : { lead, rest: shown.slice(lead.length) };
}

function PulseMsg({ m, id, played }: { m: Msg; id: string; played: Set<string> }) {
  const seenBefore = useRef(played.has(id) || still()).current;
  const r = useReveal(id, m.text || "", played);
  const live = !r.done;
  // When an answer lands while you watch, the ball looks pleased for a moment, then settles.
  const [glad, setGlad] = useState(false);
  useEffect(() => {
    if (!r.done || seenBefore) return;
    setGlad(true);
    const t = window.setTimeout(() => setGlad(false), 2200);
    return () => window.clearTimeout(t);
  }, [r.done, seenBefore]);
  const text = splitLead(m.text || "", r.text);
  const figures = m.hasTable && (m.cols || []).length === 2;
  return (
    <div className="hm-msg hm-pulse" aria-busy={live}>
      <span className="hm-orb" aria-hidden="true">
        <AgentFace look="hero" shape={ORCH.shape} tint={ORCH.tint} state={live ? "working" : glad ? "complete" : "idle"} size={34} greet={false} />
      </span>
      <div className="hm-pulse-main">
        <div className="hm-pulse-head">
          <b>Pulse</b>
          {m.tool && (
            <span className={live ? "hm-tool is-live" : "hm-tool"} style={{ "--c": m.toolDot } as CSSProperties}>
              <i aria-hidden="true" />
              {m.tool}
              {m.toolEffect && <em>{m.toolEffect}</em>}
            </span>
          )}
        </div>
        {r.thinking ? (
          <span className="hm-think" role="status" aria-label="Pulse is working">
            {m.tool ? "Running " + m.tool : "Thinking it through"}
          </span>
        ) : (
          <p className="hm-text">
            {text.lead && <strong>{text.lead}</strong>}
            {text.rest}
            {live && <span className="hm-caret" aria-hidden="true" />}
          </p>
        )}
        {r.done && figures && (
          <InsightTiles
            className="hm-figures"
            title={(m.cols || [])[0]}
            caption={(m.cols || [])[1]}
            source={m.tool}
            play={!seenBefore}
            items={(m.rows || []).map((row) => ({ label: String(row.cells[0]?.v ?? ""), value: String(row.cells[1]?.v ?? "") }))}
          />
        )}
        {r.done && m.hasTable && !figures && <Rows cols={m.cols || []} rows={m.rows || []} source={m.tool} />}
        {r.done && m.hasConfirm && (
          <div className="hm-confirm">
            <div className="hm-confirm-head">
              <Chip tone="accent" dot>
                Needs your yes
              </Chip>
              <small>{m.confirmHash}</small>
            </div>
            <p>{m.confirmSummary}</p>
            <Actions actions={m.actions || []} />
          </div>
        )}
        {r.done && m.hasActions && <Actions actions={m.actions || []} />}
      </div>
    </div>
  );
}

export default function HomeThread({ v, played, width }: { v: any; played: Set<string>; width: number }) {
  const thread: Msg[] = v.thread || [];
  const asked = thread.filter((m) => m.isUser).length;
  const root = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const hold = useRef(0);

  // Stay pinned to the newest words while they stream, unless you scroll up to read.
  useEffect(() => {
    const el = root.current;
    const box = el?.closest<HTMLElement>(".hm-scroll");
    if (!el || !box) return;
    const onScroll = () => {
      if (Date.now() < hold.current) return;
      stick.current = box.scrollTop + box.clientHeight >= box.scrollHeight - 120;
    };
    const ro = new ResizeObserver(() => {
      if (stick.current) box.scrollTop = box.scrollHeight;
    });
    box.addEventListener("scroll", onScroll, { passive: true });
    ro.observe(el);
    return () => {
      box.removeEventListener("scroll", onScroll);
      ro.disconnect();
    };
  }, []);
  useEffect(() => {
    const box = root.current?.closest<HTMLElement>(".hm-scroll");
    if (!box) return;
    stick.current = true;
    hold.current = Date.now() + 700;
    box.scrollTo({ top: box.scrollHeight, behavior: still() ? "auto" : "smooth" });
  }, [thread.length]);

  const pinned = v.chatRailLabel === "Hide widgets";
  return (
    <div className="hm-thread" ref={root} style={{ "--w": width + "px" } as CSSProperties}>
      <header className="hm-thread-head">
        <div className="hm-thread-title">
          <h2 title={v.threadTitle}>{v.threadTitle}</h2>
          <p>
            {asked} {asked === 1 ? "question" : "questions"} in this chat
          </p>
        </div>
        <div className="hm-thread-tools">
          <div className="hm-thread-btns">
            <Btn size="sm" on={pinned} aria-pressed={pinned} onClick={v.toggleChatRail} icon={<Ico d="grid" size={13} sw={1.8} />}>
              {v.chatRailLabel}
            </Btn>
            <Btn size="sm" onClick={v.newThread} icon={<Ico d="plus" size={13} sw={2.2} />}>
              New chat
            </Btn>
          </div>
        </div>
      </header>
      {thread.map((m, i) =>
        m.isUser ? (
          <div key={i} className="hm-msg hm-you">
            <p>{m.text}</p>
          </div>
        ) : m.isHelios ? (
          <PulseMsg key={i} m={m} id={i + ":" + (m.text || "").slice(0, 40)} played={played} />
        ) : null,
      )}
    </div>
  );
}
