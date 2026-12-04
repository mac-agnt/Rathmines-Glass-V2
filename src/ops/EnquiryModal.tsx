/* The fast phone-enquiry form, usable mid-call. Opened from anywhere. */
import { useMemo, useState } from "react";
import { Btn } from "../components/ui";
import { BRANDS } from "./fixtures";
import { actions, classify, findDuplicate, openCustomer, openJob, setUi, useOps, type EnquiryForm } from "./store";
import { personName } from "./selectors";
import { cx, Field, Modal } from "./ui";
import type { BrandId, Urgency } from "./types";

const SERVICES = ["Emergency glazing", "Double glazing", "Triple glazing", "Mirrors", "Heritage slim glazing", "Stained glass", "Tabletops", "Balustrades", "Bespoke glazing", "Repair"];
const BLANK: EnquiryForm = { name: "", phone: "", email: "", location: "", service: "Repair", brand: "RG", urgency: "standard", availability: "", body: "", channel: "phone" };

export default function EnquiryModal() {
  const { ui } = useOps();
  return ui.enquiryForm ? <Form /> : null;
}

function Form() {
  const { data: d, ui: { persona } } = useOps();
  const [f, setF] = useState<EnquiryForm>(BLANK);
  const [pinned, setPinned] = useState({ urgency: false, service: false, brand: false });
  const [tried, setTried] = useState(false);
  const hint = useMemo(() => classify(f.body), [f.body]);
  const urgency = pinned.urgency || !f.body ? f.urgency : hint.urgency;
  const service = pinned.service || !f.body ? f.service : hint.service;
  const brand: BrandId = pinned.brand ? f.brand : service === "Mirrors" ? "MD" : service === "Heritage slim glazing" ? "SG" : "RG";
  const value: EnquiryForm = { ...f, urgency, service, brand };
  const dup = findDuplicate(d, f);
  const missing = { name: !f.name.trim(), phone: !f.phone.trim() && !f.email.trim(), body: !f.body.trim() };
  const close = () => setUi({ enquiryForm: false });
  const set = (patch: Partial<EnquiryForm>) => setF((x) => ({ ...x, ...patch }));
  const save = (convert: boolean) => {
    setTried(true);
    if (missing.name || missing.phone || missing.body) return;
    const res = actions.logEnquiry(value, convert);
    if (!res) return;
    close();
    if (res.jobId) openJob(res.jobId);
  };
  return (
    <Modal
      title="New enquiry" sub="Take it while they are on the line." onClose={close} width={720}
      footer={<><Btn variant="ghost" onClick={close}>Cancel</Btn><Btn onClick={() => save(false)}>Log enquiry</Btn><Btn variant="primary" onClick={() => save(true)}>Log and create job</Btn></>}
    >
      <div className="op-form">
        <Field label="Caller name" error={tried && missing.name ? "Needed" : undefined}><input autoFocus value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Phone" error={tried && missing.phone ? "A phone or email is needed" : undefined}><input type="tel" inputMode="tel" value={f.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
        <Field label="Email"><input type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} /></Field>
        <Field label="Address and area"><input value={f.location} onChange={(e) => set({ location: e.target.value })} placeholder="12 Castlewood Avenue, Rathmines" /></Field>
        <Field label="What happened or what they need" wide error={tried && missing.body ? "Needed" : undefined} hint={f.body ? hint.why : undefined}><textarea rows={3} value={f.body} onChange={(e) => set({ body: e.target.value })} /></Field>
        <Field label="Service"><select value={service} onChange={(e) => { set({ service: e.target.value }); setPinned((p) => ({ ...p, service: true })); }}>{SERVICES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Brand"><select value={brand} onChange={(e) => { set({ brand: e.target.value as BrandId }); setPinned((p) => ({ ...p, brand: true })); }}>{Object.entries(BRANDS).map(([id, b]) => <option key={id} value={id}>{b.name}</option>)}</select></Field>
        <Field label="Urgency"><select className={cx(urgency === "emergency" && "is-bad")} value={urgency} onChange={(e) => { set({ urgency: e.target.value as Urgency }); setPinned((p) => ({ ...p, urgency: true })); }}><option value="standard">Standard</option><option value="urgent">Urgent</option><option value="emergency">Emergency: open or unsafe</option></select></Field>
        <Field label="Availability"><input value={f.availability} onChange={(e) => set({ availability: e.target.value })} placeholder="Mornings, or any time today" /></Field>
      </div>
      {dup && (
        <div className="op-callout is-warn" style={{ marginTop: 12 }}>
          <div><b>Looks like {dup.name}</b><p>The enquiry will be added to that record, not a new one.</p></div>
          <Btn size="sm" onClick={() => { close(); openCustomer(dup.id); }}>Open record</Btn>
        </div>
      )}
      <p className="op-dim" style={{ marginTop: 10 }}>Owner: {personName(persona)}.</p>
    </Modal>
  );
}
