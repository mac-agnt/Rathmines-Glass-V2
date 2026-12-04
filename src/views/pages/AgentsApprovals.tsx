import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar, Btn, Card, Chip, Empty, PageHead, Seg, Stat, type Tone } from "../../components/ui";
import { arr } from "../../runtime/template";
import "../../styles/tasks.css";
import { sentence } from "../overlays/WorkViewer";
import { Ico } from "./work/Ico";

type Props = { v: any };
type Ghost = { row: any; index: number; stamp: number };
type Verdict = "approved" | "declined";

const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const KIND_ICON: Record<string, string> = { table: "sheet", diff: "edit", doc: "page" };
const MONEY = /€[\d,]+(?:\.\d+)?/g;
const toneOfDot = (d: unknown): Tone => (/--ok/.test(String(d)) ? "ok" : /--warn/.test(String(d)) ? "warn" : "neutral");
/** "18m" → "18m ago"; "Yesterday" stays. */
const ago = (age: string) => (/^\d+\s*(m|h|d|min|mins|hours?|days?)$/i.test(age.trim()) ? `${age} ago` : age);

/* Pull the money out of the request so it can sit on the right, big and tabular.
   "Purchase order PO-4471 — €14,280" → name "Purchase order PO-4471", amount "€14,280".
   A limit change carries its amounts in the subject: "€10,000 → €18,000 · raised by …". */
function readRequest(a: any) {
  const title = String(a?.title ?? "");
  const subject = String(a?.subject ?? "");
  const inTitle = title.match(MONEY);
  if (inTitle) {
    const amount = inTitle[inTitle.length - 1];
    const name = title.slice(0, title.lastIndexOf(amount)).replace(/[\s—–-]+$/, "").trim() || title;
    return { name, amount, note: "", sub: subject };
  }
  const parts = subject.split(" · ");
  const i = parts.findIndex((p) => /€[\d,]+.*→.*€[\d,]+/.test(p));
  if (i >= 0) {
    const [from, to] = parts[i].split("→").map((s) => s.trim());
    return { name: title, amount: to, note: `from ${from}`, sub: parts.filter((_, j) => j !== i).join(" · ") };
  }
  return { name: title, amount: "", note: "", sub: subject };
}

/* Agents › Approvals. Requests waiting on a decision, mostly agent proposals.
   Each row has one job: approve it. A decided row slides out and collapses, and
   a line confirms what was written. The viewer (WorkViewer) shows the work. */
export default function AgentsApprovals({ v }: Props) {
  const ap = v.approvalsPage ?? {};
  const me = String(v.greetingName ?? "");
  const rows: any[] = arr(v.workApprovals);
  const views = arr(ap.views);
  const view: string = views.find((w: any) => w.active)?.label ?? "";
  const stats = arr(ap.stats);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  const [note, setNote] = useState<{ id: number; text: string } | null>(null);
  const verdicts = useRef<Record<string, Verdict>>({});
  const prev = useRef<{ view: string; rows: any[] }>({ view, rows });
  const ids = rows.map((r) => r.id).join("|");

  // A row that leaves while the view stays put was decided (here or in the viewer): let it slide out.
  useLayoutEffect(() => {
    const p = prev.current;
    if (p.view === view) {
      const gone = p.rows.map((row, index) => ({ row, index })).filter(({ row }) => !rows.some((r) => r.id === row.id));
      if (gone.length) {
        const stamp = Date.now();
        setGhosts((g) => g.concat(gone.map((x) => ({ ...x, stamp }))));
        const last = gone[gone.length - 1].row;
        setNote({ id: stamp, text: `${readRequest(last).name} ${verdicts.current[last.id] ?? "approved"}. Written against your name.` });
        window.setTimeout(() => setGhosts((g) => g.filter((x) => x.stamp !== stamp)), 560);
      }
    } else setGhosts([]);
    prev.current = { view, rows };
  }, [ids, view]);

  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(() => setNote(null), 5200);
    return () => window.clearTimeout(id);
  }, [note?.id]);

  const decide = (a: any, verdict: Verdict) => {
    verdicts.current[a.id] = verdict;
    a.approve?.();
  };

  const display: { row: any; leaving: boolean }[] = rows.map((row) => ({ row, leaving: false }));
  ghosts
    .slice()
    .sort((a, b) => a.index - b.index)
    .forEach((g) => display.splice(Math.min(g.index, display.length), 0, { row: g.row, leaving: true }));

  const meta = [stats[0], stats[1], stats[3]]
    .filter(Boolean)
    .map((s: any) => `${s.value} ${String(s.label).toLowerCase()}`)
    .join(" · ");

  return (
    <div className="ui-page">
      <PageHead title={ap.title ?? "Approvals"} sub={meta} />

      <div className="ui-grid is-4 tk-stats">
        {stats.map((s: any, i: number) => (
          <Card key={s.label} style={{ "--i": i } as CSSProperties}>
            <Stat
              label={
                <>
                  <Ico d={s.icon} size={13} sw={1.8} />
                  {sentence(s.label)}
                </>
              }
              value={
                <span key={s.value} className="tk-bump">
                  {s.value}
                </span>
              }
              tone={i === 0 && Number(s.value) > 0 ? "warn" : undefined}
            />
          </Card>
        ))}
      </div>

      <div className="tk-ap-bar">
        <Seg
          label="Approval views"
          value={view}
          onPick={(id) => views.find((w: any) => w.label === id)?.pick?.()}
          items={views.map((w: any, i: number) => ({ id: w.label, label: w.label, count: i < 2 ? stats[i]?.value : undefined }))}
        />
        <p>{ap.blurb}</p>
      </div>

      <div role="status" aria-live="polite">
        {note && (
          <div key={note.id} className="tk-ap-note">
            <Ico d="check" size={15} sw={2.2} />
            {note.text}
          </div>
        )}
      </div>

      <div className="tk-ap-list">
        {display.map(({ row, leaving }, i) => (
          <div key={row.id} className={cls("tk-ap-slot", leaving && "is-leaving")} aria-hidden={leaving || undefined}>
            <div className="tk-ap-clip">
              <Request a={row} i={i} me={me} onDecide={decide} />
            </div>
          </div>
        ))}
      </div>
      {v.workApprovalsEmpty && ghosts.length === 0 && (
        <Card>
          <Empty icon={<Ico d="check" size={18} sw={2} />} title={ap.emptyTitle} sub={ap.emptyBody} />
        </Card>
      )}
    </div>
  );
}

