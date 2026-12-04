import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import "../../../styles/brief.css";
import "../../../styles/ops-work.css";
import { Card } from "../../../components/ui";
import { useOps } from "../../../ops/store";
import { Ico } from "../work/Ico";
import * as M from "./model";
import {
  AGENTS_ICON, AgentRow, AreaSection, Briefed, ComingCard, NEEDS_ICON, NeedRow, NeedsProgress, SectionBar, SectionHead, SourcesCard, Status, TeamCard,
} from "./parts";
import { VoiceNote } from "./VoiceNote";
import { useVoice } from "./voice";

type BriefApi = {
  done: Record<string, string>;
  resolved: Record<string, unknown>;
  approved: Record<string, unknown>;
  markDone: (id: string, label: string, sync?: M.Sync) => void;
  ask: (q: string) => void;
  autoplay: boolean;
  clearAutoplay: () => void;
};

const rise = (i: number) => ({ "--i": i }) as CSSProperties;
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Briefing: the office's morning brief. The story on the left, today on the
   right. The top is the thirty-second read (headline, voice note, Needs you); below it every
   area of the business is explained in full, with a sticky bar to move between them.
   It is built from the job records (build.ts), so acting on anything, here or elsewhere,
   shows up on the next render. */
export default function Brief({ v }: { v: any }) {
  const b = v.brief as BriefApi;
  const owner: string = v.greetingName || "";
  const { data } = useOps();
  const D = useMemo(() => M.build(data), [data]);
  const fill = (t: string) => M.fill(t, owner);
  const isDone = (x: { id: string; sync?: M.Sync }) => M.isDone(x, b.done, b.resolved, b.approved);
  const settled = (n: M.Need) => !!n.closed || isDone(n);
  const marks = D.needs.map(settled);
  const open = D.needs.filter((n) => !settled(n));

  const coming = useMemo(() => M.upcoming(4), [data]);
  const bars = useMemo(() => M.waveform(D.voice.script), [D]);
  const lines = useMemo<M.Line[]>(
    () =>
      D.voice.script
        .filter((l) => {
          const n = D.needs.find((x) => x.id === l.target);
          return !n || !(n.closed || M.isDone(n, b.done, b.resolved, b.approved));
        })
        .map((l) => ({ target: l.target, text: l.target === "coming" ? M.sayComing(coming) : M.fill(l.text, owner) })),
    [D, b.done, b.resolved, b.approved, owner, coming],
  );
  const voice = useVoice(lines, D.voice.lang, D.voice.rate);
  const said = (id: string) => (voice.target === id ? "1" : undefined);

  // The section bar follows the scroll: the first section in the top band is the active one,
  // and the last section once the page is at its end. A tab you click holds while it scrolls.
  const [active, setActive] = useState("needs");
  const hold = useRef(0);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>("[data-scroll-main]");
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => seen.set(e.target.id.slice(3), e.isIntersecting));
        if (Date.now() < hold.current) return;
        const atEnd = !!root && root.scrollTop + root.clientHeight >= root.scrollHeight - 4;
        const first = atEnd ? M.SECTIONS[M.SECTIONS.length - 1] : M.SECTIONS.find((s) => seen.get(s.id));
        if (first) setActive(first.id);
      },
      { root, rootMargin: "-110px 0px -55% 0px", threshold: [0, 1] },
    );
    M.SECTIONS.forEach((s) => {
      const el = document.getElementById("bf-" + s.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  const go = (id: string) => {
    hold.current = Date.now() + 1200;
    setActive(id);
    document.getElementById("bf-" + id)?.scrollIntoView({ block: "start", behavior: still() ? "auto" : "smooth" });
  };

  // Arriving from the Home widget's Listen button.
  useEffect(() => {
    if (!b.autoplay) return;
    b.clearAutoplay();
    voice.play();
  }, [b.autoplay]);

  // Follow along: a whole area scrolls to the top, a single item to the middle.
  useEffect(() => {
    if (!voice.target) return;
    const el = document.querySelector<HTMLElement>('[data-say="' + voice.target + '"]');
    if (!el) return;
    const s = voice.target === "headline" ? "needs" : M.sectionOf(voice.target);
    if (s) {
      hold.current = Date.now() + 1200;
      setActive(s);
    }
    // The rail is already on screen while it sticks beside the story.
    const rail = el.closest<HTMLElement>(".bf-rail");
    if (rail && getComputedStyle(rail).position === "sticky") return;
    el.scrollIntoView({ block: el.dataset.area ? "start" : "center", behavior: still() ? "auto" : "smooth" });
  }, [voice.target]);

  const act = (id: string, a: M.Action, sync?: M.Sync) => {
    if (a.go) return a.go();
    if (a.ask) return b.ask(fill(a.ask));
    if (a.done) b.markDone(id, fill(a.done) + " · " + M.clock(), sync);
  };

  const counts: Record<string, number> = { needs: open.length, agents: D.agents.length };
  D.areas.forEach((a) => (counts[a.id] = a.items.length));
  const mins = D.agents.reduce((s, a) => s + a.mins, 0);

  return (
    <div className="bf-host">
      <div className="bf">
        <div className="bf-story">
          <header className="bf-head bf-rise" style={rise(0)}>
            <div className="bf-meta">
              <Status status={D.status} />
              <span>{M.dateLine()}</span>
              <span>Compiled {D.compiledAt}</span>
              <span>{D.readMins} min read</span>
            </div>
            <h1 className="bf-hello">
              Good morning <b>{owner}</b>
            </h1>
            <p className="bf-headline" data-say="headline" data-said={said("headline")}>
              <span>{fill(D.headline)}</span>
            </p>
            <VoiceNote voice={voice} bars={bars} />
          </header>

          <SectionBar active={active} counts={counts} go={go} />

          <section className="bf-sec" id="bf-needs" aria-label="Needs you">
            <Card className="bf-card bf-needs" style={rise(1)}>
              <SectionHead icon={NEEDS_ICON} title="Needs you" count={open.length} aside={<NeedsProgress marks={marks} />} />
              <p className="bf-area-sum">
                {open.length ? "Decisions only the office can make. Everything else is explained below." : "Nothing is waiting on you."}
              </p>
              {open.length === 0 && <Briefed next={"tomorrow at " + D.compiledAt} />}
              <ol className="bf-needs-list">
                {D.needs.map((n, i) => (
                  <NeedRow
                    key={n.id} n={n} index={i + 1} done={marks[i]} label={n.closed || M.doneLabel(n.id, n.primary.done, b.done)}
                    said={said(n.id)} fill={fill} onAct={act}
                  />
                ))}
              </ol>
              {D.priorities.length > 0 && (
                <div className="ow-order">
                  <h3>Suggested order for this morning</h3>
                  <ol>
                    {D.priorities.map((p) => (
                      <li key={p.id}>
                        <button type="button" onClick={p.go}>
                          <span>{p.text}</span>
                          <em data-late={p.when === "Overdue" ? "1" : undefined}>{p.when}</em>
                        </button>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </Card>
          </section>

          {D.areas.map((a, i) => (
            <AreaSection
              key={a.id} a={a} i={2 + Math.min(i, 3)} said={said(a.id)} fill={fill} isDone={isDone}
              label={(it) => M.doneLabel(it.id, it.action?.done, b.done)} onAct={act}
            />
          ))}

          <section className="bf-area" id="bf-agents" data-area="agents" data-say="agents" data-said={said("agents")} aria-label="Agents overnight">
            <Card className="bf-card" style={rise(4)}>
              <SectionHead icon={AGENTS_ICON} title="Agents overnight" count={D.agents.length} />
              <p className="bf-area-sum">About {M.fmtMins(mins)} of office work prepared before you sat down. Nothing was sent or dispatched without approval.</p>
              <div className="bf-agents">
                {D.agents.map((a) => (
                  <AgentRow key={a.id} a={a} fill={fill} />
                ))}
              </div>
            </Card>
          </section>

          <p className="bf-clear" data-say="clear" data-said={said("clear")}>
            <span className="bf-clear-ico" aria-hidden="true">
              <Ico d="check" size={13} sw={2.6} />
            </span>
            <span>Checked and fine: {M.listJoin(D.clear.map(fill))}.</span>
          </p>
        </div>

        <aside className="bf-rail" aria-label="Today">
          <ComingCard list={coming} said={said("coming")} i={1} />
          <TeamCard team={D.team} fill={fill} i={2} />
          <SourcesCard at={D.compiledAt} i={3} />
        </aside>
      </div>
    </div>
  );
}
