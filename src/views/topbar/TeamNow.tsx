import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Btn, Menu } from "../../components/ui";
import { usePersist } from "../../components/usePersist";
import type { Ev } from "../pages/work/calendar/model";
import * as M from "./model";

/* Team today. The avatars in the top bar are the people working today, ringed by
   how recently they were active in Pulse. Opened, each person shows where they
   are, what they have next from the calendar, and a one-line note to them that
   stays in this browser. Nothing is sent. */

const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
function Icon({ d, size = 14, stroke = 2 }: { d: string; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const PRESENCE: Record<M.Presence, string> = { online: "Active now", away: "Away", off: "Not active" };

export default function TeamNow({ v }: { v: any }) {
  const now = M.useNow(30000);
  const [calEvents] = usePersist<Ev[]>("cal:events", []);
  const [filled] = usePersist<string[]>("cal:filled", []);
  const [status] = usePersist<M.Status>("me:status", { mode: "available" });
  const [sent, setSent] = usePersist<Record<string, { text: string; at: number }>>("team:sent", {});
  const [open, setOpen] = useState(false);
  const [writing, setWriting] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLButtonElement>(null);

  const mates = M.team(M.eventsToday(calEvents, filled), now);
  const active = mates.filter((m) => m.presence === "online").length;
  const away = status.mode === "away";

  useEffect(() => {
    if (!open) return;
    const off = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        stack.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener("pointerdown", off);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", off);
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  const send = (m: M.Mate) => {
    const text = draft.trim();
    if (!text) return;
    setSent((s) => ({ ...s, [m.key]: { text, at: Date.now() } }));
    setDraft("");
    setWriting(null);
  };
  const go = (page: string, extra?: Record<string, unknown>) => {
    setOpen(false);
    v.notify.go(page, extra);
  };
  const nextLine = (m: M.Mate) => {
    const n = m.next;
    if (!n) return "Nothing else booked today";
    const head = n.now ? "Now: " + n.title + ", until " + M.clock(n.end) : "Next: " + n.title + " at " + M.clock(n.start);
    return head + (n.withMe ? ", with you" : "");
  };

  return (
    <div className="tm" ref={box}>
      <button
        ref={stack}
        type="button"
        className={cls("tm-stack", open && "is-open")}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={"Team today: " + mates.length + " working, " + active + " active now"}
      >
        {mates.slice(0, 3).map((m) => (
          <span key={m.key} className={"tm-av is-" + m.presence} style={{ background: m.tint }} aria-hidden="true">
            {m.initials}
          </span>
        ))}
        {mates.length > 3 && (
          <span className="tm-av tm-more" aria-hidden="true">
            +{mates.length - 3}
          </span>
        )}
      </button>

      {open && (
        <div className="tm-pop" role="dialog" aria-label="Team today">
          <header className="tm-head">
            <b>Team today</b>
            <span>
              {mates.length} working · {active} active now
            </span>
          </header>
          {away && <p className="tm-cover">{M.ME.delegate} has your approvals while you are away.</p>}
          <div className="tm-list">
            {mates.map((m, i) => (
              <div key={m.key} className="tm-row" style={{ "--i": i } as CSSProperties}>
                <span className={"tm-av is-" + m.presence} style={{ background: m.tint }} title={PRESENCE[m.presence]}>
                  {m.initials}
                </span>
                <div className="tm-who">
                  <div className="tm-name">
                    <b>{m.name}</b>
                    <span>{m.role}</span>
                  </div>
                  <div className="tm-line">
                    {M.seenWord(m.seen)} · {m.where}
                  </div>
                  <div className={cls("tm-next", !m.next && "is-none")}>{nextLine(m)}</div>
                  {sent[m.key] && writing !== m.key && (
                    <div className="tm-sent">
                      <Icon d={M.GLYPH.check} size={12} stroke={2.6} />
                      <span>
                        Noted at {M.clock(sent[m.key].at)}, not sent in this demo: “{sent[m.key].text}”
                      </span>
                    </div>
                  )}
                  {writing === m.key && (
                    <form
                      className="tm-compose"
                      onSubmit={(e) => {
                        e.preventDefault();
                        send(m);
                      }}
                    >
                      <input
                        autoFocus
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.stopPropagation();
                            setWriting(null);
                          }
                        }}
                        placeholder={"Note for " + m.first}
                        aria-label={"Note for " + m.name}
                      />
                      <button type="submit" disabled={!draft.trim()} aria-label={"Save note for " + m.first} title="Saved here only, nothing is sent">
                        <Icon d={M.GLYPH.send} size={13} stroke={2.1} />
                      </button>
                    </form>
                  )}
                </div>
                <div className="tm-acts">
                  <Btn
                    size="sm"
                    on={writing === m.key}
                    onClick={() => {
                      setWriting(writing === m.key ? null : m.key);
                      setDraft("");
                    }}
                  >
                    Note
                  </Btn>
                  <Menu
                    align="end"
                    label={"More for " + m.name}
                    items={[
                      { label: "See " + m.first + "'s day", onSelect: () => go("Work", { workSection: "schedules" }) },
                      { label: "Give " + m.first + " a task", onSelect: () => go("Work", { workSection: "tasks" }) },
                    ]}
                    trigger={(o, t) => (
                      <button type="button" className="tm-dots" aria-label={"More for " + m.name} aria-expanded={o} onClick={t}>
                        <Icon d={M.GLYPH.more} size={16} stroke={2.6} />
                      </button>
                    )}
                  />
                </div>
              </div>
            ))}
          </div>
          <footer className="tm-foot">
            <span>Illustrative presence and today's calendar</span>
            <Btn
              variant="ghost"
              size="sm"
              onClick={() => {
                setOpen(false);
                v.goSettings();
              }}
            >
              People and roles
              <Icon d={M.GLYPH.arrow} size={12} stroke={2.2} />
            </Btn>
          </footer>
        </div>
      )}
    </div>
  );
}
