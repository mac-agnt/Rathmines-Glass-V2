/* The glazier's phone. It replaces the office shell when the persona is a
   glazier: today's visits, one next step on each, and the forms used on site.
   Every figure comes from the store, so the office sees each step as it lands.
   Also exports the few controls the workshop tablet shares with it. */
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Btn, Chip, Empty, IconBtn, PageHead, SectionHead } from "../../components/ui";
import { dayInText, fmtDate, fmtDay, TODAY } from "../clock";
import { BRANDS, CONFIGS, EDGES, GLASS_TYPES, PERSON, SHAPES, SPACERS, THICKNESSES } from "../fixtures";
import {
  apptEnd, approvedSpec, byId, customerOf, jobOf, latestMeasurement, personName, plural, propertyOf, unitErrors, unitWarnings, VISIT_LABEL,
} from "../selectors";
import { actions, getState, setPersona, subscribe, toast, useOps } from "../store";
import type { Appointment, GlassUnit, Job, OpsData, PersonId } from "../types";
import { cx, GlassArt, Icon, ICON, Mark, Sim, SpecTable, UnitDiagram } from "../ui";
import ViewSwitch from "../ViewSwitch";
import "../../styles/ops-roles.css";

/* ── shared with the workshop tablet ──────────────────────────────────── */

const THEME_ICON = "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z M12 3.5v17 M12 8h6.5 M12 12h8.5 M12 16h6.5";
const BACK_ICON = "M19 12H5 M11 6l-6 6 6 6";

export function RoleControls({ toggleTheme }: { toggleTheme: () => void }) {
  return (
    <div className="ro-controls">
      <IconBtn label="Switch light or dark theme" onClick={toggleTheme}><Icon d={THEME_ICON} size={18} /></IconBtn>
      <ViewSwitch align="end" />
      <Btn className="ro-office" icon={<Icon d={BACK_ICON} />} onClick={() => setPersona("ali")}>Back to office</Btn>
    </div>
  );
}

