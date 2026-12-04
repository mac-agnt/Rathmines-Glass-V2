import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import AgentFace from "../../components/AgentFace";
import { Btn, IconBtn, Seg } from "../../components/ui";
import AgentStudioTuneHero from "./AgentStudioTuneHero";
import AgentStudioNewHero from "./AgentStudioNewHero";
import AgentStudioPrompt from "./AgentStudioPrompt";
import AgentStudioTraining from "./AgentStudioTraining";
import "../../styles/agents.css";

type Props = { v: any };
type StepId = "sync" | "look" | "voice" | "job" | "tools" | "train" | "prompt";
type Step = { id: StepId; label: string };

/* Building walks forward; tuning jumps between sections. Both use the same pills. */
const NEW_STEPS: Step[] = [
  { id: "look", label: "Look" },
  { id: "voice", label: "Voice" },
  { id: "job", label: "Job" },
  { id: "tools", label: "Tools" },
  { id: "train", label: "Train" },
];
const TUNE_STEPS: Step[] = [
  { id: "sync", label: "Sync" },
  { id: "look", label: "Look" },
  { id: "voice", label: "Voice" },
  { id: "tools", label: "Tools" },
  { id: "prompt", label: "Prompt" },
];

const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const str = (x: unknown) => (x == null ? "" : String(x));
const sentence = (s: string) => {
  const t = s.trim().toLowerCase();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
};
/** The logic marks a picked chip with its accent-faint fill. */
const picked = (style: unknown) => str(style).includes("accent-faint");
const swatchOf = (style: unknown) => /background:\s*(#[0-9a-f]{3,8})/i.exec(str(style))?.[1];

const P = {
  x: "M6 6l12 12 M18 6 6 18",
  check: "m5 12.5 4.5 4.5L19 7.5",
  plus: "M12 5v14 M5 12h14",
  right: "M5 12h14 M13 6l6 6-6 6",
  chev: "m9 6 6 6-6 6",
};

function Icon({ d, size = 14, w = 2 }: { d: string; size?: number; w?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function Field({ title, meta, action, children }: { title: string; meta?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="ag-field">
      <div className="ag-field-head">
        <h3>{title}</h3>
        {meta && <span>{meta}</span>}
        {action}
      </div>
      {children}
    </section>
  );
}

/* Agent Studio: build a new agent or tune one. A centred sheet with stepper pills;
   every field writes through v the moment it changes, so steps are only views. */
export default function AgentStudio({ v }: Props) {
  const isNew = !!v.isNewAgent;
  const steps = isNew ? NEW_STEPS : TUNE_STEPS;
  const [step, setStep] = useState(0);
  const [left, setLeft] = useState<number[]>([]);
  const [leaving, setLeaving] = useState(false);
  const [sawTraining, setSawTraining] = useState(!!v.trainBusy);
  const body = useRef<HTMLDivElement>(null);
  const d = v.draftAgent || {};

  useEffect(() => {
    if (v.trainBusy) setSawTraining(true);
  }, [v.trainBusy]);
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [step]);

  const go = (i: number) => {
    if (i === step || i < 0 || i >= steps.length) return;
    setLeft((l) => (l.includes(step) ? l : [...l, step]));
    setStep(i);
  };
  const exit = (then: () => void) => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(then, 170);
  };
  const close = () => exit(() => v.closeBuilder());
  const save = () => exit(() => v.saveAgent());

  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const cur = steps[step];
  const last = step === steps.length - 1;
  const personalities = list(v.personalities);
  const answers = list(v.answerStyles);
  const skills = list(v.skills);
  const tints = list(v.tintChoices);

  return (
    <div className={cls("ag-studio", leaving && "is-leaving")}>
      <div className="ag-studio-scrim" onClick={close} />
      <div className="ag-studio-box" role="dialog" aria-modal="true" aria-label={isNew ? "New agent" : "Tune " + str(d.name)}>
        <header className="ag-studio-head">
          <span className="ag-studio-face">
            <AgentFace shape={d.shape} state={d.state} tint={d.tint} size={36} />
          </span>
          <div className="ag-studio-id">
            <input className="ag-studio-name" value={str(d.name)} onChange={v.setAgentName} placeholder="Name this agent" aria-label="Agent name" />
            <p className="ag-studio-hint">{sentence(str(v.builderHint))}</p>
          </div>
          <IconBtn label="Close" onClick={close}>
            <Icon d={P.x} size={13} w={2.4} />
          </IconBtn>
        </header>

        <nav className="ag-steps" aria-label={isNew ? "Steps" : "Sections"}>
          {steps.map((s, i) => {
            const done = left.includes(i) && i !== step;
            return (
              <Fragment key={s.id}>
                {i > 0 && <span className="ag-step-sep" aria-hidden="true" />}
                <button
                  type="button"
                  className={cls("ag-step", i === step && "is-on", done && "is-done")}
                  aria-current={i === step ? "step" : undefined}
                  onClick={() => go(i)}
                >
                  <i>{done ? <Icon d={P.check} size={11} w={3} /> : i + 1}</i>
                  {s.label}
                </button>
              </Fragment>
            );
          })}
        </nav>

        <div className="ag-studio-body" ref={body}>
          <div key={cur.id} className="ag-pane">
            {cur.id === "sync" && (
              <>
                <AgentStudioTuneHero v={v} />
                {sawTraining && <AgentStudioTraining v={v} />}
              </>
            )}

            {cur.id === "look" && (
              <div className="ag-look">
                <div className="ag-preview">
                  <span>
                    <AgentFace look="hero" own shape={d.shape} state={d.state} tint={d.tint} size={84} />
                  </span>
                  <b>{str(d.name) || "Unnamed agent"}</b>
                  <small>{d.shapeLabel}</small>
                </div>
                <div>
                  <Field title="Face" meta={d.shapeLabel}>
                    <div className="ag-face-grid" role="group" aria-label="Face">
                      {list(v.faceChoices).map((c) => (
                        <button key={c.shape} type="button" className="ag-face-opt" aria-pressed={c.shape === d.shape} aria-label={c.label} title={c.label} onClick={c.pick}>
                          <AgentFace shape={c.shape} state={c.state} tint={c.tint} size={34} />
                        </button>
                      ))}
                    </div>
                  </Field>
                  <Field title="Shell colour" meta="The status light keeps its own colour">
                    <div className="ag-swatches" role="group" aria-label="Shell colour">
                      {list(v.tintChoices).map((c) => (
                        <button
                          key={c.label}
                          type="button"
                          className="ag-swatch"
                          style={{ background: swatchOf(c.style) }}
                          aria-pressed={str(c.style).includes("2px solid")}
                          aria-label={c.label}
                          title={c.label}
                          onClick={c.pick}
                        />
                      ))}
                    </div>
                  </Field>
                </div>
              </div>
            )}

            {cur.id === "voice" && (
              <>
                <Field title="Personality">
                  <div>
                    <Seg
                      label="Personality"
                      value={str(personalities.find((p) => picked(p.style))?.label)}
                      onPick={(id) => personalities.find((p) => str(p.label) === id)?.pick()}
                      items={personalities.map((p) => ({ id: str(p.label), label: p.label }))}
                    />
                  </div>
                </Field>
                <Field title="How it carries itself" meta="A sentence or two, in plain words">
                  <textarea className="ag-textarea" value={str(d.persona)} onChange={v.setPersona} rows={3} placeholder="Describe how it should carry itself" aria-label="How it carries itself" />
                </Field>
                <Field title="How it answers">
                  <div>
                    <Seg
                      label="How it answers"
                      value={str(answers.find((a) => picked(a.style))?.label)}
                      onPick={(id) => answers.find((a) => str(a.label) === id)?.pick()}
                      items={answers.map((a) => ({ id: str(a.label), label: a.label }))}
                    />
                  </div>
                </Field>
              </>
            )}

            {cur.id === "job" && <AgentStudioNewHero v={v} />}

            {cur.id === "tools" && (
              <Field
                title="Tools it can use"
                meta={v.skillCount}
                action={
                  <Btn size="sm" variant="ghost" onClick={v.grantAllSkills}>
                    {v.grantAllSkillsLabel}
                  </Btn>
                }
              >
                <div className="ag-chips" role="group" aria-label="Tools">
                  {skills.map((s) => {
                    const on = picked(s.style);
                    return (
                      <button key={s.label} type="button" className="ag-chip-btn" aria-pressed={on} onClick={s.toggle}>
                        <Icon d={on ? P.check : P.plus} size={12} w={on ? 2.8 : 2.2} />
                        {s.label}
                      </button>
                    );
                  })}
                </div>
                <p className="ag-note">It reads the whole ontology either way. Anything with an effect still waits for your yes.</p>
              </Field>
            )}

            {cur.id === "train" && (
              <>
                <AgentStudioTraining v={v} />
                <Field title="Before you create it" meta="Pick a line to change it">
                  <div className="ag-review">
                    {[
                      { id: "look", k: "Look", val: [d.shapeLabel, tints.find((t) => str(t.style).includes("2px solid"))?.label].filter(Boolean).join(" · ") },
                      { id: "voice", k: "Voice", val: [personalities.find((p) => picked(p.style))?.label, answers.find((a) => picked(a.style))?.label].filter(Boolean).join(" · ") },
                      { id: "job", k: "Job", val: str(v.taskCount) },
                      { id: "tools", k: "Tools", val: str(v.skillCount) },
                    ].map((r) => (
                      <button key={r.id} type="button" className="ag-review-row" onClick={() => go(steps.findIndex((s) => s.id === r.id))}>
                        <span>{r.k}</span>
                        <b>{r.val}</b>
                        <Icon d={P.chev} size={13} w={2.2} />
                      </button>
                    ))}
                  </div>
                </Field>
              </>
            )}

            {cur.id === "prompt" && <AgentStudioPrompt v={v} />}
          </div>
        </div>

        <footer className="ag-studio-foot">
          <p>{v.builderFooter}</p>
          <Btn variant="ghost" onClick={close}>
            Cancel
          </Btn>
          {isNew && step > 0 && <Btn onClick={() => go(step - 1)}>Back</Btn>}
          {isNew && !last ? (
            <Btn variant="primary" onClick={() => go(step + 1)}>
              Continue
              <Icon d={P.right} size={13} />
            </Btn>
          ) : (
            <Btn variant="primary" onClick={save}>
              {v.saveLabel}
            </Btn>
          )}
        </footer>
      </div>
    </div>
  );
}
