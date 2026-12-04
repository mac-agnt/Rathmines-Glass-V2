import type { CSSProperties } from "react";
import { Btn, IconBtn, Seg } from "../../components/ui";
import "../../styles/admin.css";
import "../../styles/settings-demo.css";

type Props = { v: any };

/* Settings › People & access › Add account: name, email and account type,
   plus building a new account type from scopes and grants. All state lives in
   v.admin.panel.people (PulseLogic). */

const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const PLUS = "M12 5v14 M5 12h14";

export default function PeopleAddPanel({ v }: Props) {
  const pm = v.admin?.panel?.people || {};
  const form = pm.form || {};
  const draft = pm.roleDraft || {};
  const roleChoices = list(pm.roleChoices);
  const scopes = list(pm.roleScopes);
  const grants = list(pm.roleGrants);
  const customs = list(pm.customRoles);
  const onScope = scopes.find((s) => /background:var\(--accent\)/.test(String(s.style)));

  return (
    <div className="ad-add">
      <div className="ad-add-grid">
        <label className="ad-field">
          <span>Name</span>
          <input className="ad-input" value={form.name ?? ""} onChange={pm.setName} placeholder="Full name" autoFocus />
        </label>
        <label className="ad-field">
          <span>Email</span>
          <input className="ad-input" type="email" value={form.email ?? ""} onChange={pm.setEmail} placeholder="name@example.ie" />
        </label>
      </div>

      <div className="ad-field">
        <span>Account type</span>
        <div className="ad-add-roles">
          <Seg
            size="sm"
            label="Account type"
            value={String(form.role || "")}
            onPick={(id) => roleChoices.find((r) => r.label === id)?.pick?.()}
            items={roleChoices.map((r) => ({ id: String(r.label), label: r.label }))}
          />
          {!pm.newRoleOpen && (
            <Btn variant="dashed" size="sm" icon={<Plus />} onClick={pm.openNewRole}>
              New type
            </Btn>
          )}
        </div>
      </div>

      {pm.newRoleOpen && (
        <div className="ad-newrole">
          <div className="ad-newrole-head">
            <b>New account type</b>
            <span>{pm.grantCount}</span>
          </div>
          <label className="ad-field">
            <span>Name</span>
            <input className="ad-input" value={draft.name ?? ""} onChange={pm.setRoleName} placeholder="For example, Site supervisor" autoFocus />
          </label>
          <div className="ad-field">
            <span>Scope</span>
            <div>
              <Seg
                size="sm"
                label="Scope"
                value={String(onScope?.label || draft.scope || "")}
                onPick={(id) => scopes.find((s) => s.label === id)?.pick?.()}
                items={scopes.map((s) => ({ id: String(s.label), label: s.label }))}
              />
            </div>
          </div>
          <div className="ad-field">
            <span>Permissions</span>
            <div className="ad-grants">
              {grants.map((g, i) => (
                <button
                  key={g.label}
                  type="button"
                  role="checkbox"
                  aria-checked={!!g.on}
                  className={g.on ? "ad-grant is-on" : "ad-grant"}
                  style={{ "--i": i } as CSSProperties}
                  onClick={g.toggle}
                >
                  <span className={g.on ? "ui-check is-on" : "ui-check"} aria-hidden="true">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                  <span>
                    <b>{g.label}</b>
                    <small>{g.meta}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="ad-newrole-foot">
            <span>Write and external actions still wait for an approval</span>
            <Btn size="sm" onClick={pm.closeNewRole}>
              Cancel
            </Btn>
            <Btn variant="primary" size="sm" disabled={!pm.canSaveRole} onClick={pm.saveRole}>
              Create type
            </Btn>
          </div>
        </div>
      )}

      {pm.hasCustomRoles && (
        <ul className="ad-customs" aria-label="Custom account types">
          {customs.map((r) => (
            <li key={r.name}>
              <b>{r.name}</b>
              <span>{r.scope}</span>
              <em>{r.grants}</em>
              <IconBtn label={"Remove " + r.name} onClick={r.remove}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12 M18 6 6 18" />
                </svg>
              </IconBtn>
            </li>
          ))}
        </ul>
      )}

      <div className="ad-add-foot">
        <span className="ad-add-note">Added for this session. Nobody is invited or emailed.</span>
        <Btn variant="primary" size="sm" disabled={!pm.canAdd} onClick={pm.addAccount}>
          Add to this demo
        </Btn>
      </div>
    </div>
  );
}

function Plus() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d={PLUS} />
    </svg>
  );
}
