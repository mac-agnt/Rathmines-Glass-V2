import { useState, type CSSProperties } from "react";
import AgentFace from "../../components/AgentFace";
import BrandLogo from "../../components/BrandLogo";
import { markOf } from "../../components/brandMarks";
import DataStream from "../../components/DataStream";
import { Chip, PageHead } from "../../components/ui";
import { Sim } from "../../ops/ui";
import "../../styles/ops.css";
import "../../styles/records-data.css";
import { BY_ID, CONNECTORS, DATA, DB, DEPTS, TABLE_ROWS, shellOf, type Connector } from "./agents/orgModel";

const vars = (o: Record<string, string | number>) => o as CSSProperties;
const DbGlyph = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3Z M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6 M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
  </svg>
);
const Arrow = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14 M13 6l6 6-6 6" />
  </svg>
);

/** The company on the other end of every connector: the database's name without the word. */
const COMPANY = DB.name.replace(/\s+database$/i, "");
/* Nothing here is connected for real, and each card says which kind of not it is. */
const STATE = {
  simulated: { label: "Simulated", tone: "info" },
  proposed: { label: "Proposed", tone: "warn" },
  replaced: { label: "Replaced", tone: "neutral" },
} as const;

/* Where the two tiles sit across the banner, as shares of its width. The stream runs between them. */
const FROM = 0.26;
const TO = 0.74;

/* One connector, the way a connector directory shows it: the tool's own app icon on one tile, the
   company on the other, its data flowing between them. Under that: what it brings in, what it
   holds, where it lands and which agent looks after it. */
function ConnectorCard({ c, i, onFeed }: { c: Connector; i: number; onFeed: (dept: string) => void }) {
  const who = BY_ID[c.by];
  return (
    <article className="cn" style={vars({ "--i": i })} aria-label={`${c.name} to ${COMPANY}`}>
      <div className="cn-hero" aria-hidden="true" style={vars({ "--from": FROM * 100 + "%", "--to": TO * 100 + "%" })}>
        <DataStream seed={c.id} from={FROM} to={TO} className="cn-stream" />
        <span className="cn-tile is-src" style={{ background: markOf(c.id)?.tile }}>
          <BrandLogo tool={c.id} size={40} />
        </span>
        <span className="cn-tile is-co">{COMPANY[0]}</span>
      </div>
      <div className="cn-body">
        <header className="cn-top">
          <h3>
            {c.name}
            <Arrow />
            {COMPANY}
          </h3>
          <Chip tone={STATE[c.status].tone} dot>
            {STATE[c.status].label}
          </Chip>
        </header>
        <p className="cn-last">{c.last}</p>
        <p className="cn-brings">{c.brings}</p>
        <dl className="cn-holds">
          {c.holds.map(([label, n]) => (
            <div key={label}>
              <dd>{n}</dd>
              <dt>{label}</dt>
            </div>
          ))}
        </dl>
        <footer className="cn-foot">
          <span className="cn-feeds">
            {c.feeds.map((d) =>
              DATA[d] ? (
                <button key={d} type="button" className="cn-feed" onClick={() => onFeed(d)} title={"Show " + DATA[d].name}>
                  {DATA[d].name.replace(/\s+data$/i, "")}
                </button>
              ) : null,
            )}
          </span>
          {who && (
            <span className="cn-by">
              <AgentFace shape={who.shape} tint={who.tint} state="idle" size={18} />
              {c.how} {who.name}
            </span>
          )}
        </footer>
      </div>
    </article>
  );
}

/* Records › Data: the tools and paper habits that keep their own copy, drawn as sources for one
   database, and each team's tables hanging off it. Every connector shows what it holds; every table shows how many
   rows it has and where they come from. Hover a table to see which agents use it.
   Seeds: CONNECTORS, TABLE_ROWS, DATA and DB in logic/orgData.js; logos in components/brandMarks.tsx. */
