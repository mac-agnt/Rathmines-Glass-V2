import { Fragment, useEffect, useState, type CSSProperties } from "react";
import { Avatar, Btn, Card, Chip, IconBtn, PageHead } from "../../../../components/ui";
import { usePersist } from "../../../../components/usePersist";
import { PEOPLE as STAFF } from "../../../../ops/fixtures";
import { useOps } from "../../../../ops/store";
import { Sim } from "../../../../ops/ui";
import { Ico, type IcoName } from "../Ico";
import { AdoptModal, Modal } from "./AdoptModal";
import { DocView } from "./Paper";
import { StatusPill } from "./SignList";
import * as M from "./model";

const TOOLS: [M.FieldType, IcoName][] = [
  ["signature", "pen"], ["initials", "text"], ["date", "calendar"], ["name", "user"], ["text", "text"], ["checkbox", "checkbox"],
];
const reduced = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const sc = (color?: string) => (color ? ({ "--sc": color, "--scs": M.soft(color, 0.14) } as CSSProperties) : undefined);

export function EnvelopeView({ env, v }: { env: M.Envelope; v: any }) {
  const [mySig, setMySig] = usePersist<M.MySig | null>(M.K.mySig, null);
  const [armed, setArmed] = useState<M.FieldType | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [signing, setSigning] = useState(false);
  const [adopt, setAdopt] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const [ask, setAsk] = useState<null | "void" | "discard">(null);

  const draft = env.status === "draft";
  const me = env.signers.find((s) => s.me);
  const myTurn = M.isMyTurn(env);
  const required = me ? env.fields.filter((f) => f.signer === me.id && f.type !== "checkbox") : [];
  const done = required.filter((f) => f.value).length;
  const current = env.signers.find((s) => s.id === active) ?? env.signers[0];
  const reason = draft ? M.sendReason(env) : null;
  const pending = env.signers.filter((s) => s.state !== "signed");

  useEffect(() => { if (env.id === M.LIVE) M.armLive(); }, [env.id]);
  useEffect(() => { if (!myTurn) setSigning(false); }, [myTurn]);
  useEffect(() => {
    if (!armed) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setArmed(null); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [armed]);

  /* The next field of yours that still needs filling, read fresh from the store. */
  const nextOpen = () => {
    const e = M.findEnv(env.id), meId = e?.signers.find((s) => s.me)?.id;
    return e?.fields.find((f) => f.signer === meId && f.type !== "checkbox" && !f.value)?.id;
  };
  const jump = (fid?: string) => {
    if (!fid) return;
    setHot(fid);
    document.querySelector(`[data-fid="${fid}"]`)?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "center" });
  };
  const later = (fn: () => void) => window.setTimeout(fn, 60);
  const start = () => { setSigning(true); later(() => jump(nextOpen())); };
  const finish = () => { M.finishMine(env.id); setSigning(false); setHot(null); setEditing(null); };
  const adopted = (sig: M.MySig) => { setMySig(sig); M.fillMine(env.id, sig); setAdopt(false); later(() => jump(nextOpen())); };
  const clickField = (f: M.Field) => {
    if (!signing || !me || f.signer !== me.id) return;
    setHot(f.id);
    if (f.type === "signature" || f.type === "initials") {
      if (mySig && !f.value) { M.fillMine(env.id, mySig); later(() => jump(nextOpen())); }
      else setAdopt(true);
      return;
    }
    if (f.type === "text") { setEditing(f.id); return; }
    const val = f.type === "date" ? M.fmtDate(Date.now()) : f.type === "name" ? me.name : "x";
    M.setFieldValue(env.id, f.id, f.value ? undefined : val);
  };
  const place = (page: number, x: number, y: number) => {
    if (!armed || !current) return;
    M.placeField(env.id, { id: M.uid("f"), signer: current.id, type: armed, page, x, y });
    setArmed(null);
  };

  const src = env.doc;
  const docLabel = src.kind === "seed" ? "2 pages" : src.kind === "pdf" ? `${src.file} · ${src.pages} ${src.pages === 1 ? "page" : "pages"}` : src.file;
  const when = draft ? `Edited ${M.ago(env.editedAt)}` : env.status === "waiting" ? `Sent ${M.ago(env.sentAt ?? env.editedAt)}`
    : env.status === "signed" ? `Completed ${M.fmtDay(env.doneAt ?? env.editedAt)}` : `Voided ${M.ago(env.editedAt)}`;
  const firstPending = pending.find((s) => !s.me);

  return (
    <>
      <Btn size="sm" variant="ghost" className="sg-back" icon={<Ico d="back" size={14} />} onClick={() => M.openEnv(null)}>Signatures</Btn>
      <PageHead
        title={draft ? (
          <input
            className="sg-title-input" value={env.title} aria-label="Envelope name"
            onChange={(e) => M.rename(env.id, e.target.value)}
            onBlur={(e) => { if (!e.target.value.trim()) M.rename(env.id, "Untitled envelope"); }}
          />
        ) : env.title}
        sub={
          <span className="sg-env-meta">
            <StatusPill env={env} />
            {!draft && <><span>Envelope {env.code}</span><i className="sg-dot" /></>}
            <span>{docLabel}</span>
            <i className="sg-dot" />
            <span>{when}</span>
            <Sim>Signatures and emails simulated</Sim>
          </span>
        }
        actions={<>
          {draft && <>
            {reason && <span className="sg-reason" role="status">{reason}</span>}
            <Btn variant="ghost" className="sg-quiet-bad" onClick={() => setAsk("discard")}>Discard</Btn>
            <Btn variant="primary" icon={<Ico d="send" size={14} />} disabled={!!reason} onClick={() => M.send(env.id)}>Send for signature</Btn>
          </>}
          {env.status === "waiting" && <>
            <Btn variant="ghost" className="sg-quiet-bad" onClick={() => setAsk("void")}>Void</Btn>
            {firstPending && <Btn icon={<Ico d="bell" size={14} />} onClick={() => M.remind(env.id)}>Remind</Btn>}
          </>}
          {env.status === "signed" && <Btn variant="primary" icon={<Ico d="download" size={14} />} onClick={() => M.download(env)}>Download</Btn>}
        </>}
      />

      {draft && (
        <div className={"sg-banner" + (armed ? " accent" : "")}>
          <Ico d={armed ? "plus" : "pen"} size={15} />
          <span className="sg-banner-text">
            {armed && current
              ? <>Click the page to place <b>{M.LABEL[armed]}</b> for <b>{current.name}</b>. Esc to cancel.</>
              : env.signers.length
                ? "Pick a field on the right, then click the page to place it. Drag a field to move it."
                : "Add who needs to sign, then place their fields on the page."}
          </span>
        </div>
      )}
      {myTurn && !signing && (
        <div className="sg-banner accent">
          <Ico d="pen" size={15} />
          <span className="sg-banner-text"><b>Your turn to sign.</b> {required.length} {required.length === 1 ? "field needs" : "fields need"} you.</span>
          <Btn size="sm" variant="primary" icon={<Ico d="pen" size={13} />} onClick={start}>Start signing</Btn>
        </div>
      )}
      {myTurn && signing && (
        <div className="sg-banner accent is-sticky">
          <Ico d="pen" size={15} />
          <span className="sg-banner-text">
            <span className="ui-bar sg-progress" aria-hidden="true"><i><b style={{ width: (required.length ? (done / required.length) * 100 : 0) + "%" }} /></i></span>
            <b>{done} of {required.length}</b> done.
            {mySig && <> <button className="sg-link" onClick={() => setAdopt(true)}>Change signature</button></>}
          </span>
          <Btn size="sm" variant="ghost" onClick={() => { setSigning(false); setHot(null); }}>Stop</Btn>
          <Btn size="sm" onClick={() => jump(nextOpen())} disabled={done === required.length}>Next field</Btn>
          <Btn size="sm" variant="primary" icon={<Ico d="check" size={13} />} onClick={finish} disabled={done < required.length}>Finish</Btn>
        </div>
      )}
      {env.status === "waiting" && !myTurn && (
        <div className="sg-banner">
          <Ico d="hourglass" size={15} />
          <span className="sg-banner-text">
            Waiting on <b>{M.names(pending)}</b>.{" "}
            {firstPending?.viewedAt ? `${firstPending.name.split(" ")[0]} opened it ${M.ago(firstPending.viewedAt)}.` : "Not opened yet."}
          </span>
        </div>
      )}
      {env.status === "signed" && (
        <div className="sg-banner ok">
          <Ico d="check" size={15} />
          <span className="sg-banner-text">
            <b>Completed {M.fmtStamp(env.doneAt ?? env.editedAt)}.</b> The signed copy is filed in{" "}
            <button className="sg-link" onClick={() => M.openSignedFolder(v)}>Canvas › Signed documents</button>.
          </span>
        </div>
      )}
      {env.status === "voided" && (
        <div className="sg-banner bad"><Ico d="x" size={15} /><span className="sg-banner-text">Voided. Signers can no longer open this envelope.</span></div>
      )}

      <div className="sg-env">
        <div className="sg-docs">
          <DocView
            env={env} mode={draft ? "prepare" : signing ? "sign" : "view"} armed={draft ? armed : null} hot={hot} editing={editing}
            onPlace={place} onField={clickField}
            onMove={(fid, x, y) => M.moveField(env.id, fid, x, y)}
            onRemove={(fid) => M.removeField(env.id, fid)}
            onEdit={(fid, val) => { M.setFieldValue(env.id, fid, val || undefined); setEditing(null); }}
          />
        </div>

        <aside className="sg-panel">
          {draft ? (
            <>
              <Card title="Signers" actions={<span className="sg-count">{env.signers.length}</span>} className="sg-sec" style={{ ["--i" as string]: 0 } as CSSProperties}>
                {env.signers.map((s) => (
                  <div
                    key={s.id} role="button" tabIndex={0} style={sc(s.color)}
                    aria-pressed={s.id === current?.id}
                    className={"sg-signer" + (s.id === current?.id ? " is-active" : "")}
                    onClick={() => setActive(s.id)} onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === "Enter") setActive(s.id); }}
                  >
                    <Avatar name={s.name} color={s.color} size={28} />
                    <span className="sg-who"><b>{s.name}{s.me ? " (you)" : ""}</b><span>{s.email}</span></span>
                    <span className="sg-nfields" title="Fields placed">{env.fields.filter((f) => f.signer === s.id).length}</span>
                    <IconBtn label={`Remove ${s.name}`} className="sg-ghost"
                      onClick={(e) => { e.stopPropagation(); M.removeSigner(env.id, s.id); }}>
                      <Ico d="x" size={12} />
                    </IconBtn>
                  </div>
                ))}
                <AddSigner env={env} onAdded={setActive} />
              </Card>
              <Card title="Fields" meta={current ? <>Placing for <b style={{ color: current.color }}>{current.name}</b>. Pick a field, then click the page.</> : "Add a signer first."} className="sg-sec" style={{ ["--i" as string]: 1 } as CSSProperties}>
                <div className="sg-palette" style={sc(current?.color)}>
                  {TOOLS.map(([t, icon]) => (
                    <button key={t} className="sg-tool" aria-pressed={armed === t} disabled={!current} onClick={() => setArmed(armed === t ? null : t)}>
                      <Ico d={icon} size={14} />{M.LABEL[t]}
                    </button>
                  ))}
                </div>
              </Card>
              <Card title={<label htmlFor="sg-msg">Message to signers</label>} className="sg-sec" style={{ ["--i" as string]: 2 } as CSSProperties}>
                <textarea id="sg-msg" className="sg-input sg-msg" rows={4} value={env.message} onChange={(e) => M.setMessage(env.id, e.target.value)} />
              </Card>
            </>
          ) : (
            <>
              <Card
                title="Signers"
                meta={`${env.signers.length - pending.length} of ${env.signers.length} signed`}
                className="sg-sec"
                style={{ ["--i" as string]: 0 } as CSSProperties}
              >
                <span className="ui-bar sg-progress" aria-hidden="true">
                  <i><b style={{ width: (env.signers.length ? ((env.signers.length - pending.length) / env.signers.length) * 100 : 0) + "%" }} /></i>
                </span>
                {env.signers.map((s) => (
                  <div key={s.id} className="sg-prog">
                    <Avatar name={s.name} color={s.color} size={28} />
                    <span className="sg-who">
                      <b>{s.name}{s.me ? " (you)" : ""}</b>
                      <span>{s.signedAt ? `Signed ${M.fmtDay(s.signedAt)}, ${M.fmtTime(s.signedAt)}` : s.viewedAt ? `Viewed ${M.ago(s.viewedAt)}` : env.status === "voided" ? "Did not sign" : "Not opened yet"}</span>
                    </span>
                    <Chip tone={s.state === "signed" ? "ok" : s.state === "viewed" ? "info" : "neutral"} dot>
                      {s.state === "signed" ? "Signed" : s.state === "viewed" ? "Viewed" : "Waiting"}
                    </Chip>
                  </div>
                ))}
              </Card>
              {env.message && (
                <Card title="Message" className="sg-sec" style={{ ["--i" as string]: 1 } as CSSProperties}>
                  <p className="sg-quote">{env.message}</p>
                </Card>
              )}
              <Card title="Activity" meta={`${env.audit.length} events, newest first`} className="sg-sec" style={{ ["--i" as string]: 2 } as CSSProperties}>
                <ol className="sg-audit">
                  {[...env.audit].reverse().map((a, i) => (
                    <li key={`${a.at}-${i}`}>
                      <span>{a.text}<small>{M.fmtStamp(a.at)}{a.where ? ` · ${a.where}` : ""}</small></span>
                    </li>
                  ))}
                </ol>
              </Card>
              {env.status === "signed" && (
                <Card
                  title={<span className="sg-cert-title"><Ico d="shield" size={15} />Certificate (simulated)</span>}
                  className="sg-sec sg-cert"
                  style={{ ["--i" as string]: 3 } as CSSProperties}
                >
                  <dl>
                    <dt>Envelope</dt><dd>{env.code}</dd>
                    <dt>Completed</dt><dd>{M.fmtStamp(env.doneAt ?? env.editedAt)}</dd>
                    {env.signers.map((s) => (
                      <Fragment key={s.id}>
                        <dt>{s.name}</dt>
                        <dd>{s.signedAt ? M.fmtStamp(s.signedAt) : ""}<br />{M.whereOf(s)}</dd>
                      </Fragment>
                    ))}
                    <dt>Demo ref</dt><dd className="sg-hash">{env.hash}</dd>
                  </dl>
                </Card>
              )}
              <div className="sg-detail">Envelope {env.code} · {docLabel}</div>
            </>
          )}
        </aside>
      </div>

      {adopt && <AdoptModal onClose={() => setAdopt(false)} onAdopt={adopted} />}
      {ask && (
        <Modal
          narrow alert onClose={() => setAsk(null)}
          title={ask === "void" ? "Void this envelope?" : "Discard this draft?"}
          sub={ask === "void" ? "Signers can no longer open it, and anything already signed stays on the record. This can't be undone." : "The draft, its signers and fields are removed. This can't be undone."}
          foot={<>
            <Btn onClick={() => setAsk(null)} autoFocus>Cancel</Btn>
            <Btn variant="danger" onClick={() => { const which = ask; setAsk(null); if (which === "void") M.voidEnv(env.id); else M.discard(env.id); }}>
              {ask === "void" ? "Void envelope" : "Discard draft"}
            </Btn>
          </>}
        />
      )}
    </>
  );
}