/** Big tap targets instead of selects. Pass an array as `value` for multi-select. */
export function Picks({ label, options, value, onPick, hint }: { label: string; options: (string | { id: string; label: ReactNode })[]; value: string | string[]; onPick: (id: string) => void; hint?: string }) {
  return (
    <fieldset className="ro-picks">
      <legend>{label}{hint && <em>{hint}</em>}</legend>
      <div>
        {options.map((o) => {
          const id = typeof o === "string" ? o : o.id;
          const on = Array.isArray(value) ? value.includes(id) : value === id;
          return (
            <button key={id} type="button" className="ro-pick" aria-pressed={on} onClick={() => onPick(id)}>
              {on && Array.isArray(value) && <Icon d={ICON.check} size={14} />}
              {typeof o === "string" ? o : o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

const flip = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

/* ── what is typed on site, kept while moving between screens ──────────── */

interface Draft {
  units?: GlassUnit[];
  active: number;
  installNotes: string;
  needs?: string[];
  photos: string[];
  finals: string[];
  packed: string[];
  confirmed: Record<string, string>;
  checks: string[];
  note: string;
}
const BLANK: Draft = { active: 0, installNotes: "", photos: [], finals: [], packed: [], confirmed: {}, checks: [], note: "" };
let drafts: Record<string, Draft> = {};
const draftListeners = new Set<() => void>();
const onDrafts = (fn: () => void) => { draftListeners.add(fn); return () => { draftListeners.delete(fn); }; };
function patchDraft(id: string, patch: Partial<Draft>) {
  drafts = { ...drafts, [id]: { ...(drafts[id] || BLANK), ...patch } };
  draftListeners.forEach((l) => l());
}
function clearDraft(id: string) {
  const next = { ...drafts };
  delete next[id];
  drafts = next;
  draftListeners.forEach((l) => l());
}
const useDraft = (id: string) => {
  const read = () => drafts[id] || BLANK;
  return useSyncExternalStore(onDrafts, read, read);
};
/* Reset demo starts the records again, so half-typed forms go with them. */
let seenData = getState().data;
subscribe(() => {
  const data = getState().data;
  if (data !== seenData && data.clock === 0) { drafts = {}; draftListeners.forEach((l) => l()); }
  seenData = data;
});

const stamp = () => new Date().toTimeString().slice(0, 5);

/* ── screens ──────────────────────────────────────────────────────────── */

type Screen = { name: "list" } | { name: "visit" | "measure" | "sent" | "complete" | "problem" | "wrong"; id: string };
type SheetKind = { kind: "map" | "call"; jobId: string } | { kind: "camera"; apptId: string; jobId: string; bucket: "photos" | "finals" } | null;
interface Nav { go: (s: Screen) => void; sheet: (s: SheetKind) => void }

export default function GlazierApp({ toggleTheme }: { toggleTheme: () => void }) {
  const { ui } = useOps();
  return <Phone key={ui.persona} me={ui.persona} toggleTheme={toggleTheme} />;
}

function Phone({ me, toggleTheme }: { me: PersonId; toggleTheme: () => void }) {
  const { data: d } = useOps();
  const [screen, setScreen] = useState<Screen>({ name: "list" });
  const [sheet, setSheet] = useState<SheetKind>(null);
  const nav: Nav = { go: (s) => { setSheet(null); setScreen(s); }, sheet: setSheet };
  const appt = screen.name === "list" ? undefined : byId(d.appointments, screen.id);
  const live = appt && appt.status !== "cancelled" && appt.crew.includes(me) ? appt : undefined;
  const job = live ? jobOf(d, live.jobId) : undefined;
  const person = PERSON[me];

  let body: ReactNode;
  if (!live || !job || screen.name === "list") body = <TodayList d={d} me={me} nav={nav} />;
  else {
    const p = { d, me, nav, a: live, j: job };
    body = screen.name === "measure" ? <MeasureForm {...p} />
      : screen.name === "sent" ? <Sent {...p} />
      : screen.name === "complete" ? <Completion {...p} />
      : screen.name === "problem" ? <Problem {...p} />
      : screen.name === "wrong" ? <WrongSize {...p} />
      : <Visit {...p} />;
  }

  return (
    <div className="ro ro-glazier">
      <div className="ro-phone">
        <header className="ro-bar">
          <Mark size={36} />
          <div className="ro-who">
            <b>{person.name.split(" ")[0]}</b>
            <span>{fmtDate(TODAY)}</span>
          </div>
          <RoleControls toggleTheme={toggleTheme} />
        </header>
        <div className="ro-screen" key={live ? screen.name + live.id : "list"}>{body}</div>
        {sheet && <Sheets d={d} sheet={sheet} close={() => setSheet(null)} />}
      </div>
    </div>
  );
}

/* ── the one next step on a visit ─────────────────────────────────────── */

function nextStep(d: OpsData, a: Appointment, j: Job, nav: Nav): { label: string; run: () => void } | null {
  if (a.date !== TODAY) return null;
  if (a.status === "booked") return { label: "Record arrival", run: () => { if (actions.arrive(a.id)) nav.go({ name: "visit", id: a.id }); } };
  if (a.status === "onsite") {
    if (a.type === "install") return { label: "Complete the fitting", run: () => nav.go({ name: "complete", id: a.id }) };
    return { label: a.type === "emergency" ? "Measure the opening" : "Take measurements", run: () => nav.go({ name: "measure", id: a.id }) };
  }
  if (a.status === "done" && a.type !== "install" && latestMeasurement(d, j.id)?.status === "rejected")
    return { label: "Correct and resubmit", run: () => nav.go({ name: "measure", id: a.id }) };
  return null;
}

/** What to say where there is no button. */
function restingNote(d: OpsData, a: Appointment, j: Job) {
  if (a.date > TODAY) return `Opens on the day. Booked for ${fmtDate(a.date)} at ${a.start}.`;
  if (a.type === "install") return "Fitting recorded. Nothing more to do here.";
  const m = latestMeasurement(d, j.id);
  if (!m) return "Visit closed without measurements.";
  return m.status === "submitted" ? `Revision ${m.rev} is with the office for review.` : m.status === "approved" ? `Revision ${m.rev} is approved.` : "Visit closed.";
}

const STATUS = { booked: ["Booked", "neutral"], onsite: ["On site", "accent"], done: ["Done", "ok"], cancelled: ["Cancelled", "neutral"] } as const;

function TodayList({ d, me, nav }: { d: OpsData; me: PersonId; nav: Nav }) {
  const [all, setAll] = useState(false);
  const mine = d.appointments.filter((a) => a.crew.includes(me) && a.status !== "cancelled");
  const rank = (a: Appointment) => `${a.status === "done" ? 1 : 0}${a.type === "emergency" ? 0 : 1}${a.start}`;
  const today = mine.filter((a) => a.date === TODAY).sort((a, b) => rank(a).localeCompare(rank(b)));
  const open = today.filter((a) => a.status !== "done");
  const later = mine.filter((a) => a.date > TODAY && a.status === "booked").sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const moved = d.plans.filter((p) => p.status === "approved" && p.date === TODAY && p.crew.includes(me)).flatMap((p) => p.moves);
  const away = d.absences.find((x) => x.personId === me && x.date === TODAY);
  const meta = !today.length ? (away ? `No site visits. ${away.label}.` : "No site visits booked for you.")
    : `${plural(today.length, "visit")}, ${open.length} still to do${open[0] ? `. First up ${open[0].start}, ${propertyOf(d, jobOf(d, open[0].jobId)!).area.split(",")[0]}` : ""}.`;

  return (
    <div className="ro-scroll">
      <PageHead title="Today" sub={meta} />
      {!today.length && <Empty title="Nothing on site today" sub={later.length ? "Your next visits are listed below." : "The office books visits into your diary."} />}
      <ol className="ro-visits">
        {today.map((a, i) => {
          const j = jobOf(d, a.jobId)!, c = customerOf(d, j), p = propertyOf(d, j);
          const step = nextStep(d, a, j, nav);
          const emergency = a.type === "emergency" && a.status !== "done";
          return (
            <li key={a.id} className={cx("ro-visit", emergency && "is-emergency", a.status === "done" && "is-done")}>
              <button type="button" className="ro-visit-body" onClick={() => nav.go({ name: "visit", id: a.id })}>
                <span className="ro-visit-top">
                  <b className="ro-time">{a.start}</b>
                  <span>to {apptEnd(a)}</span>
                  <i />
                  {emergency && <Chip tone="bad" dot>Emergency, go first</Chip>}
                  <Chip tone={STATUS[a.status][1]}>{STATUS[a.status][0]}</Chip>
                </span>
                <b className="ro-visit-name">{c.name}</b>
                <span>{VISIT_LABEL[a.type]}: {j.title}</span>
                <span className="ro-visit-where"><Icon d={ICON.pin} size={14} />{p.address}, {p.area}</span>
                {j.blocked && <span className="ro-flag">{j.blocked}</span>}
              </button>
              {step ? <Btn variant={i === 0 ? "primary" : "secondary"} className="ro-wide" onClick={step.run}>{step.label}</Btn>
                : <p className="ro-rest">{restingNote(d, a, j)}</p>}
            </li>
          );
        })}
      </ol>
      {moved.length > 0 && (
        <div className="op-callout is-warn ro-gap">
          <div>
            <b>Moved to cover the emergency</b>
            {moved.map((m) => {
              const a = byId(d.appointments, m.apptId);
              const j = a && jobOf(d, a.jobId);
              return j ? <p key={m.apptId}>{customerOf(d, j).name}: {fmtDay(m.date)} {m.start}, {m.crew.map(personName).join(" and ")}</p> : null;
            })}
          </div>
        </div>
      )}
      {later.length > 0 && (
        <>
          <SectionHead title="Coming up" meta={plural(later.length, "visit")} />
          <div className="op-list">
            {(all ? later : later.slice(0, 3)).map((a) => {
              const j = jobOf(d, a.jobId)!;
              return (
                <button key={a.id} type="button" className="ro-line" onClick={() => nav.go({ name: "visit", id: a.id })}>
                  <span><b>{customerOf(d, j).name}</b><em>{VISIT_LABEL[a.type]}{a.note ? ", " + a.note.toLowerCase() : ""}</em></span>
                  <span className="ro-line-when">{fmtDay(a.date)}<em>{a.start}</em></span>
                </button>
              );
            })}
          </div>
          {later.length > 3 && <Btn variant="ghost" className="ro-wide" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${later.length}`}</Btn>}
        </>
      )}
    </div>
  );
}

/* ── one visit ────────────────────────────────────────────────────────── */

interface VisitProps { d: OpsData; me: PersonId; nav: Nav; a: Appointment; j: Job }

function SubHead({ title, sub, back, label = "Back" }: { title: string; sub?: string; back: () => void; label?: string }) {
  return (
    <div className="ro-sub">
      <IconBtn label={label} onClick={back}><Icon d={BACK_ICON} size={18} /></IconBtn>
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
    </div>
  );
}

function PhotoStrip({ photos, onAdd, onRemove, label = "Take a photo" }: { photos: string[]; onAdd?: () => void; onRemove?: (i: number) => void; label?: string }) {
  return (
    <div className="ro-photos">
      {photos.map((p, i) => (
        <div key={p + i} className="ro-photo">
          <Icon d={ICON.camera} size={20} />
          <span>{p}</span>
          {onRemove && <button type="button" aria-label={`Remove ${p}`} onClick={() => onRemove(i)}><Icon d={ICON.x} size={14} /></button>}
        </div>
      ))}
      {onAdd && <button type="button" className="ro-photo is-add" onClick={onAdd}><Icon d={ICON.camera} size={22} /><span>{label}</span></button>}
    </div>
  );
}

function Visit({ d, nav, a, j }: VisitProps) {
  const draft = useDraft(a.id);
  const [closing, setClosing] = useState("");
  const c = customerOf(d, j), p = propertyOf(d, j);
  const spec = approvedSpec(d, j.id), latest = latestMeasurement(d, j.id);
  const step = nextStep(d, a, j, nav);
  const today = a.date === TODAY;
  const balance = d.invoices.find((i) => i.jobId === j.id && i.kind === "balance" && i.status === "requested");
  const instructions = [
    a.type === "emergency" && "Make the area safe first: clear loose glass, board up, then measure.",
    j.description,
    a.note,
    a.type === "install" && spec?.installNotes,
    j.stage !== "complete" && !j.blocked && `Office note: ${j.nextAction}.`,
  ].filter(Boolean) as string[];

  return (
    <>
      <div className="ro-scroll">
        <SubHead title={c.name} sub={`${VISIT_LABEL[a.type]}, ${dayInText(a.date)} ${a.start} to ${apptEnd(a)}`} back={() => nav.go({ name: "list" })} label="Back to today" />
        <div className="ro-chips">
          {a.type === "emergency" && <Chip tone="bad" dot>Emergency</Chip>}
          <Chip tone={STATUS[a.status][1]}>{STATUS[a.status][0]}</Chip>
          <Chip>{j.id}</Chip>
          <Chip>{BRANDS[j.brand].short}</Chip>
          {a.crew.length > 1 && <Chip>With {a.crew.map((x) => personName(x).split(" ")[0]).join(" and ")}</Chip>}
        </div>

        <div className="ro-site">
          <b>{p.address}</b>
          <span>{p.area}</span>
          <span>{c.contact}, {c.phone}</span>
          <div>
            <Btn icon={<Icon d={ICON.pin} />} onClick={() => nav.sheet({ kind: "map", jobId: j.id })}>Directions</Btn>
            <Btn icon={<Icon d={ICON.phone} />} onClick={() => nav.sheet({ kind: "call", jobId: j.id })}>Call</Btn>
          </div>
        </div>

        <SectionHead title="Access" />
        <p className="ro-note">{p.access || "No access notes recorded. Ring ahead if unsure."}</p>

        {(j.blocked || j.missing.length > 0) && (
          <div className={cx("op-callout ro-gap", j.blocked ? "is-bad" : "is-warn")}>
            <div>
              {j.blocked && <p><b>Blocked.</b> {j.blocked}</p>}
              {j.missing.length > 0 && <p><b>Still missing.</b> {j.missing.join(", ")}</p>}
            </div>
          </div>
        )}

        <SectionHead title="Instructions" />
        <div className="ro-instr">
          <GlassArt kind={j.art} />
          <div>
            <b>{j.title}</b>
            {instructions.map((t) => <p key={t}>{t}</p>)}
          </div>
        </div>

        {a.type === "install" && (
          <>
            <SectionHead title="Units to fit" meta={spec ? `Approved revision ${spec.rev}` : undefined} />
            {spec ? <SpecTable units={spec.units} /> : <p className="ro-note">No approved specification is on record for this job. Check with the office before fitting.</p>}
          </>
        )}
        {a.type !== "install" && latest && (
          <>
            <SectionHead title="Measurements on record" meta={`Revision ${latest.rev}, ${latest.status}`} />
            {latest.status === "rejected" && <div className="op-callout is-bad ro-gap"><div><b>Sent back by the office.</b><p>{latest.reason}</p></div></div>}
            <SpecTable units={latest.units} />
          </>
        )}

        <SectionHead title="Equipment" meta={j.equipment.length ? `${draft.packed.filter((x) => j.equipment.includes(x)).length} of ${j.equipment.length} in the van` : undefined} />
        {j.equipment.length ? <Picks label="Tap each item once it is loaded" options={j.equipment} value={draft.packed} onPick={(x) => patchDraft(a.id, { packed: flip(draft.packed, x) })} />
          : <p className="ro-note">Nothing special listed for this visit.</p>}

        {today && a.status !== "done" && (
          <>
            <SectionHead title="Site photos" meta={draft.photos.length ? String(draft.photos.length) : "None yet"} />
            <PhotoStrip photos={draft.photos} onAdd={() => nav.sheet({ kind: "camera", apptId: a.id, jobId: j.id, bucket: "photos" })} onRemove={(i) => patchDraft(a.id, { photos: draft.photos.filter((_, n) => n !== i) })} />
          </>
        )}

        <SectionHead title="Something wrong" />
        <div className="ro-stack">
          <Btn icon={<Icon d={ICON.alert} />} className="ro-wide" onClick={() => nav.go({ name: "problem", id: a.id })}>Report a problem</Btn>
          <Btn icon={<Icon d={ICON.ruler} />} className="ro-wide" disabled={!spec} onClick={() => nav.go({ name: "wrong", id: a.id })}>Report incorrect measurement</Btn>
          {!spec && <p className="ro-rest">Incorrect measurement applies once the office has approved a specification.</p>}
        </div>

        {a.status === "onsite" && a.type !== "install" && (
          <>
            <SectionHead title="Cannot measure" />
            <Picks label="Close the visit without sizes, and say why" options={["Nobody home", "No safe access", "Made safe only"]} value={closing} onPick={(x) => setClosing(x === closing ? "" : x)} />
            {closing && <Btn variant="danger" className="ro-wide ro-gap" onClick={() => { if (actions.completeAttend(a.id, closing)) nav.go({ name: "list" }); }}>Close visit: {closing.toLowerCase()}</Btn>}
          </>
        )}

        {a.status === "done" && a.type === "install" && (
          <div className="op-callout is-ok ro-gap">
            <div><b>Fitting complete.</b><p>{balance ? "The office has a balance request and a customer draft to approve." : "The job is closed."}</p></div>
          </div>
        )}
      </div>
      <footer className="ro-foot">
        {step ? <Btn variant="primary" className="ro-wide ro-main" onClick={step.run}>{step.label}</Btn>
          : <p className="ro-rest">{restingNote(d, a, j)}</p>}
      </footer>
    </>
  );
}

/* ── measurements ─────────────────────────────────────────────────────── */

const OPENINGS = ["Kitchen", "Living room", "Front bedroom", "Back bedroom", "Bathroom", "Landing", "Porch", "Shopfront"];
const SIZES = [400, 600, 900, 1200, 1800, 2100];
const UNIT_NOTES = ["Frame out of square", "Socket cut-out", "Obscure glass", "Safety glass needed"];
const SITE_NOTES = ["Two people to carry", "Parking is limited", "Customer must be home", "Scaffold or tower needed", "Fit outside opening hours"];
const NEEDS = ["Step ladder", "Suction lifters", "Glass rack van", "Tower scaffold", "Dust sheets"];

function preset(service: string): Omit<GlassUnit, "id" | "ref" | "width" | "height" | "qty" | "notes"> {
  const flat = { config: "Single pane", spacer: "None", shape: "Rectangle" };
  if (/mirror/i.test(service)) return { ...flat, glass: "Mirror 6 mm", thickness: "6 mm", edge: "Arrissed" };
  if (/heritage slim/i.test(service)) return { glass: "Slim heritage double glazed", thickness: "14 mm slim unit", config: "4 / 6 / 4 slim", spacer: "Slim heritage", edge: "Cut edge", shape: "Rectangle" };
  if (/stain|heritage/i.test(service)) return { ...flat, glass: "Stained / leaded", thickness: "6 mm", edge: "Cut edge" };
  if (/shopfront|emergency|tabletop/i.test(service)) return { ...flat, glass: "Toughened", thickness: "10 mm", config: "Toughened single", edge: "Arrissed" };
  if (/balustrade|specialist/i.test(service)) return { ...flat, glass: "Laminated", thickness: "12 mm", config: "6.4 laminated", edge: "Flat polished" };
  return { glass: "Low-E double glazed", thickness: "24 mm unit", config: "4 / 16 / 4 argon", spacer: "Warm edge, black", edge: "Cut edge", shape: "Rectangle" };
}
const blankUnit = (n: number, service: string): GlassUnit => ({ id: "u" + n, ref: "Unit " + n, width: 0, height: 0, qty: 1, notes: "", ...preset(service) });

function startingUnits(d: OpsData, j: Job): GlassUnit[] {
  const last = latestMeasurement(d, j.id);
  if (last) return last.units.map((u) => ({ ...u }));
  const counted = /^(\d+)\b.*\bunits?\b/i.exec(j.title);
  const n = counted ? Math.min(8, Math.max(1, +counted[1])) : 1;
  return Array.from({ length: n }, (_, i) => blankUnit(i + 1, j.service));
}

const signature = (u: GlassUnit) => [u.width, u.height, u.glass, u.thickness, u.config].join("|");

function Dimension({ label, value, onChange, error }: { label: string; value: number; onChange: (n: number) => void; error?: string }) {
  const set = (n: number) => onChange(Math.max(0, Math.min(9999, n)));
  const nudge = (by: number) => (
    <button type="button" className="ro-step" disabled={!value} aria-label={`${label} ${by > 0 ? "plus" : "minus"} ${Math.abs(by)} millimetres`} onClick={() => set(value + by)}>{by > 0 ? "+" + by : by}</button>
  );
  return (
    <div className={cx("ro-dim", error && "is-bad")}>
      <label>
        <span>{label} in mm</span>
        {error && <em>{error}</em>}
      </label>
      <div className="ro-dim-row">
        {nudge(-10)}{nudge(-1)}
        <input inputMode="numeric" pattern="[0-9]*" aria-label={`${label} in millimetres`} placeholder="0" value={value || ""} onChange={(e) => set(Number(e.target.value.replace(/\D/g, "").slice(0, 4)))} />
        {nudge(1)}{nudge(10)}
      </div>
      <div className="ro-sizes">
        {SIZES.map((s) => <button key={s} type="button" className="ro-pick" aria-pressed={value === s} onClick={() => set(s)}>{s}</button>)}
      </div>
    </div>
  );
}

function MeasureForm({ d, me, nav, a, j }: VisitProps) {
  const draft = useDraft(a.id);
  const [tried, setTried] = useState(false);
  const units = draft.units ?? startingUnits(d, j);
  const at = Math.min(draft.active, units.length - 1);
  const u = units[at];
  const needs = draft.needs ?? j.equipment;
  const save = (patch: Partial<Draft>) => patchDraft(a.id, { units, ...patch });
  const edit = (patch: Partial<GlassUnit>) => save({ units: units.map((x, i) => (i === at ? { ...x, ...patch } : x)) });
  const unchecked = (x: GlassUnit) => unitWarnings(x).length > 0 && draft.confirmed[x.id] !== signature(x);
  const ready = (x: GlassUnit) => !unitErrors(x).length && !unchecked(x);
  const done = units.filter(ready).length;
  const errors = unitErrors(u), warnings = unitWarnings(u);
  const err = (text: string) => (tried && errors.includes(text) ? "Required" : undefined);
  const nextId = () => Math.max(0, ...units.map((x) => +x.id.replace(/\D/g, "") || 0)) + 1;
  const add = (copy?: GlassUnit) => {
    const n = nextId();
    const fresh = copy ? { ...copy, id: "u" + n, ref: "Unit " + n } : blankUnit(n, j.service);
    save({ units: [...units, fresh], active: units.length });
  };
  const send = () => {
    const bad = units.findIndex((x) => !ready(x));
    if (bad >= 0) {
      setTried(true);
      save({ active: bad });
      const e = unitErrors(units[bad]);
      toast(`${units[bad].ref || "Unit " + (bad + 1)}: ${e.length ? "needs " + e[0].toLowerCase() : "confirm the unusual size"}`, "bad");
      return;
    }
    if (actions.submitMeasurement(j.id, units, { installNotes: draft.installNotes.trim(), equipment: needs, photos: draft.photos.length, by: me })) {
      clearDraft(a.id);
      nav.go({ name: "sent", id: a.id });
    }
  };
  const toggleNote = (text: string, current: string) => flip(current.split(". ").filter(Boolean), text).join(". ");

  return (
    <>
      <div className="ro-scroll">
        <SubHead title="Measurements" sub={`${customerOf(d, j).name}, ${j.title.toLowerCase()}`} back={() => nav.go({ name: "visit", id: a.id })} label="Back to the visit" />
        <div className="ro-tabs" role="tablist" aria-label="Glass units">
          {units.map((x, i) => (
            <button key={x.id} type="button" role="tab" aria-selected={i === at} className={cx("ro-tab", ready(x) && "is-ok", tried && !ready(x) && "is-bad")} onClick={() => save({ active: i })}>
              <b>{ready(x) && <Icon d={ICON.check} size={13} />}{x.ref || "Unit " + (i + 1)}</b>
              <span>{x.width && x.height ? `${x.width} x ${x.height}` : "No size yet"}</span>
            </button>
          ))}
          <button type="button" className="ro-tab is-add" onClick={() => add()}><b><Icon d={ICON.plus} size={14} />Add unit</b></button>
        </div>

        <div className="ro-preview">
          <UnitDiagram u={u} size={150} />
          <div>
            <b>{u.ref || "Unnamed opening"}</b>
            <p>{u.width || "?"} x {u.height || "?"} mm, quantity {u.qty}</p>
            <p>{u.glass}, {u.thickness}</p>
          </div>
        </div>

        <Picks label="Opening" options={OPENINGS} value={u.ref} onPick={(ref) => edit({ ref })} />
        <input className="ro-input" aria-label="Opening name" value={u.ref} placeholder="Or type a name" onChange={(e) => edit({ ref: e.target.value })} />
        {err("Name the opening") && <p className="op-bad-text">Name the opening.</p>}

        <Dimension label="Width" value={u.width} onChange={(width) => edit({ width })} error={err("Width in mm")} />
        <Dimension label="Height" value={u.height} onChange={(height) => edit({ height })} error={err("Height in mm")} />

        {warnings.length > 0 && (
          <div className="op-callout is-warn ro-gap" role="alert">
            <div>
              <b>Unusual size or build</b>
              {warnings.map((w) => <p key={w}>{w}</p>)}
              <Btn className="ro-wide ro-gap" on={!unchecked(u)} onClick={() => save({ confirmed: { ...draft.confirmed, [u.id]: unchecked(u) ? signature(u) : "" } })}>
                {unchecked(u) ? "I have checked this on site" : "Checked on site. Tap to undo"}
              </Btn>
            </div>
          </div>
        )}

        <div className="ro-qty">
          <span>Quantity</span>
          <button type="button" className="ro-step" aria-label="One fewer" disabled={u.qty <= 1} onClick={() => edit({ qty: u.qty - 1 })}>-</button>
          <b>{u.qty}</b>
          <button type="button" className="ro-step" aria-label="One more" onClick={() => edit({ qty: u.qty + 1 })}>+</button>
        </div>

        <Picks label="Glass" options={GLASS_TYPES} value={u.glass} onPick={(glass) => edit({ glass })} />
        <Picks label="Thickness" options={THICKNESSES} value={u.thickness} onPick={(thickness) => edit({ thickness })} />
        <Picks label="Build" options={CONFIGS} value={u.config} onPick={(config) => edit({ config, spacer: config.includes("/") ? (u.spacer === "None" ? (config.includes("slim") ? "Slim heritage" : "Warm edge, black") : u.spacer) : "None" })} />
        <Picks label="Spacer" options={SPACERS} value={u.spacer} onPick={(spacer) => edit({ spacer })} />
        {err("Spacer for a double-glazed unit") && <p className="op-bad-text">A double-glazed unit needs a spacer.</p>}
        <Picks label="Edge" options={EDGES} value={u.edge} onPick={(edge) => edit({ edge })} />
        <Picks label="Shape" options={SHAPES} value={u.shape} onPick={(shape) => edit({ shape })} />
        <Picks label="Unit notes" hint="Optional" options={UNIT_NOTES} value={UNIT_NOTES.filter((n) => u.notes.includes(n))} onPick={(n) => edit({ notes: toggleNote(n, u.notes) })} />
        <input className="ro-input" aria-label="Unit notes" value={u.notes} placeholder="Anything else about this unit" onChange={(e) => edit({ notes: e.target.value })} />

        <div className="ro-pair">
          <Btn onClick={() => add(u)}>Copy this unit</Btn>
          <Btn variant="danger" disabled={units.length === 1} onClick={() => save({ units: units.filter((_, i) => i !== at), active: Math.max(0, at - 1) })}>Remove unit</Btn>
        </div>
        {units.length === 1 && <p className="ro-rest">A submission needs at least one unit.</p>}

        <SectionHead title="For the whole visit" />
        <Picks label="Fitting notes" hint="Optional" options={SITE_NOTES} value={SITE_NOTES.filter((n) => draft.installNotes.includes(n))} onPick={(n) => save({ installNotes: toggleNote(n, draft.installNotes) })} />
        <textarea className="ro-input" rows={2} aria-label="Fitting notes" value={draft.installNotes} placeholder="Notes for the fitters" onChange={(e) => save({ installNotes: e.target.value })} />
        <Picks label="Equipment needed to fit" options={[...new Set([...j.equipment, ...NEEDS])]} value={needs} onPick={(x) => save({ needs: flip(needs, x) })} />
        <SectionHead title="Photos" meta={draft.photos.length ? plural(draft.photos.length, "photo") : "None yet, recommended"} />
        <PhotoStrip photos={draft.photos} onAdd={() => nav.sheet({ kind: "camera", apptId: a.id, jobId: j.id, bucket: "photos" })} onRemove={(i) => save({ photos: draft.photos.filter((_, n) => n !== i) })} />
      </div>
      <footer className="ro-foot">
        <p className="ro-rest">{done} of {plural(units.length, "unit")} ready{done < units.length ? ". Each needs a name and both sizes" : ""}</p>
        <Btn variant="primary" className="ro-wide ro-main" onClick={send}>Send {plural(units.length, "unit")} to the office</Btn>
      </footer>
    </>
  );
}

function Sent({ d, nav, a, j }: VisitProps) {
  const m = latestMeasurement(d, j.id);
  return (
    <>
      <div className="ro-scroll">
        <SubHead title="Sent to the office" sub={`${customerOf(d, j).name}, ${j.id}`} back={() => nav.go({ name: "list" })} label="Back to today" />
        {m && (
          <>
            <div className="op-callout is-ok">
              <div><b>Revision {m.rev}, {plural(m.units.length, "unit")}, {plural(m.photos, "photo")}.</b><p>It is now waiting for office review. The quotation follows once approved.</p></div>
            </div>
            <SectionHead title="What was sent" />
            <SpecTable units={m.units} />
          </>
        )}
      </div>
      <footer className="ro-foot"><Btn variant="primary" className="ro-wide ro-main" onClick={() => nav.go({ name: "list" })}>Back to today</Btn></footer>
    </>
  );
}

/* ── finishing a fitting ──────────────────────────────────────────────── */

const FINISH = ["Fitted and sealed", "Glass cleaned", "Old glass removed", "Customer shown the work"];
const FINISH_NOTES = ["No snags", "Sealant still curing", "Small snag to follow up"];

function Completion({ d, me, nav, a, j }: VisitProps) {
  const draft = useDraft(a.id);
  if (a.status !== "onsite") return <Visit d={d} me={me} nav={nav} a={a} j={j} />;
  const finish = () => {
    const note = [draft.checks.join(", "), draft.note.trim()].filter(Boolean).join(". ");
    if (actions.completeInstall(a.id, draft.finals.length, note)) {
      clearDraft(a.id);
      nav.go({ name: "visit", id: a.id });
    }
  };
  return (
    <>
      <div className="ro-scroll">
        <SubHead title="Complete the fitting" sub={`${customerOf(d, j).name}, ${j.title.toLowerCase()}`} back={() => nav.go({ name: "visit", id: a.id })} label="Back to the visit" />
        <SectionHead title="Completion photos" meta={draft.finals.length ? plural(draft.finals.length, "photo") : "At least one is required"} />
        <PhotoStrip label="Completion photo" photos={draft.finals} onAdd={() => nav.sheet({ kind: "camera", apptId: a.id, jobId: j.id, bucket: "finals" })} onRemove={(i) => patchDraft(a.id, { finals: draft.finals.filter((_, n) => n !== i) })} />
        <Picks label="Done on site" options={FINISH} value={draft.checks} onPick={(x) => patchDraft(a.id, { checks: flip(draft.checks, x) })} />
        <Picks label="Note for the office" hint="Optional" options={FINISH_NOTES} value={draft.note} onPick={(note) => patchDraft(a.id, { note: draft.note === note ? "" : note })} />
        <textarea className="ro-input" rows={2} aria-label="Completion note" placeholder="Or write a note" value={draft.note} onChange={(e) => patchDraft(a.id, { note: e.target.value })} />
      </div>
      <footer className="ro-foot">
        {!draft.finals.length && <p className="ro-rest">Take a completion photo to finish.</p>}
        <Btn variant="primary" className="ro-wide ro-main" disabled={!draft.finals.length} onClick={finish}>Record installation complete</Btn>
      </footer>
    </>
  );
}

/* ── reporting ────────────────────────────────────────────────────────── */

const PROBLEMS = ["No access to the property", "Customer not home", "Frame damaged or rotten", "Glass damaged on arrival", "Missing equipment", "Not safe to proceed", "Running late"];

function Problem({ d, nav, a, j }: VisitProps) {
  const [kind, setKind] = useState("");
  const [detail, setDetail] = useState("");
  const text = [kind, detail.trim()].filter(Boolean).join(". ");
  return (
    <>
      <div className="ro-scroll">
        <SubHead title="Report a problem" sub={`${customerOf(d, j).name}, ${j.id}`} back={() => nav.go({ name: "visit", id: a.id })} label="Back to the visit" />
        <Picks label="What happened" options={PROBLEMS} value={kind} onPick={(x) => setKind(x === kind ? "" : x)} />
        <textarea className="ro-input" rows={3} aria-label="Details" placeholder="Details, if needed" value={detail} onChange={(e) => setDetail(e.target.value)} />
        <p className="ro-note">This marks the job as blocked and gives {personName(j.ownerId)} a task due within two hours.</p>
      </div>
      <footer className="ro-foot">
        {!text && <p className="ro-rest">Pick what happened or describe it.</p>}
        <Btn variant="primary" className="ro-wide ro-main" disabled={!text} onClick={() => { if (actions.reportIssue(j.id, text)) nav.go({ name: "visit", id: a.id }); }}>Send to the office</Btn>
      </footer>
    </>
  );
}

const CAUSES = ["Recorded to sightline, not rebate", "Frame is out of square", "Figures were transposed", "Unit does not fit the opening"];

function WrongSize({ d, me, nav, a, j }: VisitProps) {
  const spec = approvedSpec(d, j.id);
  const [unitId, setUnitId] = useState(spec?.units[0]?.id || "");
  const [side, setSide] = useState<"width" | "height">("width");
  const unit = spec?.units.find((u) => u.id === unitId) || spec?.units[0];
  const [found, setFound] = useState(unit?.width || 0);
  const [note, setNote] = useState("");
  const back = () => nav.go({ name: "visit", id: a.id });
  if (!spec || !unit) return <div className="ro-scroll"><SubHead title="Incorrect measurement" back={back} /><Empty title="No approved specification" sub="There is nothing to correct yet. Use Report a problem instead." /></div>;
  const pick = (id: string, s: "width" | "height") => { setUnitId(id); setSide(s); setFound(spec.units.find((u) => u.id === id)![s]); };
  const why = !found ? "Enter the correct size." : found === unit[side] ? "Change the size to what you measured on site." : !note.trim() ? "Say what happened." : "";
  return (
    <>
      <div className="ro-scroll">
        <SubHead title="Incorrect measurement" sub={`${customerOf(d, j).name}, approved revision ${spec.rev}`} back={back} label="Back to the visit" />
        <Picks label="Which unit" options={spec.units.map((u) => ({ id: u.id, label: `${u.ref}, ${u.width} x ${u.height}` }))} value={unit.id} onPick={(id) => pick(id, side)} />
        <Picks label="Which side" options={[{ id: "width", label: "Width" }, { id: "height", label: "Height" }]} value={side} onPick={(s) => pick(unit.id, s as "width" | "height")} />
        <div className="ro-preview">
          <UnitDiagram u={{ ...unit, [side]: found }} size={150} />
          <div><b>On record: {unit[side]} mm</b><p>Correct {side}: {found || "?"} mm</p>{found > 0 && found !== unit[side] && <p className="op-warn-text">{Math.abs(found - unit[side])} mm {found > unit[side] ? "larger" : "smaller"}</p>}</div>
        </div>
        <Dimension label={`Correct ${side}`} value={found} onChange={setFound} />
        <Picks label="What happened" options={CAUSES} value={note} onPick={setNote} />
        <textarea className="ro-input" rows={2} aria-label="What happened" placeholder="Or describe it" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="op-callout is-warn ro-gap"><div><b>What this does</b><p>Stands down the fitting, creates a remake order, books a re-measure, sends a revised specification for office approval and drafts a customer update.</p></div></div>
      </div>
      <footer className="ro-foot">
        {why && <p className="ro-rest">{why}</p>}
        <Btn variant="primary" className="ro-wide ro-main" disabled={!!why} onClick={() => { if (actions.reportIncorrect(j.id, { unitId: unit.id, dimension: side, found, note: note.trim(), by: me })) nav.go({ name: "list" }); }}>Report and start a remake</Btn>
      </footer>
    </>
  );
}

/* ── bottom sheets: directions, call, camera ──────────────────────────── */

const copy = (text: string, done: string) => {
  const blocked = () => toast("Copy is blocked in this browser", "warn");
  if (!navigator.clipboard) return blocked();
  navigator.clipboard.writeText(text).then(() => toast(done), blocked);
};

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="ro-sheet-wrap">
      <button type="button" className="ro-scrim" aria-label="Close" onClick={onClose} />
      <div className="ro-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <header><h2>{title}</h2><IconBtn label="Close" onClick={onClose}><Icon d={ICON.x} size={18} /></IconBtn></header>
        {children}
      </div>
    </div>
  );
}

function Sheets({ d, sheet, close }: { d: OpsData; sheet: NonNullable<SheetKind>; close: () => void }) {
  const j = jobOf(d, sheet.jobId);
  if (!j) return null;
  const c = customerOf(d, j), p = propertyOf(d, j);
  const address = `${p.address}, ${p.area}`;
  if (sheet.kind === "camera") return <Camera j={j} apptId={sheet.apptId} bucket={sheet.bucket} close={close} />;
  if (sheet.kind === "map")
    return (
      <Sheet title="Directions" onClose={close}>
        <Sim>Simulated maps search. Nothing opens outside the demo</Sim>
        <div className="ro-dest"><Icon d={ICON.pin} size={22} /><div><b>{p.address}</b><span>{p.area}</span></div></div>
        <p className="ro-note">{p.access || "No access notes recorded."}</p>
        <Btn variant="primary" className="ro-wide ro-main" onClick={() => copy(address, "Address copied for your map app")}>Copy address</Btn>
      </Sheet>
    );
  return (
    <Sheet title={`Call ${c.contact}`} onClose={close}>
      <Sim>Simulated call. Nothing is dialled</Sim>
      <div className="ro-dest"><Icon d={ICON.phone} size={22} /><div><b className="op-num">{c.phone}</b><span>{c.name}</span></div></div>
      <Btn variant="primary" className="ro-wide ro-main" onClick={() => { actions.addNote(j.id, `Rang ${c.contact} from the road (simulated call)`); close(); }}>Log the call on the job</Btn>
      <Btn className="ro-wide" onClick={() => copy(c.phone, "Number copied")}>Copy number</Btn>
    </Sheet>
  );
}

function Camera({ j, apptId, bucket, close }: { j: Job; apptId: string; bucket: "photos" | "finals"; close: () => void }) {
  const draft = useDraft(apptId);
  const photos = draft[bucket];
  const [shot, setShot] = useState(0);
  const take = () => {
    const n = photos.reduce((m, p) => Math.max(m, +(/\d+/.exec(p)?.[0] || 0)), 0) + 1;
    patchDraft(apptId, { [bucket]: [...photos, `${bucket === "finals" ? "Finished" : "Photo"} ${n}, ${stamp()}`] });
    setShot((s) => s + 1);
  };
  return (
    <Sheet title={bucket === "finals" ? "Completion photo" : "Site photo"} onClose={close}>
      <Sim>Simulated camera. No picture is taken or uploaded</Sim>
      <div className="ro-finder">
        <GlassArt kind={j.art} />
        {shot > 0 && <span key={shot} className="ro-flash">Saved</span>}
      </div>
      <button type="button" className="ro-shutter" aria-label="Take photo" onClick={take}><i /></button>
      <p className="ro-rest">{photos.length ? plural(photos.length, "photo") + " attached to this visit" : "Tap the shutter"}</p>
      <Btn variant="primary" className="ro-wide ro-main" disabled={!photos.length} onClick={close}>Use {photos.length ? plural(photos.length, "photo") : "photos"}</Btn>
    </Sheet>
  );
}
