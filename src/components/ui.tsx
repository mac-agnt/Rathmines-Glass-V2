import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import "../styles/ui.css";

/* Shared building blocks for every Pulse page. Look and motion live in
   styles/ui.css; colours come from the theme tokens in styles/pulse.css.
   docs/superpowers/specs/2026-12-01-premium-ui-design.md says when to use what. */

const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

/* ── page head ─────────────────────────────────────────────────────────── */

export function PageHead({ title, sub, actions, children }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="ui-head">
      <div className="ui-head-row">
        <div className="ui-head-text">
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {actions && <div className="ui-head-actions">{actions}</div>}
      </div>
      {children && <div className="ui-head-controls">{children}</div>}
    </header>
  );
}

export function SectionHead({ title, meta, actions }: { title: ReactNode; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="ui-sec">
      <h2>{title}</h2>
      {meta && <span className="ui-sec-meta">{meta}</span>}
      {actions && <div className="ui-sec-actions">{actions}</div>}
    </div>
  );
}

export function Card({ title, meta, actions, children, className, style, pad = true }: {
  title?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  pad?: boolean;
}) {
  return (
    <section className={cls("ui-card", !pad && "is-flush", className)} style={style}>
      {(title || actions) && (
        <div className="ui-card-head">
          <div>
            {title && <h3>{title}</h3>}
            {meta && <p>{meta}</p>}
          </div>
          {actions && <div className="ui-card-actions">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/* ── buttons ───────────────────────────────────────────────────────────── */

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "solid" | "ghost" | "dashed" | "danger";
  size?: "sm" | "md";
  icon?: ReactNode;
  on?: boolean;
};

export function Btn({ variant = "secondary", size = "md", icon, on, className, children, type = "button", ...rest }: BtnProps) {
  return (
    <button type={type} className={cls("ui-btn", "is-" + variant, size === "sm" && "is-sm", on && "is-on", className)} {...rest}>
      {icon}
      {children}
    </button>
  );
}

export function IconBtn({ label, className, children, type = "button", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type={type} className={cls("ui-icon-btn", className)} aria-label={label} title={label} {...rest}>
      {children}
    </button>
  );
}

/* ── segmented control: one thumb slides to the pressed option ─────────── */

export type SegItem = { id: string; label: ReactNode; color?: string; count?: ReactNode };

export function Seg({ items, value, onPick, size = "md", label }: { items: SegItem[]; value: string; onPick: (id: string) => void; size?: "sm" | "md"; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  useLayoutEffect(() => {
    const root = box.current;
    const t = thumb.current;
    if (!root || !t) return;
    const place = () => {
      const on = root.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!on) {
        t.style.opacity = "0";
        return;
      }
      if (!placed.current) t.style.transition = "none";
      t.style.width = on.offsetWidth + "px";
      t.style.transform = `translateX(${on.offsetLeft}px)`;
      t.style.opacity = "1";
      if (!placed.current) {
        void t.offsetWidth;
        t.style.transition = "";
        placed.current = true;
      }
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(root);
    return () => ro.disconnect();
  }, [value, items.length]);
  return (
    <div ref={box} className={cls("ui-seg", size === "sm" && "is-sm")} role="group" aria-label={label}>
      <span ref={thumb} className="ui-seg-thumb" aria-hidden="true" />
      {items.map((it) => (
        <button key={it.id} type="button" aria-pressed={it.id === value} onClick={() => onPick(it.id)}>
          {it.color && <i className="ui-seg-sq" style={{ background: it.id === value ? it.color : undefined }} />}
          {it.label}
          {it.count !== undefined && it.count !== "" && <span className="ui-seg-count">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ── underline tabs ────────────────────────────────────────────────────── */

export function Tabs({ items, value, onPick, label }: { items: SegItem[]; value: string; onPick: (id: string) => void; label: string }) {
  return (
    <div className="ui-tabs" role="tablist" aria-label={label}>
      {items.map((it) => (
        <button key={it.id} type="button" role="tab" aria-selected={it.id === value} onClick={() => onPick(it.id)}>
          {it.label}
          {it.count !== undefined && it.count !== "" && <span className="ui-tabs-count">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ── chips, avatars, checks ────────────────────────────────────────────── */

export type Tone = "neutral" | "ok" | "warn" | "bad" | "accent" | "info";

export function Chip({ tone = "neutral", dot, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cls("ui-chip", "is-" + tone, className)}>
      {dot && <i className="ui-chip-dot" />}
      {children}
    </span>
  );
}

const HUES = ["#9fd6f0", "#e6c78a", "#c8b4f0", "#7fd8a4", "#e2a08c", "#f0c04b", "#a8c7ff", "#f2a7c3"];
export const hueOf = (s: string) => HUES[[...s].reduce((t, c) => t + c.charCodeAt(0), 0) % HUES.length];
export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

export function Avatar({ name, color, size = 28, src }: { name: string; color?: string; size?: number; src?: string }) {
  return (
    <span className="ui-av" style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.36)), background: src ? undefined : color || hueOf(name) }} title={name}>
      {src ? <img src={src} alt="" /> : initialsOf(name)}
    </span>
  );
}

export function AvatarStack({ names, max = 4, size = 24 }: { names: string[]; max?: number; size?: number }) {
  const shown = names.slice(0, max);
  return (
    <span className="ui-av-stack">
      {shown.map((n) => (
        <Avatar key={n} name={n} size={size} />
      ))}
      {names.length > max && (
        <span className="ui-av ui-av-more" style={{ width: size, height: size }}>
          +{names.length - max}
        </span>
      )}
    </span>
  );
}

export function Check({ checked, mixed, onChange, label }: { checked: boolean; mixed?: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={mixed ? "mixed" : checked}
      aria-label={label}
      className={cls("ui-check", (checked || mixed) && "is-on")}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
    >
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={mixed ? "M6 12h12" : "m5 12.5 4.5 4.5L19 7.5"} />
      </svg>
    </button>
  );
}

export const Kbd = ({ children }: { children: ReactNode }) => <kbd className="ui-kbd">{children}</kbd>;

/* ── menu: anchored popover with optional shortcut hints ───────────────── */

export type MenuItem = { label: string; icon?: ReactNode; kbd?: string; danger?: boolean; onSelect: () => void } | "divider";

export function Menu({ trigger, items, align = "start", label }: { trigger: (open: boolean, toggle: () => void) => ReactNode; items: MenuItem[]; align?: "start" | "end"; label: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setOpen(false);
      const hit = items.find((it) => it !== "divider" && it.kbd && it.kbd.toLowerCase() === e.key.toLowerCase());
      if (hit && hit !== "divider") {
        e.preventDefault();
        setOpen(false);
        hit.onSelect();
      }
    };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", key);
    };
  }, [open, items]);
  return (
    <div ref={box} className="ui-menu-wrap">
      {trigger(open, () => setOpen((o) => !o))}
      {open && (
        <div className={cls("ui-menu", align === "end" && "is-end")} role="menu" aria-label={label}>
          {items.map((it, i) =>
            it === "divider" ? (
              <div key={"d" + i} className="ui-menu-rule" />
            ) : (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                className={cls("ui-menu-item", it.danger && "is-danger")}
                style={{ "--i": i } as CSSProperties}
                onClick={() => {
                  setOpen(false);
                  it.onSelect();
                }}
              >
                {it.icon && <span className="ui-menu-icon">{it.icon}</span>}
                <span className="ui-menu-label">{it.label}</span>
                {it.kbd && <Kbd>{it.kbd}</Kbd>}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

/* ── drawer: slides in from the right over a scrim ─────────────────────── */

export function Drawer({ open, onClose, title, sub, actions, width = 560, children }: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  width?: number;
  children: ReactNode;
}) {
  const [leaving, setLeaving] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const shut = useRef(() => {});
  shut.current = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => {
      setLeaving(false);
      closeRef.current();
    }, 210);
  };
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") shut.current();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);
  if (!open) return null;
  // Portalled to the themed root: page entrance animations would otherwise trap a fixed sheet.
  return createPortal(
    <div className={cls("ui-drawer", leaving && "is-leaving")} role="dialog" aria-modal="true">
      <div className="ui-scrim" onClick={() => shut.current()} />
      <aside className="ui-sheet" style={{ width: `min(${width}px, calc(calc(100 * var(--avw)) - 24px))` }}>
        <header className="ui-sheet-head">
          <div>
            <h2>{title}</h2>
            {sub && <p>{sub}</p>}
          </div>
          <div className="ui-sheet-actions">
            {actions}
            <IconBtn label="Close" onClick={() => shut.current()}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12 M18 6 6 18" />
              </svg>
            </IconBtn>
          </div>
        </header>
        <div className="ui-sheet-body">{children}</div>
      </aside>
    </div>,
    document.querySelector("[data-theme]") || document.body,
  );
}

/* ── empty state ───────────────────────────────────────────────────────── */

export function Empty({ icon, title, sub, action }: { icon?: ReactNode; title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="ui-empty">
      {icon && <span className="ui-empty-icon">{icon}</span>}
      <b>{title}</b>
      {sub && <p>{sub}</p>}
      {action}
    </div>
  );
}

/* ── search field ──────────────────────────────────────────────────────── */

export function SearchField({ value, onChange, placeholder, onKeyDown, autoFocus }: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  onKeyDown?: (e: ReactKeyboardEvent<HTMLInputElement>) => void;
  autoFocus?: boolean;
}) {
  return (
    <label className="ui-field">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="m21 21-4.3-4.3 M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0" />
      </svg>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} onKeyDown={onKeyDown} autoFocus={autoFocus} />
    </label>
  );
}

/* ── stat: a big number with its label ─────────────────────────────────── */

export function Stat({ label, value, note, tone }: { label: ReactNode; value: ReactNode; note?: ReactNode; tone?: Tone }) {
  return (
    <div className={cls("ui-stat", tone && "is-" + tone)}>
      <span className="ui-stat-label">{label}</span>
      <b className="ui-stat-value">{value}</b>
      {note && <span className="ui-stat-note">{note}</span>}
    </div>
  );
}
