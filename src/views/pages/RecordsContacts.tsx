import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Avatar, AvatarStack, Btn, Card, Check, Chip, Empty, PageHead, SearchField, SectionHead, Seg, hueOf, initialsOf, type MenuItem, type Tone } from "../../components/ui";
import { usePersist } from "../../components/usePersist";
import { AI_EVENTS, CONTACTS, DATA_EVENTS, ORGS, PEOPLE, PEOPLE_EVENTS } from "../../logic/data";
import { BulkBar, Glyph, PickPanel, Toast, type Note } from "./Records";
import "../../styles/records.css";

type Props = { v: any };
type Person = { name: string; role: string; email: string; org: string; tag: string; color: string };
/** Frontend-only changes, kept for the session (usePersist). */
type Edits = { archived: Record<string, boolean>; tags: Record<string, string[]> };
type Last = { kind: "archive" | "restore"; n: number; view: string };

const ALL: Person[] = (CONTACTS as unknown as string[][]).map((c) => ({ name: c[0], role: c[1], email: c[2], org: c[3], tag: c[4], color: c[5] }));
const EVENTS = ([] as string[][]).concat(DATA_EVENTS as unknown as string[][], PEOPLE_EVENTS as unknown as string[][], AI_EVENTS as unknown as string[][]);
const ROSTER = PEOPLE as unknown as string[][];
const ORG_ROWS = ORGS as unknown as string[][];
const TONE: Record<string, Tone> = { staff: "accent", watch: "warn", "on stop": "bad" };
const TINT: Record<string, string> = { staff: "var(--accent)", customer: "var(--ink)", supplier: "var(--dim)", watch: "var(--warn)", "on stop": "var(--bad)" };
const ATTENTION = ["on stop", "watch"];
const NO_EDITS: Edits = { archived: {}, tags: {} };

