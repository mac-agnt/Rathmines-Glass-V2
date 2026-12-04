import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Btn, Menu, type MenuItem } from "../../components/ui";
import { ICONS } from "../../logic/data";
import "../../styles/records.css";

type Props = { v: any };

/* Records. Ontology's layout is locked (RecordsOntology.tsx): on that tab this
   renders the same 26px spacer that has always sat above the graph, nothing
   more. Files and Contacts open with their own PageHead, so nothing renders
   here for them. The small pieces both of those pages share live below. */
export default function Records({ v }: Props) {
  if (!v.rec?.isOntology) return null;
  return <div style={{ padding: "0 22px 26px", animation: "pageIn .7s var(--ease) both" }} />;
}

/* ── glyphs ────────────────────────────────────────────────────────────── */

const ic = ICONS as Record<string, string>;
const PATHS: Record<string, string> = {
  plus: "M12 5v14 M5 12h14",
  list: "M9 6.5h10.5 M9 12h10.5 M9 17.5h10.5 M4.5 6.5h.01 M4.5 12h.01 M4.5 17.5h.01",
  grid: "M4.5 4.5h6.2v6.2H4.5Z M13.3 4.5h6.2v6.2h-6.2Z M4.5 13.3h6.2v6.2H4.5Z M13.3 13.3h6.2v6.2h-6.2Z",
  table: "M4.5 5.5h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Z M3.5 10h17 M3.5 14.2h17 M9.5 10v8.5",
  download: "M12 4v11 M7 10l5 5 5-5 M5 20h14",
  export: "M12 15V4 M7.5 8.5 12 4l4.5 4.5 M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14",
  tag: "M3.8 12.4V4.9a1.1 1.1 0 0 1 1.1-1.1h7.5l7.8 7.8a1.5 1.5 0 0 1 0 2.1l-6.4 6.4a1.5 1.5 0 0 1-2.1 0Z M8.3 8.3h.01",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.1 1.1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.1-1.1",
  move: "M4 7.2a1.8 1.8 0 0 1 1.8-1.8h3l1.8 2.2h7.6A1.8 1.8 0 0 1 20 9.4v8.4a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 17.8V7.2Z M9.5 13.6h5.5 M12.6 11.2l2.4 2.4-2.4 2.4",
  archive: "M4 5.5h16v4H4Z M5.5 9.5v8.9A1.6 1.6 0 0 0 7.1 20h9.8a1.6 1.6 0 0 0 1.6-1.6V9.5 M10 13.2h4",
  restore: "M4.5 12a7.5 7.5 0 1 0 2.2-5.3 M4.5 4.5v4h4",
  mail: "M4.5 6h15A1.5 1.5 0 0 1 21 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5v-9A1.5 1.5 0 0 1 4.5 6Z M3.5 7l8.5 6.2L20.5 7",
  close: "M6 6l12 12 M18 6 6 18",
  chev: "m6 9 6 6 6-6",
  chevR: "m9 6 6 6-6 6",
  check: "M20 6 9 17l-5-5",
  up: "M7 17 17 7 M8 7h9v9",
  search: "m21 21-4.3-4.3 M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0",
  doc: "M14 3.5v4.8h4.8 M7.2 3.5h6.9l4.9 4.9v10.3a1.8 1.8 0 0 1-1.8 1.8H7.2a1.8 1.8 0 0 1-1.8-1.8V5.3a1.8 1.8 0 0 1 1.8-1.8Z M9 12.5h6 M9 16h4",
  sheet: "M14 3.5v4.8h4.8 M7.2 3.5h6.9l4.9 4.9v10.3a1.8 1.8 0 0 1-1.8 1.8H7.2a1.8 1.8 0 0 1-1.8-1.8V5.3a1.8 1.8 0 0 1 1.8-1.8Z M8.5 12h7 M8.5 15.5h7 M12 10.5v7",
  folder: ic.files || "M5 7.2a1.8 1.8 0 0 1 1.8-1.8h3l1.8 2.2h5.6A1.8 1.8 0 0 1 19 9.4v7.4a1.8 1.8 0 0 1-1.8 1.8H6.8A1.8 1.8 0 0 1 5 16.8V7.2Z",
  person: ic.people || "M12 12.5a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2Z M5 20.2c.9-3.1 3.6-4.9 7-4.9s6.1 1.8 7 4.9",
  org: ic.orgs || "M4.5 20V6.4A1.4 1.4 0 0 1 5.9 5h6.2a1.4 1.4 0 0 1 1.4 1.4V20 M13.5 10.5h4.6A1.4 1.4 0 0 1 19.5 12v8 M3 20h18",
  location: ic.locations || "M12 21s6.5-5.6 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21Z",
  workflow: ic.autos || "M18.5 8.5A5 5 0 0 0 8.9 7.3 3.8 3.8 0 0 0 6 14.6",
  area: ic.dash || "M4.4 4.4h6v6h-6v-6Z M13.6 4.4h6v3.6h-6V4.4Z M13.6 11.6h6v8h-6v-8Z M4.4 14h6v5.6h-6V14Z",
  record: ic.records || "M6.4 3.6h7.4l4.2 4.2v12.6H6.4V3.6Z M13.4 3.8v4.2h4.2",
};

