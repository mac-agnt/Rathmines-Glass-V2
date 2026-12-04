import { Fragment, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { Avatar, Btn, Card, Chip, IconBtn, Menu, SearchField, Stat, type MenuItem, type Tone } from "../../components/ui";
import PeopleAddPanel from "./PeopleAddPanel";
import "../../styles/admin.css";

type Props = { v: any };

/* Settings › People & access: who has an account, their status and permission
   tier, and the per-person grants behind it. Everything writes through
   v.admin.panel.people in PulseLogic; the search box is local. */

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const toneOfStyle = (s: unknown): Tone => {
  const t = String(s ?? "");
  return t.includes("--ok-soft") ? "ok" : t.includes("--warn-soft") ? "warn" : t.includes("--bad-soft") ? "bad" : "neutral";
};
const stop = (e: MouseEvent) => e.stopPropagation();
const CHEVRON = "m6 9 6 6 6-6";
const CHECK = "m5 12.5 4.5 4.5L19 7.5";
const PLUS = "M12 5v14 M5 12h14";
const PIN = "M12 20.5s-6.5-5.6-6.5-10.6a6.5 6.5 0 0 1 13 0c0 5-6.5 10.6-6.5 10.6Z M12 12.2a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6Z";
const CLOCK = "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 8v4l3 1.8";
const BUILT_IN = ["Admin", "Manager", "Standard", "External"];

const Ico = ({ d, size = 14, sw = 1.9, className }: { d: string; size?: number; sw?: number; className?: string }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** On/off switch. Local primitive (ui.tsx has none); Settings uses it too. */
export function Toggle({ on, onChange, label }: { on: boolean; onChange?: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} title={label} className={on ? "ad-switch is-on" : "ad-switch"} onClick={onChange}>
      <i />
    </button>
  );
}

export default function PeoplePanel({ v }: Props) {
  const pm = v.admin?.panel?.people || {};
  const rows = list(pm.rows);
  const [q, setQ] = useState("");
  const custom = new Set(list(pm.customRoles).map((r) => String(r.name)));
  const tiers = list(pm.roleChoices)
    .map((r) => String(r.label))
    .filter((l) => !custom.has(l));
  const roles = tiers.length ? tiers : BUILT_IN;

  /* PulseLogic only steps a person to the next tier (cycleRole), so picking a
     tier from the menu steps them there, one render at a time. */
  const [target, setTarget] = useState<Record<string, string>>({});
  const steps = useRef(0);
  useEffect(() => {
    const keys = Object.keys(target);
    if (!keys.length) return;
    for (const key of keys) {
      const row = rows.find((r) => r.key === key);
      if (!row || row.role === target[key] || steps.current > 8) {
        steps.current = 0;
        setTarget((t) => {
          const next = { ...t };
          delete next[key];
          return next;
        });
        return;
      }
      steps.current += 1;
      row.cycleRole?.();
      return;
    }
  });

  const needle = q.trim().toLowerCase();
  const shown = needle ? rows.filter((p) => `${p.name} ${p.email} ${p.jobTitle} ${p.role}`.toLowerCase().includes(needle)) : rows;

  return (
    <>
      <Card>
        <div className="ad-stats" style={{ "--n": 4 } as CSSProperties}>
          <Stat label="Total accounts" value={pm.total ?? 0} />
          <Stat label="Active" value={pm.active ?? 0} tone="ok" />
          <Stat label="External" value={pm.external ?? 0} />
          <Stat label="Suspended" value={pm.suspended ?? 0} tone={Number(pm.suspended) > 0 ? "bad" : undefined} />
        </div>
      </Card>

      <Card
        pad={false}
        className="ad-ppl"
        title="People"
        meta={`${rows.length} accounts. Change a tier from the role menu.`}
        actions={
          <Btn variant={pm.addOpen ? "secondary" : "primary"} size="sm" icon={<Ico d={pm.addOpen ? "M6 6l12 12 M18 6 6 18" : PLUS} size={13} sw={2.2} />} onClick={pm.toggleAdd}>
            {pm.addOpen ? "Close" : "Add account"}
          </Btn>
        }
      >
        {pm.addOpen && <PeopleAddPanel v={v} />}
        <div className="ad-ppl-tools">
          <SearchField value={q} onChange={setQ} placeholder="Search people, emails or roles" />
          {needle && <span>{shown.length} of {rows.length}</span>}
        </div>
        <div className="ui-table" style={{ "--cols": "minmax(0,1.5fr) minmax(0,1.3fr) 108px 136px 32px" } as CSSProperties}>
          <div className="ui-tr is-head">
            <span>Name</span>
            <span className="ad-hide-sm">Email</span>
            <span className="ad-hide-sm">Status</span>
            <span>Role</span>
            <span className="ad-hide-xs" />
          </div>
          {shown.map((p, i) => {
            const items: MenuItem[] = roles.map((r) => ({
              label: r,
              icon: r === p.role ? <Ico d={CHECK} size={12} sw={2.4} /> : undefined,
              onSelect: () => {
                if (r === p.role) return;
                steps.current = 0;
                setTarget((t) => ({ ...t, [p.key]: r }));
              },
            }));
            return (
              <Fragment key={p.key}>
                <div className={p.expanded ? "ui-tr is-click is-selected" : "ui-tr is-click"} style={{ "--i": i } as CSSProperties} onClick={p.toggleExpand}>
                  <span className="ui-td">
                    <span className="ui-who">
                      <Avatar name={String(p.name)} size={30} />
                      <span>
                        <b>{p.name}</b>
                        <small>{p.jobTitle}</small>
                      </span>
                    </span>
                  </span>
                  <span className="ui-td ad-hide-sm" title={p.email}>
                    {p.email}
                  </span>
                  <span className="ui-td ad-hide-sm">
                    <Chip tone={toneOfStyle(p.statusStyle)} dot>
                      {p.statusLabel}
                    </Chip>
                  </span>
                  <span className="ui-td ad-cell-menu" onClick={stop}>
                    <Menu
                      label={"Permission tier for " + p.name}
                      items={items}
                      trigger={(open, toggle) => (
                        <button type="button" className="ad-role" aria-haspopup="menu" aria-expanded={open} onClick={toggle} title="Change permission tier">
                          {target[p.key] && target[p.key] !== p.role ? target[p.key] : p.role}
                          <Ico d={CHEVRON} size={11} sw={2.2} className="ad-chev" />
                        </button>
                      )}
                    />
                  </span>
                  <span className="ui-td is-end ad-hide-xs" onClick={stop}>
                    <IconBtn label={p.expanded ? "Hide permissions" : "Show permissions"} className={p.expanded ? "ad-open" : undefined} onClick={p.toggleExpand}>
                      <Ico d={CHEVRON} size={12} sw={2.2} className="ad-chev" />
                    </IconBtn>
                  </span>
                </div>
                {p.expanded && (
                  <div className="ad-ppl-more">
                    <div className="ad-ppl-meta">
                      <span>
                        <Ico d={PIN} size={13} sw={1.8} />
                        {p.location}
                      </span>
                      <span>
                        <Ico d={CLOCK} size={13} sw={1.8} />
                        Last active {p.lastActive}
                      </span>
                    </div>
                    <div className="ad-perms">
                      {list(p.perms).map((perm) => (
                        <div key={perm.label} className="ad-perm">
                          <span>{perm.label}</span>
                          <Toggle on={!!perm.on} onChange={perm.toggle} label={`${perm.label} for ${p.name}`} />
                        </div>
                      ))}
                    </div>
                    <div className="ad-ppl-actions">
                      <Btn size="sm" variant={/restore/i.test(String(p.suspendLabel)) ? "secondary" : "danger"} onClick={p.toggleSuspend}>
                        {p.suspendLabel}
                      </Btn>
                    </div>
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
        {shown.length === 0 && (
          <div className="ad-foot">
            <span>Nobody matches that search.</span>
            <Btn size="sm" variant="ghost" onClick={() => setQ("")}>
              Clear
            </Btn>
          </div>
        )}
      </Card>
    </>
  );
}