const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
const uniq = <T,>(xs: T[]) => Array.from(new Set(xs));
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const sentence = (s: string) => {
  const t = String(s || "").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const tagLabel = (t: string) => (t === t.toLowerCase() ? sentence(t) : t);
const sameOrg = (a: string, b: string) => !!a && !!b && (a.includes(b) || b.includes(a));
/** Activity on a contact: events by them, or about their organisation (staff by name only). */
const touches = (p: Person) => EVENTS.filter((e) => e[2] === p.name || (p.tag !== "staff" && sameOrg(e[3] || "", p.org)));
const orgRow = (p: Person) => ORG_ROWS.find((o) => sameOrg(o[0], p.org));
const euros = (s: string | undefined) => Number(String(s || "").replace(/[^\d.]/g, "")) || 0;
/* New people or organisations that came in through the event streams. */
const NEW_EVENTS = EVENTS.filter((e) => /\bnew\b/i.test(e[0] || "") && !!e[3] && !/^\d/.test(e[3]));
const NEW_NAMES = uniq(NEW_EVENTS.map((e) => e[3]));

function download(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const csv = (rows: string[][]) => rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Packs circles into a w × h box: a golden-angle spiral, then a few hundred
    rounds of pushing overlaps apart while a soft pull keeps the cluster central. */
function pack(rs: number[], w: number, h: number, gap = 3) {
  const order = rs.map((_, i) => i).sort((a, b) => rs[b] - rs[a]);
  const unit = rs[order[0]] || 10;
  const pts = rs.map(() => ({ x: w / 2, y: h / 2 }));
  order.forEach((idx, k) => {
    const a = k * 2.39996;
    const d = unit * 0.9 * Math.sqrt(k);
    pts[idx] = { x: w / 2 + Math.cos(a) * d * 1.5, y: h / 2 + Math.sin(a) * d * 0.7 };
  });
  for (let it = 0; it < 260; it++) {
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const dx = pts[j].x - pts[i].x;
        const dy = pts[j].y - pts[i].y;
        const d = Math.hypot(dx, dy) || 0.001;
        const min = rs[i] + rs[j] + gap;
        if (d < min) {
          const m = (min - d) / 2;
          pts[i].x -= (dx / d) * m;
          pts[i].y -= (dy / d) * m;
          pts[j].x += (dx / d) * m;
          pts[j].y += (dy / d) * m;
        }
      }
    for (let i = 0; i < rs.length; i++) {
      pts[i].x += (w / 2 - pts[i].x) * 0.012;
      pts[i].y += (h / 2 - pts[i].y) * 0.04;
      pts[i].x = Math.min(w - rs[i], Math.max(rs[i], pts[i].x));
      pts[i].y = Math.min(h - rs[i], Math.max(rs[i], pts[i].y));
    }
  }
  return pts;
}

/* The playful bit of the feature card: one bubble per active contact, sized by
   how much happened on their record. They drift, shy away from the cursor and
   can be thrown about; a spring brings each one home. Still under reduced motion. */
function BubbleCluster({ people }: { people: { name: string; color?: string; weight: number }[] }) {
  const box = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLSpanElement | null)[]>([]);
  const key = people.map((p) => p.name + ":" + p.weight).join("|");
  useLayoutEffect(() => {
    const root = box.current;
    if (!root || !people.length) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const base = people.map((p) => 15 + 5 * Math.min(4, Math.max(1, p.weight)));
    const st = people.map((_, i) => ({ x: 0, y: 0, vx: 0, vy: 0, ph: i * 1.9 }));
    let W = 0;
    let H = 0;
    let rs = base.slice();
    let homes: { x: number; y: number }[] = [];
    const size = () => {
      W = root.clientWidth;
      H = root.clientHeight;
      const area = base.reduce((s, r) => s + Math.PI * r * r, 0);
      const k = Math.min(1.25, Math.sqrt((W * H * 0.42) / area));
      rs = base.map((r) => r * k);
      homes = pack(rs, W, H, 3);
      els.current.forEach((el, i) => {
        if (!el) return;
        const d = Math.round(rs[i] * 2);
        el.style.width = d + "px";
        el.style.height = d + "px";
        el.style.fontSize = Math.max(9, Math.round(rs[i] * 0.6)) + "px";
      });
    };
    const paint = () =>
      els.current.forEach((el, i) => {
        if (el && st[i]) el.style.transform = `translate3d(${(st[i].x - rs[i]).toFixed(1)}px,${(st[i].y - rs[i]).toFixed(1)}px,0)`;
      });
    const settle = () => {
      st.forEach((s, i) => {
        s.x = homes[i].x;
        s.y = homes[i].y;
        s.vx = 0;
        s.vy = 0;
      });
      paint();
    };
    size();
    settle();
    const ro = new ResizeObserver(() => {
      if (root.clientWidth === W && root.clientHeight === H) return;
      size();
      settle();
    });
    ro.observe(root);
    if (reduce) return () => ro.disconnect();

    let ptr: { x: number; y: number } | null = null;
    let drag = -1;
    let offX = 0;
    let offY = 0;
    let lastT = 0;
    let fvx = 0;
    let fvy = 0;
    const local = (e: PointerEvent) => {
      const r = root.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onMove = (e: PointerEvent) => {
      const p = local(e);
      ptr = p;
      if (drag < 0) return;
      const s = st[drag];
      const now = performance.now();
      const nx = Math.min(W - rs[drag] * 0.5, Math.max(rs[drag] * 0.5, p.x - offX));
      const ny = Math.min(H - rs[drag] * 0.5, Math.max(rs[drag] * 0.5, p.y - offY));
      const dtm = Math.max(8, now - lastT);
      fvx = ((nx - s.x) / dtm) * 16;
      fvy = ((ny - s.y) / dtm) * 16;
      s.x = nx;
      s.y = ny;
      lastT = now;
    };
    const onLeave = () => {
      if (drag < 0) ptr = null;
    };
    const onDown = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
      if (!t) return;
      const i = Number(t.dataset.i);
      const p = local(e);
      drag = i;
      offX = p.x - st[i].x;
      offY = p.y - st[i].y;
      lastT = performance.now();
      fvx = 0;
      fvy = 0;
      t.classList.add("is-drag");
      try {
        root.setPointerCapture(e.pointerId);
      } catch {
        /* capture is a nicety */
      }
      e.preventDefault();
    };
    const onUp = (e: PointerEvent) => {
      if (drag < 0) return;
      st[drag].vx = Math.max(-18, Math.min(18, fvx));
      st[drag].vy = Math.max(-18, Math.min(18, fvy));
      els.current[drag]?.classList.remove("is-drag");
      drag = -1;
      if (e.pointerType !== "mouse") ptr = null;
    };
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerleave", onLeave);
    root.addEventListener("pointerdown", onDown);
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onUp);

    let raf = 0;
    let running = false;
    let seen = false;
    let prev = 0;
    const tick = (t: number) => {
      const dt = Math.min(2.2, Math.max(0.2, (t - prev) / 16.67));
      prev = t;
      const damp = Math.pow(0.87, dt);
      for (let i = 0; i < st.length; i++) {
        if (i === drag) continue;
        const s = st[i];
        const hx = homes[i].x + Math.sin(t / 1900 + s.ph) * 4.5;
        const hy = homes[i].y + Math.cos(t / 2300 + s.ph * 1.31) * 3.5;
        let ax = (hx - s.x) * 0.016;
        let ay = (hy - s.y) * 0.016;
        if (ptr) {
          const dx = s.x - ptr.x;
          const dy = s.y - ptr.y;
          const d = Math.hypot(dx, dy) || 0.001;
          const R = rs[i] + 36;
          if (d < R) {
            const f = ((R - d) / R) * 1.3;
            ax += (dx / d) * f;
            ay += (dy / d) * f;
          }
        }
        s.vx = (s.vx + ax * dt) * damp;
        s.vy = (s.vy + ay * dt) * damp;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.x = Math.min(W - rs[i] * 0.7, Math.max(rs[i] * 0.7, s.x));
        s.y = Math.min(H - rs[i] * 0.7, Math.max(rs[i] * 0.7, s.y));
      }
      for (let i = 0; i < st.length; i++)
        for (let j = i + 1; j < st.length; j++) {
          const a = st[i];
          const b = st[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.001;
          const min = rs[i] + rs[j] + 2;
          if (d < min) {
            const m = min - d;
            const wa = j === drag ? 1 : i === drag ? 0 : 0.5;
            a.x -= (dx / d) * m * wa;
            a.y -= (dy / d) * m * wa;
            b.x += (dx / d) * m * (1 - wa);
            b.y += (dy / d) * m * (1 - wa);
          }
        }
      paint();
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      if (running || !seen || document.hidden) return;
      running = true;
      prev = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };
    // Only animate while the card is on screen and the tab is visible.
    const io = new IntersectionObserver(([en]) => {
      seen = en.isIntersecting;
      if (seen) start();
      else stop();
    });
    io.observe(root);
    const vis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", vis);
    return () => {
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", vis);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("pointerup", onUp);
      root.removeEventListener("pointercancel", onUp);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={box} className="rc-bubbles" role="img" aria-label={`${people.length} active contacts: ${people.map((p) => p.name).join(", ")}`}>
      {people.map((p, i) => (
        <span
          key={p.name}
          ref={(el) => {
            els.current[i] = el;
          }}
          data-i={i}
          className="ui-av rc-bubble"
          style={{ background: p.color || hueOf(p.name) }}
          title={p.name}
          aria-hidden="true"
        >
          {initialsOf(p.name)}
        </span>
      ))}
    </div>
  );
}

/* Circles sized by how many contacts carry each type. */
function TypeBubbles({ types, on, hot, setHot, onPick }: {
  types: { id: string; label: string; n: number; color: string }[];
  on: string;
  hot: string;
  setHot: (id: string) => void;
  onPick: (id: string) => void;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const H = 118;
  const max = Math.max(1, ...types.map((t) => t.n));
  const base = types.map((t) => 13 + 25 * Math.sqrt(t.n / max));
  const area = base.reduce((s, r) => s + Math.PI * r * r, 0) || 1;
  const k = w ? Math.min(1.2, Math.sqrt((w * H * 0.5) / area)) : 1;
  const rs = base.map((r) => r * k);
  const key = types.map((t) => t.id + t.n).join("|");
  const pts = useMemo(() => (w ? pack(rs, w, H, 4) : []), [w, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} className="rc-types">
      {w > 0 &&
        pts.length === types.length &&
        types.map((t, i) => (
          <button
            key={t.id}
            type="button"
            className={cx("rc-type", hot === t.id && "is-hot", on === t.id && "is-on")}
            style={{ "--tc": t.color, width: rs[i] * 2, height: rs[i] * 2, left: pts[i].x - rs[i], top: pts[i].y - rs[i], animationDelay: i * 70 + "ms" } as CSSProperties}
            aria-pressed={on === t.id}
            aria-label={`${t.label}: ${t.n}`}
            title={`${t.label}: ${t.n}`}
            onMouseEnter={() => setHot(t.id)}
            onMouseLeave={() => setHot("")}
            onClick={() => onPick(t.id)}
          >
            <b>{t.n}</b>
            {rs[i] >= 28 && <small>{t.label}</small>}
          </button>
        ))}
    </div>
  );
}

function TagChip({ tag }: { tag: string }) {
  const tone = TONE[tag] || "neutral";
  return (
    <Chip tone={tone} dot={tone === "warn" || tone === "bad"}>
      {tagLabel(tag)}
    </Chip>
  );
}

/* Records › Contacts. An overview row (who is active, the mix by type, who is
   new, who needs attention), then every contact as a table or as cards. Search
   and opening a contact go through v (PulseLogic); tags and archiving are
   frontend only and last for the session. */
export default function RecordsContacts({ v }: Props) {
  const rec = v.rec || {};
  const [edits, setEdits] = usePersist<Edits>("rc.contacts.edits", NO_EDITS);
  const [ui, setUi] = usePersist("rc.contacts.ui", { filter: "all", view: "table" });
  const [sel, setSel] = useState<string[]>([]);
  const [leaving, setLeaving] = useState<string[]>([]);
  const [tagging, setTagging] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [last, setLast] = useState<Last | null>(null);
  const [hot, setHot] = useState("");

  const tagsOf = (p: { tag: string; email: string }) => uniq([p.tag].concat(edits.tags[p.email] || []));
  const isArchived = (p: { email: string }) => !!edits.archived[p.email];
  const everyone = ALL.filter((p) => !isArchived(p));
  const archivedN = ALL.length - everyone.length;
  const matched: any[] = Array.isArray(rec.contacts) ? rec.contacts : [];
  const liveMatched = matched.filter((p) => !isArchived(p));

  const dataTags = uniq(ALL.map((p) => p.tag)).sort((a, b) => everyone.filter((p) => p.tag === b).length - everyone.filter((p) => p.tag === a).length);
  const tagList = uniq(dataTags.concat(...Object.values(edits.tags)));
  // An empty archive is only worth showing right after something left it.
  const filter =
    ui.filter === "archived" ? (archivedN || last ? "archived" : "all") : ui.filter === "all" || tagList.includes(ui.filter) ? ui.filter : "all";
  const inView = (p: any) => (filter === "archived" ? isArchived(p) : !isArchived(p) && (filter === "all" || tagsOf(p).includes(filter)));
  const rows = matched.filter(inView).sort((a, b) => String(a.name).localeCompare(String(b.name), "en-IE"));
  const viewKey = filter + "|" + String(rec.ask ?? "");
  const picked = sel.filter((e) => rows.some((p) => p.email === e));
  const pickedRows = rows.filter((p) => picked.includes(p.email));
  const allOn = rows.length > 0 && picked.length === rows.length;

  // Overview, over everyone not archived.
  const activity = everyone
    .map((p) => ({ p, n: touches(p).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
  const eventsN = EVENTS.filter((e) => everyone.some((p) => e[2] === p.name || (p.tag !== "staff" && sameOrg(e[3] || "", p.org)))).length;
  const today = ROSTER.filter((r) => /^\d+\s*(min|h)\b/.test(r[6] || "") && everyone.some((p) => p.name === r[0])).length;
  const types = dataTags.map((t) => ({ id: t, label: sentence(t), n: everyone.filter((p) => p.tag === t).length, color: TINT[t] || "var(--mid)" })).filter((t) => t.n > 0);
  const attention = everyone.filter((p) => tagsOf(p).some((t) => ATTENTION.includes(t)));
  const owed = uniq(attention.map((p) => orgRow(p)).filter(Boolean)).reduce((s, o) => s + euros(o?.[2]), 0);
  const fresh = NEW_NAMES.filter((n) => !ALL.some((p) => p.org === n || p.name === n));
  const onStop = everyone.filter((p) => tagsOf(p).includes("on stop")).length;
  const meta = [plural(everyone.length, "contact"), plural(uniq(everyone.map((p) => p.org)).length, "organisation")]
    .concat(onStop ? [`${onStop} on stop`] : [])
    .concat(archivedN ? [`${archivedN} archived`] : [])
    .join(" · ");

  const segItems = [{ id: "all", label: "All", count: liveMatched.length } as { id: string; label: string; count: number; color?: string }]
    .concat(tagList.map((t) => ({ id: t, label: tagLabel(t), count: liveMatched.filter((p) => tagsOf(p).includes(t)).length, color: TINT[t] || "var(--mid)" })))
    .concat(archivedN || filter === "archived" ? [{ id: "archived", label: "Archived", count: matched.filter(isArchived).length }] : []);

  const setFilter = (id: string) => {
    setUi((u) => ({ ...u, filter: id }));
    setSel([]);
    setTagging(false);
    setLast(null);
  };
  /** From the overview cards: a second click on the same type clears it. */
  const pickFilter = (id: string) => setFilter(filter === id ? "all" : id);
  const toggle = (email: string, on: boolean) => setSel((s) => (on ? uniq(s.concat(email)) : s.filter((x) => x !== email)));
  const setAsk = (value: string) => rec.setAsk?.({ target: { value } });

  const run = (emails: string[], next: Edits, done: () => void) => {
    const gone = emails.filter((e) => {
      const p = matched.find((x) => x.email === e);
      if (!p) return true;
      const out = filter === "archived" ? !next.archived[e] : !!next.archived[e];
      return out;
    });
    setSel([]);
    setTagging(false);
    if (!gone.length) {
      setEdits(next);
      done();
      return;
    }
    setLeaving(gone);
    window.setTimeout(() => {
      setEdits(next);
      setLeaving([]);
      done();
    }, 240);
  };

  const archiveSel = () => {
    const emails = picked;
    if (!emails.length) return;
    const before = edits;
    const view = viewKey;
    const a = { ...edits.archived };
    emails.forEach((e) => (a[e] = true));
    run(emails, { ...edits, archived: a }, () => {
      setLast({ kind: "archive", n: emails.length, view });
      setNote({ id: Date.now(), text: `${plural(emails.length, "contact")} archived`, action: { label: "Undo", run: () => setEdits(before) } });
    });
  };
  const restoreSel = () => {
    const emails = picked;
    if (!emails.length) return;
    const view = viewKey;
    const a = { ...edits.archived };
    emails.forEach((e) => delete a[e]);
    run(emails, { ...edits, archived: a }, () => {
      setLast({ kind: "restore", n: emails.length, view });
      setNote({ id: Date.now(), text: `${plural(emails.length, "contact")} restored` });
    });
  };
  const tagSel = (tag: string) => {
    const typed = tag.trim();
    const t = tagList.find((x) => x.toLowerCase() === typed.toLowerCase()) || typed;
    if (!t || !picked.length) return;
    const tags = { ...edits.tags };
    picked.forEach((e) => {
      const p = ALL.find((x) => x.email === e);
      if (p && p.tag !== t) tags[e] = uniq((tags[e] || []).concat(t));
    });
    setEdits({ ...edits, tags });
    setNote({ id: Date.now(), text: `Tagged ${plural(picked.length, "contact")} “${tagLabel(t)}”` });
    setSel([]);
    setTagging(false);
  };
  const exportCsv = (ps: any[], name: string) => {
    if (!ps.length) return;
    const body = ps.map((p) => [p.name, p.role, p.email, p.org, p.tag, (edits.tags[p.email] || []).join("; ")]);
    download(name, "﻿" + csv([["Name", "Role", "Email", "Organisation", "Tag", "Other tags"], ...body]), "text/csv");
    setNote({ id: Date.now(), text: `Exported ${plural(ps.length, "contact")} to ${name}` });
  };
  const emailTo = (ps: any[]) => {
    const to = ps.map((p) => p.email).filter(Boolean);
    if (!to.length) return;
    const a = document.createElement("a");
    a.href = "mailto:" + to.join(",");
    a.click();
    setNote({ id: Date.now(), text: `New email to ${plural(to.length, "contact")}` });
  };

  const items: MenuItem[] = [{ label: "Email", icon: <Glyph name="mail" />, kbd: "E", onSelect: () => emailTo(pickedRows) }];
  if (filter === "archived") items.push({ label: "Restore", icon: <Glyph name="restore" />, kbd: "R", onSelect: restoreSel });
  else items.push({ label: "Add tag", icon: <Glyph name="tag" />, kbd: "T", onSelect: () => setTagging(true) });
  items.push({ label: "Export CSV", icon: <Glyph name="export" />, kbd: "X", onSelect: () => exportCsv(pickedRows, "contacts-selected.csv") });
  if (filter !== "archived") items.push("divider", { label: "Archive", icon: <Glyph name="archive" />, kbd: "A", onSelect: archiveSel });

  const busiest = activity[0];

  const empty = () => {
    if (last && last.view === viewKey)
      return (
        <Empty
          icon={<Glyph name={last.kind === "archive" ? "archive" : "restore"} size={18} />}
          title="Nothing here anymore"
          sub={`${plural(last.n, "contact")} ${last.kind === "archive" ? "archived" : "restored"}`}
          action={
            <Btn size="sm" onClick={() => setFilter(last.kind === "archive" ? "archived" : "all")}>
              {last.kind === "archive" ? "Open archive" : "All contacts"}
            </Btn>
          }
        />
      );
    if (rec.contactsEmpty)
      return (
        <Empty
          icon={<Glyph name="search" size={18} />}
          title="No contacts match"
          sub="Try fewer words. It matches on name, role, organisation and tag."
          action={
            <Btn size="sm" onClick={rec.clearAsk}>
              Clear search
            </Btn>
          }
        />
      );
    if (filter === "archived")
      return (
        <Empty
          icon={<Glyph name="archive" size={18} />}
          title="Nothing archived"
          sub="Archived contacts wait here until you restore them."
          action={
            <Btn size="sm" onClick={() => setFilter("all")}>
              All contacts
            </Btn>
          }
        />
      );
    return (
      <Empty
        icon={<Glyph name="person" size={18} />}
        title={`No ${tagLabel(filter).toLowerCase() === filter ? filter : tagLabel(filter)} contacts match`}
        sub={rec.asking ? "The search and the tag filter both apply." : undefined}
        action={
          <Btn size="sm" onClick={() => setFilter("all")}>
            Show everyone
          </Btn>
        }
      />
    );
  };

  return (
    <div className="ui-page rc-page">
      <PageHead
        title="Contacts"
        sub={meta}
        actions={
          <>
            <Btn icon={<Glyph name="export" size={14} />} onClick={() => exportCsv(rows, "contacts.csv")} disabled={!rows.length}>
              Export CSV
            </Btn>
            <Btn variant="solid" icon={<Glyph name="plus" size={14} sw={2.2} />} onClick={rec.openNew}>
              New record
            </Btn>
          </>
        }
      />

      <div className="rc-overview">
        <Card
          className="rc-feature"
          title="Active this month"
          meta="Contacts with activity on their record"
          style={{ "--i": 0 } as CSSProperties}
          actions={
            today > 0 ? (
              <span className="rc-delta">
                <Glyph name="up" size={10} sw={2.6} />
                {today} active today
              </span>
            ) : undefined
          }
        >
          <div className="rc-feature-body">
            <div className="rc-feature-num">
              <b className="rc-big">
                {activity.length}
                <small>of {everyone.length}</small>
              </b>
              <p className="rc-note">
                {plural(eventsN, "event")} logged.
                {busiest && (
                  <>
                    {" "}
                    Busiest: <b>{busiest.p.name}</b>, {busiest.n}.
                  </>
                )}
              </p>
            </div>
            <BubbleCluster people={activity.map((x) => ({ name: x.p.name, color: x.p.color, weight: x.n }))} />
          </div>
        </Card>

        <Card title="By type" meta={plural(everyone.length, "contact")} style={{ "--i": 1 } as CSSProperties}>
          <TypeBubbles types={types} on={filter} hot={hot} setHot={setHot} onPick={pickFilter} />
          <ul className="rc-legend">
            {types.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  className={cx(hot === t.id && "is-hot", filter === t.id && "is-on")}
                  style={{ "--tc": t.color } as CSSProperties}
                  aria-pressed={filter === t.id}
                  onMouseEnter={() => setHot(t.id)}
                  onMouseLeave={() => setHot("")}
                  onClick={() => pickFilter(t.id)}
                >
                  <i />
                  <span>{t.label}</span>
                  <b>{t.n}</b>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="New this month" meta={fresh.length ? "From the activity streams" : undefined} style={{ "--i": 2 } as CSSProperties}>
          <b className="rc-big is-md">{fresh.length}</b>
          <div className="rc-card-foot">
            {fresh.length > 0 ? (
              <>
                <div className="rc-stack-row">
                  <AvatarStack names={fresh} max={4} size={30} />
                  <p className="rc-note">
                    {NEW_EVENTS.find((e) => e[3] === fresh[0])?.[1]}
                    {fresh.length > 1 ? ` And ${fresh.length - 1} more.` : ""}
                  </p>
                </div>
                <Btn size="sm" icon={<Glyph name="plus" size={12} sw={2.4} />} onClick={rec.openNew}>
                  Add as a contact
                </Btn>
              </>
            ) : (
              <p className="rc-note">Nobody new came in this month.</p>
            )}
          </div>
        </Card>

        <Card title="Needs attention" meta={attention.length ? "On stop or on watch" : undefined} style={{ "--i": 3 } as CSSProperties}>
          <div className="rc-big-row">
            <b className="rc-big is-md">{attention.length}</b>
            {owed > 0 && (
              <Chip tone="warn" dot>
                €{owed.toLocaleString("en-IE")} owed
              </Chip>
            )}
          </div>
          <div className="rc-mini">
            {attention.slice(0, 3).map((p) => {
              const o = orgRow(p);
              const t = tagsOf(p).find((x) => ATTENTION.includes(x)) || p.tag;
              return (
                <button key={p.email} type="button" onClick={() => pickFilter(t)} title={o ? `${p.org}: ${o[2]}, oldest ${o[3]}` : p.org}>
                  <Avatar name={p.name} color={p.color} size={28} />
                  <span className="rc-mini-text">
                    <b>{p.name}</b>
                    <small>
                      <i className="rc-dot" style={{ background: TONE[t] === "bad" ? "var(--bad)" : "var(--warn)" }} />
                      {tagLabel(t)}
                      {o ? ` · ${o[2]}` : ""}
                    </small>
                  </span>
                </button>
              );
            })}
            {attention.length === 0 && <p className="rc-note">Nobody is on stop or on watch.</p>}
          </div>
        </Card>
      </div>

      <SectionHead
        title="All contacts"
        meta={rec.tableCaption}
        actions={
          <Seg
            size="sm"
            label="Layout"
            value={ui.view}
            onPick={(id) => setUi((u) => ({ ...u, view: id }))}
            items={[
              {
                id: "table",
                label: (
                  <>
                    <Glyph name="table" size={13} sw={1.9} />
                    Table
                  </>
                ),
              },
              {
                id: "cards",
                label: (
                  <>
                    <Glyph name="grid" size={13} sw={1.9} />
                    Cards
                  </>
                ),
              },
            ]}
          />
        }
      />

      <Card pad={false} className="rc-tcard">
        <div className="rc-toolbar">
          {picked.length > 0 ? (
            <BulkBar
              count={picked.length}
              noun={picked.length === 1 ? "contact" : "contacts"}
              items={items}
              onClear={() => {
                setSel([]);
                setTagging(false);
              }}
            />
          ) : (
            <Seg size="sm" label="Filter by tag" value={filter} onPick={setFilter} items={segItems} />
          )}
          <span className="ui-spacer" />
          <div className="rc-search">
            <SearchField
              value={String(rec.ask ?? "")}
              onChange={setAsk}
              placeholder={rec.askPlaceholder || "Search contacts"}
              onKeyDown={(e) => {
                if (e.key === "Escape") rec.clearAsk?.();
              }}
            />
          </div>
        </div>
        <div className="rc-hint">
          {rec.asking ? (
            <>
              <span className="rc-answer">{rec.askAnswer}</span>
              <Btn variant="ghost" size="sm" onClick={rec.clearAsk}>
                Clear search
              </Btn>
            </>
          ) : (
            <>
              <span className="rc-quick-label">Try</span>
              {(rec.askSuggestions || []).map((s: any) => (
                <button key={s.label} type="button" className="rc-qchip" onClick={s.use}>
                  {s.label}
                </button>
              ))}
            </>
          )}
        </div>

        {tagging && picked.length > 0 && (
          <PickPanel
            title={`Tag ${plural(picked.length, "contact")}`}
            mode="create"
            placeholder="New tag"
            options={tagList.map((t) => ({
              id: t,
              label: tagLabel(t),
              icon: <Glyph name="tag" size={13} />,
              disabled: pickedRows.every((p) => tagsOf(p).includes(t)),
            }))}
            onPick={tagSel}
            onClose={() => setTagging(false)}
          />
        )}

        {rows.length === 0 ? (
          empty()
        ) : ui.view === "cards" ? (
          <div className={cx("rc-cgrid", picked.length > 0 && "is-picking")}>
            {rows.map((p, i) => {
              const on = picked.includes(p.email);
              const tags = tagsOf(p);
              return (
                <div
                  key={p.email}
                  className={cx("rc-ccard", on && "is-selected", leaving.includes(p.email) && "rc-out")}
                  style={{ "--i": i } as CSSProperties}
                  onClick={p.open}
                >
                  <div className="rc-ccard-top">
                    <Avatar name={p.name} color={p.bg} size={42} />
                    <Check checked={on} onChange={(n) => toggle(p.email, n)} label={"Select " + p.name} />
                  </div>
                  <button type="button" className="rc-rowlink rc-ccard-name">
                    <b>{p.name}</b>
                    <small>{p.email}</small>
                  </button>
                  <div className="rc-ccard-chips">
                    {tags.map((t) => (
                      <TagChip key={t} tag={t} />
                    ))}
                  </div>
                  <div className="rc-ccard-org">
                    <Glyph name="org" size={13} />
                    <span>
                      {p.org} · {p.role}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="ui-table rc-ctable">
            <div className="ui-tr is-head">
              <span className="ui-td">
                <Check checked={allOn} mixed={picked.length > 0 && !allOn} onChange={() => setSel(allOn ? [] : rows.map((p) => p.email))} label="Select all contacts" />
              </span>
              <span className="ui-td">Name</span>
              <span className="ui-td rc-c-role">Role</span>
              <span className="ui-td rc-c-org">Organisation</span>
              <span className="ui-td">Tag</span>
            </div>
            {rows.map((p, i) => {
              const on = picked.includes(p.email);
              const tags = tagsOf(p);
              return (
                <div
                  key={p.email}
                  className={cx("ui-tr is-click", on && "is-selected", leaving.includes(p.email) && "rc-out")}
                  style={{ "--i": i } as CSSProperties}
                  onClick={p.open}
                >
                  <span className="ui-td">
                    <Check checked={on} onChange={(n) => toggle(p.email, n)} label={"Select " + p.name} />
                  </span>
                  <span className="ui-td">
                    <button type="button" className="rc-rowlink ui-who">
                      <Avatar name={p.name} color={p.bg} size={32} />
                      <span>
                        <b>{p.name}</b>
                        <small>{p.email}</small>
                      </span>
                    </button>
                  </span>
                  <span className="ui-td rc-c-role">{p.role}</span>
                  <span className="ui-td rc-c-org">
                    <span className="rc-org">
                      <Glyph name="org" size={13} />
                      <span>{p.org}</span>
                    </span>
                  </span>
                  <span className="ui-td">
                    <span className="rc-tagcell" title={tags.map(tagLabel).join(", ")}>
                      <TagChip tag={tags[0]} />
                      {tags[1] && <span className="rc-tag">{tagLabel(tags[1])}</span>}
                      {tags.length > 2 && <span className="rc-more">+{tags.length - 2}</span>}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <div className="rc-tfoot">
          <span>
            Showing {rows.length} of {plural(everyone.length, "contact")}
          </span>
          <span>Sorted by name</span>
        </div>
      </Card>

      <Toast note={note} onDone={() => setNote(null)} />
    </div>
  );
}
