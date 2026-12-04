import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Menu, type MenuItem } from "../components/ui";
import "../styles/shell.css";

export type RailChild = { key: string; label: string; count: string; active: boolean; go: () => void };
/** An "Add …" row: at the end of a group (Add dashboard) or of an item's tabs (Add record). */
export type RailAdd = { label: string; go: () => void };
export type RailItem = {
  key: string;
  label: string;
  d: string;
  /** a colour square in place of the glyph: dashboards wear their area colour */
  swatch?: string;
  count: string;
  live: boolean;
  active: boolean;
  within: boolean;
  children: RailChild[] | null;
  add?: RailAdd | null;
  go: () => void;
};
/** A titled section of the rail that folds: Dashboards, then Workspace. */
export type RailGroup = { key: string; title: string; items: RailItem[]; add?: RailAdd | null };
export type Side = {
  top: RailItem[];
  groups: RailGroup[];
  /** the first group's title, and every grouped item in rail order (other views look items up by key) */
  section: string;
  dash: RailItem[];
  activeKey: string;
  hover: (key: string, label: string, e: PointerEvent<HTMLElement>) => void;
  leave: (key: string) => void;
};

/* Offset of el inside root, summed through offsetParents so a row that is still
   sliding in (a transform) is measured where it will land, not where it is. */
function offsetIn(el: HTMLElement, root: HTMLElement) {
  let x = 0;
  let y = 0;
  let n: HTMLElement | null = el;
  while (n && n !== root) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

/* Small preferences that should survive a reload: pins and the folded group. */
function useStored<T>(key: string, init: T) {
  const [val, setVal] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : init;
    } catch {
      return init;
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(val));
    } catch {
      /* private mode or blocked storage: keep it for the session only */
    }
  }, [key, val]);
  return [val, setVal] as const;
}

const Chevron = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m9 6 6 6-6 6" />
  </svg>
);
const PinGlyph = ({ off }: { off?: boolean }) => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {off ? <path d="M6 6l12 12 M18 6 6 18" /> : <path d="M9 4h6l-1 5 4 4H6l4-4-1-5Z M12 13v7" />}
  </svg>
);
const Plus = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14 M5 12h14" />
  </svg>
);
const AddGlyph = () => (
  <svg className="sn-add-glyph" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
    <path d="M12 7v10 M7 12h10" />
  </svg>
);
const Lens = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="m21 21-4.3-4.3 M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0" />
  </svg>
);

type Pin = { key: string; label: string; sub: string; d: string; swatch?: string; count: string; active: boolean; go: () => void };

/* The side rail.
   - Top: a New menu (create anything) and search. They stay put; the list under them scrolls,
     so the signed-in card below the rail never leaves the screen.
   - Home and Briefing, then anything you have pinned.
   - The groups: Dashboards (Overview and one per area, then Add dashboard) and Workspace
     (Agents, Approvals, Records, Work, Activity). Each folds down to just the page you are on.
   Records, Work and Agents nest their tabs; the group you are in opens by itself.
   Hover any row for its pin. One highlight slides to whatever is active. */