function AddSigner({ env, onAdded }: { env: M.Envelope; onAdded: (id: string) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const { data } = useOps();
  /* Suggestions: the team, then customers on the job records. [name, email, who they are] */
  const people: string[][] = [
    ...STAFF.map((p) => [p.name, `${p.id}@rathminesglass.example.ie`, p.role]),
    ...data.customers.map((c) => [c.name, c.email, "Customer"]),
  ];
  const hasMe = env.signers.some((s) => s.me);
  const pickName = (val: string) => {
    setName(val);
    const c = people.find((x) => x[0] === val);
    if (c) setEmail(c[1]);
  };
  const add = (n: string, em: string) => {
    if (!n) return setErr("Add a name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return setErr("Add a valid email address.");
    if (env.signers.some((s) => s.email.toLowerCase() === em.toLowerCase())) return setErr(`${n} is already on this envelope.`);
    onAdded(M.addSigner(env.id, n, em));
    setName("");
    setEmail("");
    setErr("");
  };
  return (
    <form className="sg-add" onSubmit={(e) => { e.preventDefault(); add(name.trim(), email.trim()); }}>
      <div>
        <label className="sg-label" htmlFor="sg-add-name">Name</label>
        <input id="sg-add-name" className="sg-input" list="sg-people" value={name} onChange={(e) => pickName(e.target.value)} autoComplete="off" />
      </div>
      <div>
        <label className="sg-label" htmlFor="sg-add-email">Email</label>
        <input id="sg-add-email" className="sg-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
      </div>
      {err && <div className="sg-err" role="alert">{err}</div>}
      <div className="sg-add-row">
        <Btn type="submit" size="sm" icon={<Ico d="plus" size={13} />}>Add signer</Btn>
        {!hasMe && <Btn size="sm" variant="ghost" onClick={() => add(M.ME.name, M.ME.email)}>Add yourself</Btn>}
      </div>
      <datalist id="sg-people">{people.map((c) => <option key={c[1]} value={c[0]}>{c[2]}</option>)}</datalist>
    </form>
  );
}
