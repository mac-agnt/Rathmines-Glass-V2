import type { CSSProperties, ReactNode } from "react";
import AgentFace from "../../../components/AgentFace";
import { Btn, Chip } from "../../../components/ui";
import { Act, IC, Icon, StatusChip, Tool, Well, type Line } from "./OrgParts";
import {
  BY_ID,
  DEPT_BY_ID,
  EX,
  childrenOf,
  colorOf,
  incomingOf,
  parentOf,
  realOf,
  tablesOf,
  tierOf,
  type OrgAgent,
} from "./orgModel";

/* The inspector: everything about one agent, in the Drawer. Handoffs and the
   rest of its circle are links that move the inspector (and the canvas) to them. */

function Sec({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="oc-sec">
      <h4>{title}</h4>
      {children}
    </section>
  );
}

function Links({ ids, onPick }: { ids: string[]; onPick: (id: string) => void }) {
  return (
    <ul className="oc-list is-links">
      {ids
        .map((id) => BY_ID[id])
        .filter(Boolean)
        .map((a) => (
          <li key={a.id}>
            <button type="button" className="oc-link" onClick={() => onPick(a.id)} style={{ "--dc": colorOf(a) } as CSSProperties}>
              <span className="oc-link-face" data-st={a.status}>
                <AgentFace shape={a.shape} tint={a.tint} state="idle" size={26} />
              </span>
              <span className="oc-link-t">
                <b>{a.name}</b>
                <small>{a.dept ? DEPT_BY_ID[a.dept].name : "Orchestration layer"}</small>
              </span>
              <Icon className="oc-chev" d={IC.chev} size={13} w={2.2} />
            </button>
          </li>
        ))}
    </ul>
  );
}

export function Inspector({ a, line, onPick, onMessage }: { a: OrgAgent; line: Line; onPick: (id: string) => void; onMessage: (id: string) => void }) {
  const dept = a.dept ? DEPT_BY_ID[a.dept] : null;
  const real = realOf(a.id);
  const parent = parentOf(a.id);
  const kids = childrenOf(a.id);
  const incoming = incomingOf(a.id).filter((id) => !a.handoffs.includes(id) && id !== parent && !kids.includes(id));
  const tables = tablesOf(a.id);
  const label = a.kind === "orch" ? "Message Helios" : real ? "Message " + a.name : "Ask Helios about " + a.name;
  return (
    <div className="oc-insp" style={{ "--dc": colorOf(a) } as CSSProperties}>
      <div className="oc-insp-hero">
        <Well a={a} size={108} face={84} hero />
        <div className="oc-insp-tags">
          <StatusChip s={a.status} />
          <Chip>{tierOf(a) + (dept ? " · " + dept.short : "")}</Chip>
        </div>
        <Act l={line} className="oc-insp-act" />
        <Btn variant="primary" icon={<Icon d={IC.chat} size={14} w={1.9} />} onClick={() => onMessage(a.id)}>
          {label}
        </Btn>
        {!real && a.kind !== "orch" && <small className="oc-insp-note">Not set up in Agents yet, so Helios answers for it.</small>}
      </div>

      <Sec title="About">
        <p>{a.summary}</p>
      </Sec>
      {EX[a.id] && (
        <Sec title="Handles">
          <ul className="oc-list">
            {EX[a.id].map((t) => (
              <li key={t}>
                <i />
                {t}
              </li>
            ))}
          </ul>
        </Sec>
      )}
      <Sec title="Wakes up when">
        <ul className="oc-list">
          {a.triggers.map((t) => (
            <li key={t}>
              <Icon d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 7.6V12l3 1.8" size={14} w={1.8} />
              {t}
            </li>
          ))}
        </ul>
      </Sec>
      <Sec title="Tools">
        <div className="oc-chips">
          {a.tools.map((t) => (
            <Tool key={t} name={t} />
          ))}
        </div>
      </Sec>
      <Sec title="Produces">
        <p>{a.outputs}</p>
      </Sec>
      {a.gate && (
        <div className="oc-gate" role="note">
          <Icon d={IC.shield} size={17} w={1.8} />
          <div>
            <b>Human check</b>
            <p>{a.gate}</p>
          </div>
        </div>
      )}
      {tables.length > 0 && (
        <Sec title="Reads and writes">
          <div className="oc-chips">
            {tables.map((t) => (
              <span key={t.dept.id + t.name} className="oc-tool is-table">
                <i style={{ background: t.dept.color }} />
                {t.name}
              </span>
            ))}
          </div>
        </Sec>
      )}
      {a.handoffs.length > 0 && (
        <Sec title="Hands work to">
          <Links ids={a.handoffs} onPick={onPick} />
        </Sec>
      )}
      {incoming.length > 0 && (
        <Sec title="Gets work from">
          <Links ids={incoming} onPick={onPick} />
        </Sec>
      )}
      {parent && (
        <Sec title="Reports to">
          <Links ids={[parent]} onPick={onPick} />
        </Sec>
      )}
      {kids.length > 0 && (
        <Sec title={a.kind === "orch" ? "Directs" : "Team"}>
          <Links ids={kids} onPick={onPick} />
        </Sec>
      )}
    </div>
  );
}
