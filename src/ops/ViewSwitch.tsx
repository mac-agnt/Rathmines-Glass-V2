/* Change view: the compact status square at the foot of the side rail (and in
   the corner of the role views). Same records, different seat. */
import { Menu } from "../components/ui";
import { PEOPLE, PERSON } from "./fixtures";
import { actions, setPersona, useOps } from "./store";

const SEATS = [
  { id: "ali", label: "Ali · Office management" },
  { id: "danielle", label: "Danielle · Office management" },
  { id: "phil", label: "Phil · Glazier mobile" },
  { id: "sean", label: "Sean · Glazier mobile" },
  { id: "aoife", label: "Aoife · Glazier mobile" },
  { id: "mark", label: "Mark · Manufacturing workshop" },
] as const;

export default function ViewSwitch({ align = "start", showName }: { align?: "start" | "end"; showName?: boolean }) {
  const { ui } = useOps();
  const me = PERSON[ui.persona] || PEOPLE[0];
  return (
    <Menu
      align={align}
      label="Change view"
      trigger={(open, toggle) => (
        <button type="button" className={"op-seat" + (showName ? " has-name" : "")} onClick={toggle} aria-haspopup="menu" aria-expanded={open} title={`Change view. Now ${me.name}`}>
          <span className="op-seat-sq" style={{ background: me.tint }}>{me.initials}<i /></span>
          {showName && <span className="op-seat-name"><b>{me.name}</b><em>{me.role}</em></span>}
        </button>
      )}
      items={[
        ...SEATS.map((s) => ({ label: (s.id === ui.persona ? "✓ " : "") + s.label, onSelect: () => setPersona(s.id) })),
        "divider" as const,
        { label: "Reset demo records", danger: true, onSelect: () => actions.reset() },
      ]}
    />
  );
}