export function Glyph({ name, size = 15, sw = 1.8 }: { name: string; size?: number; sw?: number }) {
  return (
    <svg className="rc-glyph" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] || PATHS.doc} />
    </svg>
  );
}

/* ── toast: one line of confirmation with an optional undo ─────────────── */

export type Note = { id: number; text: string; action?: { label: string; run: () => void } };

export function Toast({ note, onDone }: { note: Note | null; onDone: () => void }) {
  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(onDone, 5200);
    return () => window.clearTimeout(t);
  }, [note?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!note) return null;
  // Portalled to the themed root: the page's entrance filter would trap a fixed element.
  return createPortal(
    <div key={note.id} className="rc-toast" role="status" aria-live="polite">
      <span>{note.text}</span>
      {note.action && (
        <button
          type="button"
          onClick={() => {
            note.action?.run();
            onDone();
          }}
        >
          {note.action.label}
        </button>
      )}
      <button type="button" className="rc-toast-x" aria-label="Dismiss" onClick={onDone}>
        <Glyph name="close" size={12} sw={2.4} />
      </button>
    </div>,
    document.querySelector("[data-theme]") || document.body,
  );
}

/* ── pick panel: folders, tags and records, opened from the actions menu ── */

export type PickOpt = { id: string; label: string; icon?: ReactNode; meta?: ReactNode; disabled?: boolean };

export function PickPanel({ title, sub, options, onPick, onClose, mode, placeholder, empty }: {
  title: string;
  sub?: ReactNode;
  options: PickOpt[];
  onPick: (id: string) => void;
  onClose: () => void;
  /** "filter": the field narrows the options. "create": the field adds a new value. */
  mode?: "filter" | "create";
  placeholder?: string;
  empty?: string;
}) {
  const [text, setText] = useState("");
  const q = text.trim().toLowerCase();
  const shown = mode === "filter" && q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  return (
    <div
      className="rc-pick"
      role="group"
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="rc-pick-head">
        <div>
          <b>{title}</b>
          {sub && <span>{sub}</span>}
        </div>
        <Btn variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </Btn>
      </div>
      <div className="rc-pick-opts">
        {shown.map((o) => (
          <button key={o.id} type="button" className="rc-pick-opt" disabled={o.disabled} onClick={() => onPick(o.id)}>
            {o.icon}
            {o.label}
            {o.meta !== undefined && <small>{o.meta}</small>}
          </button>
        ))}
        {shown.length === 0 && <span className="rc-pick-none">{empty || "Nothing matches that"}</span>}
      </div>
      {mode && (
        <form
          className="rc-pick-new"
          onSubmit={(e) => {
            e.preventDefault();
            const t = text.trim();
            if (!t) return;
            if (mode === "create") {
              onPick(t);
              setText("");
            } else if (shown.length === 1 && !shown[0].disabled) onPick(shown[0].id);
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder || title} autoFocus />
          {mode === "create" && (
            <Btn type="submit" size="sm" variant="primary" disabled={!text.trim()}>
              Add
            </Btn>
          )}
        </form>
      )}
    </div>
  );
}

/* ── bulk bar: "N selected | Actions" ──────────────────────────────────── */

export function BulkBar({ count, noun, items, onClear }: { count: number; noun: string; items: MenuItem[]; onClear: () => void }) {
  return (
    <div className="ui-bulk rc-bulk" role="group" aria-label={`${count} ${noun} selected`}>
      <span>{count} selected</span>
      <Menu
        label={`Actions for ${count} ${noun}`}
        items={items}
        trigger={(open, toggle) => (
          <Btn size="sm" onClick={toggle} aria-expanded={open} aria-haspopup="menu">
            Actions
            <Glyph name="chev" size={12} sw={2.2} />
          </Btn>
        )}
      />
      <Btn size="sm" className="rc-bulk-x" aria-label="Clear selection" title="Clear selection" onClick={onClear}>
        <Glyph name="close" size={11} sw={2.4} />
      </Btn>
    </div>
  );
}

/* ── filter menu: "Type: All" ──────────────────────────────────────────── */

export function FilterMenu({ name, value, options, onPick }: {
  name: string;
  value: string;
  options: { id: string; label: string; count?: number }[];
  onPick: (id: string) => void;
}) {
  const cur = options.find((o) => o.id === value);
  return (
    <Menu
      label={name + " filter"}
      items={options.map((o) => ({
        label: o.count !== undefined ? `${o.label} (${o.count})` : o.label,
        icon: o.id === value ? <Glyph name="check" size={13} sw={2.2} /> : <span />,
        onSelect: () => onPick(o.id),
      }))}
      trigger={(open, toggle) => (
        <Btn size="sm" on={value !== "all"} onClick={toggle} aria-expanded={open} aria-haspopup="menu">
          <span className="rc-fm-name">{name}:</span>
          {value === "all" || !cur ? "All" : cur.label}
          <Glyph name="chev" size={12} sw={2.2} />
        </Btn>
      )}
    />
  );
}