export default function RecordsData(_props: { v?: unknown }) {
  const [on, setOn] = useState<{ key: string; who: string[] } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const mods = DEPTS.filter((d) => DATA[d.id]);
  const tables = mods.reduce((n, d) => n + DATA[d.id].tables.length, 0);

  const showTeam = (dept: string) => {
    const el = document.querySelector<HTMLElement>(`[data-mod="${dept}"]`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setFlash(dept);
    window.setTimeout(() => setFlash((f) => (f === dept ? null : f)), 1800);
  };

  return (
    <div className="ui-page rc-page rd">
      <PageHead title="Data" sub={`${CONNECTORS.length} sources, none connected for real. One database, ${tables} tables shared by ${mods.length} teams.`}>
        <Sim />
      </PageHead>

      <div className="rd-stage">
        <p className="rd-cap">Where records come from today, and how each would feed one database</p>
        <div className="cn-grid">
          {CONNECTORS.map((c, i) => (
            <ConnectorCard key={c.id} c={c} i={i} onFeed={showTeam} />
          ))}
        </div>
        <i className="rd-trunk" aria-hidden="true" />

        <section className="rd-core" aria-label={DB.name}>
          <span className="rd-core-tile">
            <DbGlyph size={34} />
          </span>
          <div>
            <h2>{DB.name}</h2>
            <p>{DB.blurb}</p>
            <div className="rd-core-syncs">
              <span>Sources</span>
              {CONNECTORS.map((c) => (
                <span key={c.id} className="rd-sync" style={{ background: markOf(c.id)?.tile }} title={c.name + ": " + STATE[c.status].label.toLowerCase()}>
                  <BrandLogo tool={c.id} size={16} />
                </span>
              ))}
            </div>
          </div>
        </section>

        <i className="rd-trunk" aria-hidden="true" />
        <p className="rd-cap">One copy, and every team works from it</p>
        <div className="rd-mods" style={vars({ "--n": mods.length })}>
          {mods.map((d, i) => {
            const m = DATA[d.id];
            const lit = on?.key.startsWith(d.id + ":") || flash === d.id;
            return (
              <section key={d.id} data-mod={d.id} className={lit ? "rd-mod is-on" : "rd-mod"} style={vars({ "--dc": d.color, "--i": i })} aria-label={m.name}>
                <header>
                  <i />
                  <h3>{m.name}</h3>
                  <span>{m.tables.length}</span>
                </header>
                <ul>
                  {m.tables.map(([name, users]) => {
                    const key = d.id + ":" + name;
                    const who = users.map((u) => BY_ID[u]?.name).filter((x): x is string => !!x);
                    const [rows, from] = TABLE_ROWS[name] || ["", ""];
                    const src = from ? markOf(from) : undefined;
                    const show = () => setOn({ key, who });
                    return (
                      <li key={name}>
                        <div
                          className={on?.key === key ? "rd-tbl is-on" : "rd-tbl"}
                          tabIndex={0}
                          onPointerEnter={show}
                          onPointerLeave={() => setOn(null)}
                          onFocus={show}
                          onBlur={() => setOn(null)}
                          aria-label={`${name}${rows ? ", " + rows + " rows" : ""}${src ? ", from " + src.name : ""}. Used by ${who.join(", ")}`}
                        >
                          <span className="rd-tbl-main">
                            <b>{name}</b>
                            {rows && (
                              <small>
                                {rows}
                                {src && (
                                  <span className="rd-tbl-src" style={{ background: src.tile }} title={"From " + src.name}>
                                    <BrandLogo tool={from} size={11} />
                                  </span>
                                )}
                              </small>
                            )}
                          </span>
                          <span className="rd-tbl-dots" aria-hidden="true">
                            {users.map((u) => (BY_ID[u] ? <i key={u} style={{ background: shellOf(BY_ID[u].tint) }} /> : null))}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <p className="rd-who">{on && on.key.startsWith(d.id + ":") ? "Used by " + on.who.join(", ") : `${new Set(m.tables.flatMap((t) => t[1])).size} agents work here`}</p>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
