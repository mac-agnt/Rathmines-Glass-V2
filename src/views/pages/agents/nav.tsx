import { useEffect, useRef } from "react";
import { Seg } from "../../../components/ui";
import { realOf } from "./orgModel";

/* Moving between Agents › Team and Agents › Org chart, and reaching an agent's
   chat or Helios from anywhere on those pages. Everything goes through the
   view-model's own handlers. */

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const str = (x: unknown) => (x == null ? "" : String(x));

/** The rail's Agents item carries Team and Org chart as children with go() handlers. */
export function agentKids(v: any) {
  const rail = [...list(v.side?.top), ...list(v.side?.dash)];
  const item = rail.find((it) => it.key === "Agents") || rail.find((it) => str(it.label) === "Agents");
  const kids = list(item?.children);
  const find = (key: string, label: string) => kids.find((k) => k.key === key) || kids.find((k) => str(k.label) === label);
  return { team: find("Agents:agents", "Team"), org: find("Agents:org", "Org chart") };
}

export function goTeam(v: any) {
  const k = agentKids(v).team;
  if (k?.go) k.go();
  else v.notify?.go?.("Agents");
}

export function goOrg(v: any) {
  const k = agentKids(v).org;
  if (k?.go) k.go();
  else v.notify?.go?.("Agents", { agentsTab: "org" });
}

/** Team / Org chart, the same control on both pages. */
export function TeamSeg({ v, value }: { v: any; value: "team" | "org" }) {
  return (
    <Seg
      label="Agents view"
      value={value}
      onPick={(id) => {
        if (id === value) return;
        if (id === "org") goOrg(v);
        else goTeam(v);
      }}
      items={[
        { id: "team", label: "Team" },
        { id: "org", label: "Org chart" },
      ]}
    />
  );
}

/** Select a real Pulse agent through its own list row, then land on Team with its chat open. */
export function openAgentChat(v: any, id: string): boolean {
  const def = realOf(id);
  if (!def) return false;
  const rows = list(v.agentList);
  const row = rows.find((r) => r.shape === def.shape && r.tint === def.tint) || rows.find((r) => r.name === def.name);
  if (row?.open) {
    row.open();
    goTeam(v);
    return true;
  }
  // Filtered out by a search on the Team page: clear it and select by id instead.
  v.clearAgentQuery?.();
  if (v.notify?.go) v.notify.go("Agents", { agentId: def.id });
  else goTeam(v);
  return true;
}

/** Writes a draft through the logic's own setter, then sends once that draft has landed. */
export function useSendLater(draft: string, setDraft: any, send: any) {
  const pending = useRef<string | null>(null);
  useEffect(() => {
    if (pending.current !== null && draft === pending.current) {
      pending.current = null;
      if (send) send();
    }
  });
  return (text: string) => {
    if (draft === text) {
      if (send) send();
      return;
    }
    pending.current = text;
    if (setDraft) setDraft({ target: { value: text } });
  };
}

/** Opens Helios in the docked mini chat and, given a question, asks it there. */
export function useAskHelios(v: any) {
  const ask = useSendLater(str(v.miniDraft), v.setMiniDraft, v.sendMini);
  return (q?: string) => {
    if (!v.miniOpen) v.toggleMini?.();
    if (q) ask(q);
  };
}