export default function SideNav({ side, open, create, onSearch }: { side: Side; open: boolean; create: MenuItem[]; onSearch: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  const [groups, setGroups] = useState<Record<string, boolean>>({});
  const [pins, setPins] = useStored<string[]>("pulse.rail.pins", []);
  const [folds, setFolds] = useStored<Record<string, boolean>>("pulse.rail.folds", {});
  // The list scrolls inside the rail. Whichever end has more to show gets a fade.
  const topEdge = useRef<HTMLSpanElement>(null);
  const endEdge = useRef<HTMLSpanElement>(null);
  const [edge, setEdge] = useState({ top: true, end: true });

  useEffect(() => {
    const root = box.current;
    const a = topEdge.current;
    const b = endEdge.current;
    if (!root || !a || !b) return;
    const io = new IntersectionObserver(
      (entries) =>
        setEdge((cur) => {
          let next = cur;
          for (const e of entries) {
            const k = e.target === a ? "top" : "end";
            if (next[k] !== e.isIntersecting) next = { ...next, [k]: e.isIntersecting };
          }
          return next;
        }),
      { root },
    );
    io.observe(a);
    io.observe(b);
    return () => io.disconnect();
  }, []);

  const inside = side.top.concat(side.dash).find((i) => i.within)?.key;
  useEffect(() => {
    if (inside) setGroups((g) => (g[inside] ? g : { ...g, [inside]: true }));
  }, [inside]);

  const expanded = (it: RailItem) => open && !!it.children && (groups[it.key] ?? it.within);
  const toggle = (it: RailItem) => setGroups((g) => ({ ...g, [it.key]: !expanded(it) }));
  const isPinned = (key: string) => pins.includes(key);
  const flipPin = (key: string) => setPins((p) => (p.includes(key) ? p.filter((k) => k !== key) : p.concat(key)));

  const all = side.top.concat(side.dash);
  const resolved: Pin[] = pins
    .map((k): Pin | null => {
      for (const it of all) {
        if (it.key === k) return { key: k, label: it.label, sub: "", d: it.d, swatch: it.swatch, count: it.count, active: it.active || it.within, go: it.go };
        const kid = it.children?.find((c) => c.key === k);
        if (kid) return { key: k, label: kid.label, sub: it.label, d: it.d, count: kid.count, active: kid.active, go: kid.go };
      }
      return null;
    })
    .filter((x): x is Pin => !!x);

  // Folded, a group still shows the page you are on, so you never lose your place.
  const shownIn = (g: RailGroup) => (folds[g.key] && open ? g.items.filter((it) => it.active || it.within) : g.items);

  useLayoutEffect(() => {
    const root = box.current;
    const t = thumb.current;
    if (!root || !t) return;
    const place = () => {
      const el = root.querySelector<HTMLElement>('[data-on="1"]') || root.querySelector<HTMLElement>('[data-pin-on="1"]');
      if (!el) {
        t.style.opacity = "0";
        return;
      }
      const { x, y } = offsetIn(el, root);
      const first = !placed.current;
      if (first) t.style.transition = "none";
      t.style.transform = `translate(${x}px, ${y}px)`;
      t.style.width = el.offsetWidth + "px";
      t.style.height = el.offsetHeight + "px";
      t.style.opacity = "1";
      // A crumb, a pin or a shortcut can land on a row the list has scrolled away: bring it back.
      const above = y - root.scrollTop < 8;
      const below = y + el.offsetHeight - root.scrollTop > root.clientHeight - 8;
      if (above || below) {
        const calm = first || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        root.scrollTo({ top: above ? Math.max(0, y - 8) : y + el.offsetHeight - root.clientHeight + 8, behavior: calm ? "auto" : "smooth" });
      }
      if (first) {
        void t.offsetWidth;
        t.style.transition = "";
        placed.current = true;
      }
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(root);
    return () => ro.disconnect();
  }, [side.activeKey, open, groups, pins.length, folds]);

  const pinBtn = (key: string, label: string) =>
    open && (
      <span
        className={isPinned(key) ? "sn-pin is-pinned" : "sn-pin"}
        role="button"
        tabIndex={-1}
        title={isPinned(key) ? `Unpin ${label}` : `Pin ${label}`}
        aria-label={isPinned(key) ? `Unpin ${label}` : `Pin ${label}`}
        onClick={(e) => {
          e.stopPropagation();
          flipPin(key);
        }}
      >
        <PinGlyph />
      </span>
    );

  const row = (it: RailItem, i: number) => {
    const exp = expanded(it);
    const kidOn = !!it.children?.some((c) => c.active);
    // The parent carries the highlight while its active tab is folded away.
    const on = it.active || (it.within && !(exp && kidOn));
    return (
      <Fragment key={it.key}>
        <button
          type="button"
          className="sn-row"
          data-on={on ? "1" : undefined}
          data-in={it.within ? "1" : undefined}
          aria-current={on ? "page" : undefined}
          aria-expanded={it.children && open ? exp : undefined}
          aria-label={open ? undefined : it.label}
          style={{ "--i": i } as CSSProperties}
          onClick={() => (it.children && it.within && open ? toggle(it) : it.go())}
          onPointerEnter={(e) => {
            if (!open) side.hover(it.key, it.label, e);
          }}
          onPointerLeave={() => {
            if (!open) side.leave(it.key);
          }}
        >
          <span className="sn-icon">
            {it.swatch ? (
              <span className="sn-swatch" style={{ background: it.swatch }} aria-hidden="true" />
            ) : (
              <svg className="sn-glyph" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={it.d} />
              </svg>
            )}
            {!open && (it.count || it.live) && <span className="sn-pip" />}
          </span>
          {open && <span className="sn-label">{it.label}</span>}
          {open && it.live && <span className="sn-live" title="Live" />}
          {open && it.count && <span className="sn-count">{it.count}</span>}
          {!it.children && pinBtn(it.key, it.label)}
          {open && it.children && (
            <span
              className="sn-chev"
              role="presentation"
              onClick={(e) => {
                e.stopPropagation();
                toggle(it);
              }}
            >
              <Chevron />
            </span>
          )}
        </button>
        {exp && it.children && (
          <div className="sn-kids" role="group" aria-label={it.label}>
            {it.children.map((c, j) => (
              <button
                key={c.key}
                type="button"
                className="sn-kid"
                data-on={c.active ? "1" : undefined}
                aria-current={c.active ? "page" : undefined}
                style={{ "--j": j } as CSSProperties}
                onClick={c.go}
              >
                <span className="sn-label">{c.label}</span>
                {c.count && <span className="sn-count">{c.count}</span>}
                {pinBtn(c.key, c.label)}
              </button>
            ))}
            {it.add && (
              <button type="button" className="sn-kid sn-add" style={{ "--j": it.children.length } as CSSProperties} onClick={it.add.go}>
                <AddGlyph />
                <span className="sn-label">{it.add.label}</span>
              </button>
            )}
          </div>
        )}
      </Fragment>
    );
  };

  return (
    <div className={open ? "sn" : "sn is-shut"}>
      <div className="sn-tools">
        <Menu
          label="Create"
          items={create}
          trigger={(isOpen, flip) => (
            <button type="button" className={isOpen ? "sn-new is-open" : "sn-new"} onClick={flip} aria-haspopup="menu" aria-expanded={isOpen} title="Create something new">
              <Plus />
              {open && <span>New</span>}
            </button>
          )}
        />
        {open && (
          <button type="button" className="sn-find" onClick={onSearch} title="Search everything (⌘K)" aria-label="Search everything">
            <Lens />
            <kbd>⌘K</kbd>
          </button>
        )}
      </div>

      <div ref={box} className={"sn-list" + (edge.top ? "" : " is-scrolled") + (edge.end ? "" : " has-more")}>
        <span ref={thumb} className="sn-thumb" aria-hidden="true" />
        <span ref={topEdge} className="sn-edge" aria-hidden="true" />
        {side.top.map((it, i) => row(it, i))}

        {open && resolved.length > 0 && (
          <>
            <div className="sn-section is-static">Pinned</div>
            {resolved.map((p, i) => (
              <button
                key={"pin:" + p.key}
                type="button"
                className="sn-row sn-pinned"
                data-pin-on={p.active ? "1" : undefined}
                style={{ "--i": i } as CSSProperties}
                onClick={p.go}
              >
                <span className="sn-icon">
                  {p.swatch ? (
                    <span className="sn-swatch" style={{ background: p.swatch }} aria-hidden="true" />
                  ) : (
                    <svg className="sn-glyph" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d={p.d} />
                    </svg>
                  )}
                </span>
                <span className="sn-label">
                  {p.label}
                  {p.sub && <small>{p.sub}</small>}
                </span>
                {p.count && <span className="sn-count">{p.count}</span>}
                <span
                  className="sn-pin is-pinned is-unpin"
                  role="button"
                  tabIndex={-1}
                  title={`Unpin ${p.label}`}
                  aria-label={`Unpin ${p.label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    flipPin(p.key);
                  }}
                >
                  <PinGlyph off />
                </span>
              </button>
            ))}
          </>
        )}

        {side.groups.map((g, gi) => {
          const folded = !!folds[g.key];
          const before = side.top.length + side.groups.slice(0, gi).reduce((t, x) => t + x.items.length, 0);
          return (
            <Fragment key={g.key}>
              {open ? (
                <button type="button" className="sn-section" onClick={() => setFolds((f) => ({ ...f, [g.key]: !folded }))} aria-expanded={!folded} title={folded ? "Show the whole group" : "Fold the group"}>
                  <span>{g.title}</span>
                  <span className={folded ? "sn-section-chev" : "sn-section-chev is-open"}>
                    <Chevron />
                  </span>
                </button>
              ) : (
                <div className="sn-rule" />
              )}
              {shownIn(g).map((it, i) => row(it, before + i))}
              {open && !folded && g.add && (
                <button type="button" className="sn-row sn-add" style={{ "--i": before + g.items.length } as CSSProperties} onClick={g.add.go}>
                  <span className="sn-icon">
                    <AddGlyph />
                  </span>
                  <span className="sn-label">{g.add.label}</span>
                </button>
              )}
            </Fragment>
          );
        })}
        <span ref={endEdge} className="sn-edge" aria-hidden="true" />
      </div>
    </div>
  );
}
