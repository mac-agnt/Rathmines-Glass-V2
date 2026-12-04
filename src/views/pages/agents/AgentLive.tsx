import { useEffect, useState } from "react";
import { AgentChip, AgentNote, AgentSteps, AgentWash } from "../../../components/agent";
import { calm } from "../../../components/agentGaze";
import { ACT, BY_ID, faceState, type OrgAgent } from "./orgModel";

/* What the agent in the conversation is doing right now, under its name:
   the step in hand rolling through its work, and the agents it hands that work to.
   Working and thinking roll; waiting holds on what it needs from you; attention says what broke.
   Reads the org chart seed (logic/orgData.js: ACT and each agent's handoffs and gate). */
export function AgentLive({ state, orgId, name, onPick, onAsk }: {
  state: string;
  orgId?: string;
  name: string;
  /** A hand-off chip was pressed. */
  onPick: (id: string) => void;
  /** Ask the agent something in its own chat. */
  onAsk: (text: string) => void;
}) {
  const node: OrgAgent | undefined = orgId ? BY_ID[orgId] : undefined;
  const lines = (orgId && ACT[orgId]) || [];
  const busy = state === "working" || state === "thinking";
  const [at, setAt] = useState(0);

  useEffect(() => {
    setAt(0);
  }, [orgId]);
  useEffect(() => {
    if (!busy || lines.length < 2 || calm()) return;
    const t = window.setInterval(() => setAt((i) => i + 1), 3400);
    return () => window.clearInterval(t);
  }, [busy, lines.length, orgId]);

  if (!node || state === "idle") return null;
  const hands = node.handoffs.map((id) => BY_ID[id]).filter(Boolean).slice(0, 2);
  const chips = hands.length > 0 && (
    <div className="ag-live-hands">
      <span className="ag-live-lbl">to</span>
      <div className="ag-live-chips">
        {hands.map((h) => (
          <AgentChip key={h.id} name={h.name} face={{ shape: h.shape, tint: h.tint, state: faceState(h.status) }} onClick={() => onPick(h.id)} title={h.role} />
        ))}
      </div>
    </div>
  );

  // Done: one calm line under a green light, the way a finished job should feel.
  if (state === "complete") {
    return (
      <AgentWash as="section" state={state} className="ag-live is-held is-done" aria-label={name + " is up to date"}>
        <p className="ag-live-line">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
          {lines[0] || "Up to date"}
        </p>
        {chips}
      </AgentWash>
    );
  }

  if (state === "attention") {
    return (
      <AgentWash as="section" state={state} strong className="ag-live is-note" aria-label={name + " needs you"}>
        <AgentNote
          title={name + " needs you"}
          reason={lines[0] || node.gate || undefined}
          action="Ask what happened"
          onAction={() => onAsk("what happened, and what do you need from me?")}
        />
      </AgentWash>
    );
  }

  // Waiting holds on one plain sentence: what it needs from you. It may run to two lines.
  const held = busy ? "" : node.gate || lines[0] || "";
  if (busy ? !lines.length && !chips : !held && !chips) return null;
  return (
    <AgentWash as="section" state={state} className={busy ? "ag-live" : "ag-live is-held"} aria-label={busy ? name + " is working" : name + " is waiting on you"}>
      {busy ? lines.length > 0 && <AgentSteps steps={lines} at={at} loop solo /> : held && <p className="ag-live-line">{held}</p>}
      {chips}
    </AgentWash>
  );
}
