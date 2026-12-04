import { useEffect, useRef, useState, type ReactNode } from "react";
import { css } from "../../runtime/template";
import { Menu, Seg, type MenuItem } from "../../components/ui";
import Island from "./Island";
import TeamNow from "./TeamNow";
import "../../styles/topbar.css";

type RailKid = { key: string; label: string; active: boolean; go: () => void };
type RailItem = { key: string; label: string; active: boolean; within: boolean; children: RailKid[] | null; go: () => void };
type Side = { top: RailItem[]; groups: { key: string; title: string; items: RailItem[] }[]; dash: RailItem[]; section: string; activeKey: string };
type Tab = { label: string; count: string; active: boolean; go: () => void };

const Check = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);
const Chev = ({ dir = "down" }: { dir?: "down" | "left" | "right" }) => (
  <svg width={dir === "down" ? 10 : 15} height={dir === "down" ? 10 : 15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={dir === "down" ? 3 : 2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={dir === "down" ? "m6 9 6 6 6-6" : dir === "left" ? "m15 6-6 6 6 6" : "m9 6 6 6-6 6"} />
  </svg>
);

const blank = <span style={{ width: 13, display: "inline-block" }} />;
const pick = (label: string, on: boolean, go: () => void): MenuItem => ({ label, icon: on ? <Check /> : blank, onSelect: go });

/* Back and forward through the pages you have visited this session.
   The rail's active key ("Records:files", "Approvals:approvals") names each stop. */
function useTrail(side: Side, goSettings: () => void) {
  const key = side?.activeKey || "";
  const stack = useRef<string[]>([]);
  const at = useRef(-1);
  const jumping = useRef<string | null>(null);
  const [, tick] = useState(0);

  useEffect(() => {
    if (!key) return;
    if (jumping.current === key) {
      jumping.current = null;
      tick((n) => n + 1);
      return;
    }
    if (stack.current[at.current] === key) return;
    stack.current = stack.current.slice(0, at.current + 1).concat(key).slice(-40);
    at.current = stack.current.length - 1;
    tick((n) => n + 1);
  }, [key]);

  const find = (k: string): (() => void) | null => {
    const base = k.split(":")[0];
    if (base === "Settings") return goSettings;
    const all = side.top.concat(side.dash);
    // A row of its own ("Dashboard:sales") or a nested tab ("Records:files") wins over the page it
    // belongs to; only then fall back to the page ("Dashboard:overview" is the Overview row).
    for (const it of all) {
      if (it.key === k) return it.go;
      const kid = it.children?.find((c) => c.key === k);
      if (kid) return kid.go;
    }
    return all.find((it) => !it.children && it.key === base)?.go || null;
  };
  const move = (d: number) => {
    const j = at.current + d;
    const k = stack.current[j];
    const go = k ? find(k) : null;
    if (!go) return;
    at.current = j;
    jumping.current = k;
    go();
  };
  const back = () => move(-1);
  const fwd = () => move(1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.("input, textarea, [contenteditable='true']");
      if (typing) return;
      if ((e.metaKey && e.key === "[") || (e.altKey && e.key === "ArrowLeft")) {
        e.preventDefault();
        back();
      } else if ((e.metaKey && e.key === "]") || (e.altKey && e.key === "ArrowRight")) {
        e.preventDefault();
        fwd();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return { back, fwd, canBack: at.current > 0, canFwd: at.current < stack.current.length - 1 };
}

/* Breadcrumbs that switch: the root jumps anywhere, the page swaps for a sibling,
   the last crumb swaps the tab (Records, Work, Agents). A dashboard is a page crumb,
   so it swaps for another dashboard. */
function Crumbs({ v }: { v: any }) {
  const side: Side = v.side;
  const crumbs: string[] = v.crumbs || [];
  if (!side || !crumbs.length) return null;
  const all = side.top.concat(side.dash);
  // The page crumb swaps for a sibling in its own rail group (Dashboards, Workspace), or the top rows.
  const owner = side.groups.find((g) => g.title === crumbs[0] && g.items.some((i) => i.label === crumbs[1]));
  const group = owner ? owner.items : side.top;
  const page = all.find((i) => i.label === crumbs[1]);
  const here = (i: RailItem) => i.active || i.within;

  const menus: (MenuItem[] | null)[] = crumbs.map((_, i) => {
    if (i === 0)
      return [
        ...side.top.map((it) => pick(it.label, here(it), it.go)),
        ...side.groups.flatMap((g) => ["divider" as const, ...g.items.map((it) => pick(it.label, here(it), it.go))]),
      ];
    if (i === 1) return page ? group.map((it) => pick(it.label, here(it), it.go)) : null;
    if (i === 2 && page?.children) return page.children.map((c) => pick(c.label, c.active, c.go));
    if (i === 2 && v.isDashboard) return (v.aspects || []).map((x: { label: string; active: boolean; pick: () => void }) => pick(x.label, x.active, x.pick));
    return null;
  });

  return (
    <nav key={crumbs.join("/")} className="crumbs tb-crumbs" aria-label="Breadcrumb">
      {crumbs.map((c, i) => {
        const last = i === crumbs.length - 1;
        const items = menus[i];
        const label: ReactNode = <span className={last ? "crumb is-here" : "crumb"}>{c}</span>;
        return (
          <span key={i} className="tb-crumb-wrap">
            {i > 0 && (
              <span className="crumb-sep" aria-hidden="true">
                /
              </span>
            )}
            {items ? (
              <Menu
                label={`Switch ${c}`}
                items={items}
                trigger={(open, toggle) => (
                  <button type="button" className={open ? "tb-crumb is-open" : "tb-crumb"} onClick={toggle} aria-haspopup="menu" aria-expanded={open}>
                    {label}
                    <span className="tb-crumb-chev">
                      <Chev />
                    </span>
                  </button>
                )}
              />
            ) : (
              label
            )}
          </span>
        );
      })}
    </nav>
  );
}

/* The top bar: back and forward, switchable breadcrumbs, the island, search, team
   and tools. Pages with their own sections (Activity, Settings) get a sliding
   segmented control on a second row, so the bar never has to squeeze them. */
export default function TopBar({ v }: { v: any }) {
  const trail = useTrail(v.side, v.goSettings);
  const tabs: Tab[] = v.contextNav || [];
  const activeTab = tabs.find((t) => t.active);

  return (
    <header className="topbar" data-bar={v.barOpen ? "open" : "shut"}>
      <div className="tb-row">
        <div className="tb-left">
          <div className="tb-hist" role="group" aria-label="History">
            <button type="button" className="tb-hbtn" onClick={trail.back} disabled={!trail.canBack} title="Back (⌘[)" aria-label="Back">
              <Chev dir="left" />
            </button>
            <button type="button" className="tb-hbtn" onClick={trail.fwd} disabled={!trail.canFwd} title="Forward (⌘])" aria-label="Forward">
              <Chev dir="right" />
            </button>
          </div>
          <Crumbs v={v} />
        </div>
        <div className="tb-mid">
          <Island v={v} />
        </div>
        <div className="tb-right">
          <button className="tb-search" onClick={v.openPalette} title={v.searchHint} aria-label={v.searchHint}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" style={{ flex: "none" }} aria-hidden="true">
              <path d="m21 21-4.3-4.3 M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0" />
            </svg>
            <span>{v.searchHint || "Search"}</span>
            <kbd>⌘K</kbd>
          </button>
          {v.barOpen && (
            <>
              <span className="tb-rule" aria-hidden="true" />
              <TeamNow v={v} />
              <button className="tb-btn" onClick={v.toggleTheme} title={v.themeLabel} aria-label={v.themeLabel}>
                <span style={{ position: "relative", width: 17, height: 17, flex: "none", display: "block" }}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={css(v.sunStyle)}>
                    <circle cx="12" cy="12" r="4.1" fill="none" stroke="currentColor" strokeWidth="1.7" />
                    <path d="M12 3.4v2.1 M12 18.5v2.1 M3.4 12h2.1 M18.5 12h2.1 M6.1 6.1l1.5 1.5 M16.4 16.4l1.5 1.5 M6.1 17.9l1.5-1.5 M16.4 7.6l1.5-1.5" />
                  </svg>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" style={css(v.moonStyle)}>
                    <path d="M20.4 14.8A8.6 8.6 0 0 1 9.2 3.6 8.7 8.7 0 1 0 20.4 14.8Z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                    <circle cx="16.9" cy="5.4" r="1" fill="none" stroke="currentColor" strokeWidth="1.3" opacity=".7" />
                    <circle cx="20.2" cy="9.2" r=".7" fill="currentColor" opacity=".4" />
                  </svg>
                </span>
              </button>
            </>
          )}
          <button className="tb-btn tb-barbtn" onClick={v.toggleBar} title={v.barLabel} aria-label={v.barLabel}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={css(v.barChevronStyle)}>
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
      {tabs.length > 0 && (
        <div className="tb-sub">
          <Seg
            label="Sections"
            value={activeTab ? activeTab.label : ""}
            onPick={(id) => tabs.find((t) => t.label === id)?.go()}
            items={tabs.map((t) => ({ id: t.label, label: t.label, count: t.count || undefined }))}
          />
        </div>
      )}
    </header>
  );
}