function Request({ a, i, me, onDecide }: { a: any; i: number; me: string; onDecide: (a: any, verdict: Verdict) => void }) {
  const r = readRequest(a);
  const steps = arr(a.steps);
  const isMe = (who: string) => !!me && (who === me || who.startsWith(me + " "));
  return (
    <Card className="tk-ap-row is-hover" style={{ "--i": i } as CSSProperties}>
      <div className="tk-ap-top">
        <span className="tk-ap-icon">
          <Ico d={KIND_ICON[String(a.work?.kind)] ?? "file"} size={18} />
        </span>
        <div className="tk-ap-main">
          <div className="tk-ap-title">
            <b>{r.name}</b>
            <Chip tone={a.pending ? "warn" : "ok"} dot>
              {cap(String(a.status ?? ""))}
            </Chip>
          </div>
          <p className="tk-ap-sub">
            {cap(r.sub)}
            {a.age ? ` · ${ago(String(a.age))}` : ""}
          </p>
        </div>
        {r.amount && (
          <div className="tk-ap-amount">
            <b>{r.amount}</b>
            {r.note && <small>{r.note}</small>}
          </div>
        )}
      </div>
      <div className="tk-ap-bottom">
        <ol className="tk-ap-steps" aria-label="Steps">
          {steps.map((s: any, k: number) => (
            <Fragment key={k}>
              {k > 0 && (
                <li className="tk-ap-sep" aria-hidden="true">
                  <Ico d="chevronRight" size={12} sw={2} />
                </li>
              )}
              <li className={cls("tk-ap-step", toneOfDot(s.dot) === "warn" && "is-warn")}>
                <span className="tk-step-av" style={{ "--tone": s.dot } as CSSProperties}>
                  <Avatar name={String(s.who)} size={22} />
                </span>
                <b>{isMe(String(s.who)) ? "You" : s.who}</b>
                <small>{s.state}</small>
              </li>
            </Fragment>
          ))}
        </ol>
        <div className="tk-ap-actions">
          <Btn size="sm" icon={<Ico d="eye" size={14} />} onClick={a.openWork}>
            {a.viewLabel}
          </Btn>
          {a.pending ? (
            <>
              <Btn size="sm" variant="ghost" onClick={() => onDecide(a, "declined")}>
                Decline
              </Btn>
              <Btn size="sm" variant="primary" icon={<Ico d="check" size={13} sw={2.2} />} onClick={() => onDecide(a, "approved")}>
                Approve
              </Btn>
            </>
          ) : (
            <Chip tone="ok" dot>
              Decided
            </Chip>
          )}
        </div>
      </div>
    </Card>
  );
}
