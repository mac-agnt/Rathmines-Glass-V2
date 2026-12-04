import { useRef, useState, type CSSProperties, type DragEvent } from "react";
import { Avatar, Btn, Chip, Empty, PageHead, Seg, type Tone } from "../../../../components/ui";
import { usePersist } from "../../../../components/usePersist";
import { Ico } from "../Ico";
import { Modal } from "./AdoptModal";
import * as M from "./model";
import { Sim } from "../../../../ops/ui";

const FILTERS: [M.Filter, string][] = [["all", "All"], ["waiting", "Waiting"], ["signed", "Signed"], ["drafts", "Drafts"]];
const EMPTY: Record<M.Filter, [string, string]> = {
  all: ["Nothing sent yet", "Drop a PDF above to send your first envelope."],
  waiting: ["Nothing waiting", "Envelopes sit here until everyone has signed."],
  signed: ["Nothing signed yet", "Completed envelopes are kept here and filed in Canvas."],
  drafts: ["No drafts", "Drop a PDF above to start one."],
};
/* pillOf's classes, in the chip tones of the ui primitives. */
const TONE: Record<string, Tone> = { "": "neutral", ok: "ok", bad: "bad", accent: "info", "sg-turn": "accent" };

export function StatusPill({ env }: { env: M.Envelope }) {
  const [cls, , label] = M.pillOf(env);
  return <Chip tone={TONE[cls] ?? "neutral"} dot className={cls === "sg-turn" ? "sg-turn" : undefined}>{label}</Chip>;
}

export function SignList({ v, list }: { v: any; list: M.Envelope[] }) {
  const [filter, setFilter] = usePersist<M.Filter>(M.K.filter, "all");
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const count = (f: M.Filter) => list.filter((e) => match(e, f)).length;
  const shown = list.filter((e) => match(e, filter));
  const waiting = M.waitingCount(list);
  const mine = list.filter(M.isMyTurn).length;
  const signed = count("signed");

  const take = async (file?: File | null) => {
    if (!file || busy) return;
    setBusy(true);
    const err = await M.fromFile(file);
    setBusy(false);
    if (err) M.toast(err);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer.files?.[0]);
  };
  const onOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (!over) setOver(true);
  };
  const onLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
  };

  return (
    <>
      <PageHead
        title="Signatures"
        sub={
          <>
            {waiting ? `${waiting} waiting for signatures` : "Nothing waiting for signatures"}
            {mine ? `, ${mine} on you` : ""}
            {` · ${signed} signed. Signed copies are filed in Canvas.`}
          </>
        }
        actions={<><Sim>Signatures and emails simulated</Sim><Btn icon={<Ico d="folder" size={15} />} onClick={() => M.openSignedFolder(v)}>Signed documents</Btn></>}
      />

      <div className={"sg-drop" + (over ? " is-over" : "")} onDragOver={onOver} onDragEnter={onOver} onDragLeave={onLeave} onDrop={onDrop}>
        <span className="sg-drop-tile"><Ico d="signDoc" size={22} sw={1.6} /></span>
        <div className="sg-drop-text">
          <h2>{over ? "Drop it to start an envelope" : "Drop a PDF here to send it for signature"}</h2>
          <p>Quotations, work orders and supplier orders, up to 40 MB. A photo of a page works too. The file stays in this browser.</p>
        </div>
        <div className="sg-drop-actions">
          <Btn variant="primary" icon={<Ico d="upload" size={15} />} onClick={() => input.current?.click()} disabled={busy}>
            {busy ? "Reading file" : "Choose a file"}
          </Btn>
          <Btn variant="ghost" icon={<Ico d="folder" size={15} />} onClick={() => setPicking(true)}>From Canvas</Btn>
        </div>
        <input
          ref={input} type="file" accept=".pdf,application/pdf,image/*" hidden
          onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }}
        />
      </div>

      <section className="ui-card is-flush sg-list" aria-label="Sent envelopes">
        <div className="sg-list-bar">
          <h2>Sent</h2>
          <span className="sg-list-meta">{list.length}</span>
          <div className="ui-spacer" />
          <Seg
            size="sm"
            label="Filter envelopes"
            value={filter}
            onPick={(id) => setFilter(id as M.Filter)}
            items={FILTERS.map(([id, label]) => ({ id, label, count: count(id) }))}
          />
        </div>
        <div className="ui-table sg-table">
          <div className="ui-tr is-head">
            <span>Envelope</span>
            <span className="sg-hide-sm">Signers</span>
            <span>Status</span>
            <span className="sg-hide-sm">Last activity</span>
            <span />
          </div>
          {shown.map((e, i) => (
            <button key={e.id} className="ui-tr is-click sg-row" style={{ ["--i" as string]: Math.min(i, 12) } as CSSProperties} onClick={() => M.openEnv(e.id)}>
              <span className="sg-doc">
                <span className="sg-tile"><Ico d={e.doc.kind === "image" ? "image" : "page"} size={17} /></span>
                <span className="sg-doc-text">
                  <b>{e.title}</b>
                  <small>{e.signers.length ? e.signers.map((s) => s.name).join(", ") : "No signers yet"}</small>
                </span>
              </span>
              <span className="sg-signers sg-hide-sm">
                {e.signers.length ? (
                  <span className="ui-av-stack">
                    {e.signers.slice(0, 4).map((s) => <Avatar key={s.id} name={s.name} color={s.color} size={26} />)}
                    {e.signers.length > 4 && <span className="ui-av ui-av-more" style={{ width: 26, height: 26 }}>+{e.signers.length - 4}</span>}
                  </span>
                ) : (
                  <span className="sg-none">None yet</span>
                )}
              </span>
              <span className="sg-status"><StatusPill env={e} /></span>
              <span className="sg-row-time sg-hide-sm">{M.rowTime(e)}</span>
              <Ico d="chevronRight" size={16} className="sg-chev" />
            </button>
          ))}
          {!shown.length && (
            <Empty icon={<Ico d={filter === "signed" ? "check" : filter === "waiting" ? "hourglass" : "signDoc"} size={18} />} title={EMPTY[filter][0]} sub={EMPTY[filter][1]} />
          )}
        </div>
      </section>

      {picking && (
        <Modal title="Choose from Canvas" sub="Documents you can send for signature." onClose={() => setPicking(false)}>
          <div className="sg-picks">
            {M.PICKS.map((p) => (
              <button key={p.name} className="sg-pick" onClick={() => { setPicking(false); M.fromPick(p); }}>
                <span className="sg-tile"><Ico d="page" size={17} /></span>
                <span className="sg-doc-text">
                  <b>{p.name}</b>
                  <small>{p.where} · {p.meta}</small>
                </span>
                <Ico d="chevronRight" size={15} className="sg-chev" />
              </button>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

function match(e: M.Envelope, f: M.Filter) {
  if (f === "all") return true;
  if (f === "drafts") return e.status === "draft";
  return e.status === f;
}
