import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Btn, Card, Check, Chip } from "../../../../components/ui";
import { TrendChart } from "../charts";
import * as M from "../model";
import { TickGauge, Waterfall, type Step } from "../viz";
import { sum, type AreaProps } from "./types";

const AGE_TONES = ["var(--c)", "color-mix(in oklab, var(--c) 55%, var(--warn))", "var(--warn)", "var(--bad)"];

/* Count a number up or down to its new value. */
function useTween(target: number, ms = 600) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      const x = a + (target - a) * e;
      setV(x);
      from.current = x;
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

const eur = (n: number) => "€" + Math.round(n).toLocaleString("en-IE");
const eurK = (n: number) => "€" + (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";

/* Finance: where the month's cash went, a chase simulator that projects what
   comes back if you chase who, and margin against where it should sit. */
export default function Finance({ a, color, series }: AreaProps) {
  const fmt = M.fmtFor(a.chartUnit);
  const collected = M.parseNum(a.metrics[0]?.[1] || "0");
  const margin = parseFloat(a.metrics[2]?.[1] || "0");
  const month = series.labels[series.labels.length - 1];

  const steps: Step[] = [
    { label: "Opening", value: collected * 0.5, total: true },
    { label: "Collected", value: collected },
    { label: "Suppliers", value: -collected * 0.485 },
    { label: "Wages", value: -collected * 0.261 },
    { label: "Overheads", value: -collected * 0.086 },
    { label: "VAT", value: -collected * 0.061 },
  ];
  const closing = steps.reduce((t, s) => (s.total ? s.value : t + s.value), 0);
  steps.push({ label: "Closing", value: closing, total: true });

  const debtors = a.table.map((r) => ({ name: r[0], bal: M.parseNum(r[1]), age: parseInt(r[3], 10) || 30 }));
  const [chase, setChase] = useState<Record<string, boolean>>(() => (debtors[0] ? { [debtors[0].name]: true } : {}));
  const [days, setDays] = useState(30);
  const [sent, setSent] = useState(0);
  const odds = (age: number, chased: boolean) => {
    const base = Math.max(0.3, Math.min(0.92, 0.95 - age / 210));
    const time = Math.min(1, Math.pow(days / 30, 0.45));
    return base * time * (chased ? 1 : 0.38);
  };
  const projected = sum(debtors.map((d) => d.bal * odds(d.age, !!chase[d.name])));
  const baseline = sum(debtors.map((d) => d.bal * odds(d.age, false)));
  const shown = useTween(projected);
  const picked = debtors.filter((d) => chase[d.name]).length;

  const ages = a.split.map((s) => M.parseNum(s[1]));
  const ageTot = sum(ages) || 1;

  return (
    <>
      <div className="ma-row ma-row-a">
        <Card title="Where the month's cash went" meta={`Opening to closing, ${month}`} style={{ "--i": 0 } as CSSProperties} actions={<Chip tone={closing >= steps[0].value ? "ok" : "warn"} dot>{closing >= steps[0].value ? "Closing up" : "Closing down"} {eurK(Math.abs(closing - steps[0].value))}</Chip>}>
          <Waterfall steps={steps} fmt={eurK} color={color} />
        </Card>

        <Card title="Chase simulator" meta="Pick who to chase. Pulse projects what comes back." style={{ "--i": 1 } as CSSProperties}>
          <div className="ma-age" aria-label={a.splitTitle}>
            {a.split.map((s, i) => (
              <i key={s[0]} style={{ flex: ages[i] / ageTot, background: AGE_TONES[i] || "var(--neutral)" }} title={`${s[0]}: ${s[1]}`} />
            ))}
          </div>
          <div className="ma-age-keys">
            {a.split.map((s, i) => (
              <span key={s[0]}>
                <i style={{ background: AGE_TONES[i] || "var(--neutral)" }} />
                {s[0]} <b>{s[1]}</b>
              </span>
            ))}
          </div>
          <div className="ma-chase">
            {debtors.map((d) => (
              <label key={d.name} className={chase[d.name] ? "is-on" : undefined}>
                <Check checked={!!chase[d.name]} onChange={(on) => setChase((c) => ({ ...c, [d.name]: on }))} label={"Chase " + d.name} />
                <span className="ma-chase-who">
                  <b>{d.name}</b>
                  <small>{d.age} days old</small>
                </span>
                <span className="ma-num">{eur(d.bal)}</span>
              </label>
            ))}
          </div>
          <div className="ma-range">
            <span>Within</span>
            <input type="range" min={7} max={60} step={1} value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Days ahead" />
            <b>{days} days</b>
          </div>
          <div className="ma-proj">
            <div>
              <span>Back in {days} days</span>
              <b>{eur(shown)}</b>
              <small>+{eur(projected - baseline)} from chasing</small>
            </div>
            <Btn variant="primary" size="sm" disabled={!picked} onClick={() => setSent(picked)}>
              Draft {picked || ""} reminder{picked === 1 ? "" : "s"}
            </Btn>
          </div>
          {sent > 0 && (
            <p className="ma-flash">
              {sent} reminder{sent === 1 ? "" : "s"} drafted in your tone, waiting in Approvals.
            </p>
          )}
        </Card>
      </div>

      <div className="ma-row ma-row-a">
        <Card title={a.chartTitle} meta="Against the same months last year" style={{ "--i": 2 } as CSSProperties}>
          <TrendChart labels={series.labels} cur={series.cur} prev={series.prev} color={color} fmt={fmt} curLabel="This year" prevLabel="Last year" height={200} />
        </Card>
        <Card title="Gross margin" meta="Against a 35% target" style={{ "--i": 3 } as CSSProperties} actions={<Chip tone={/^[−-]/.test(a.metrics[2]?.[2] || "") ? "bad" : "ok"}>{a.metrics[2]?.[2]}</Chip>}>
          <TickGauge value={margin / 35} color={color}>
            <b>{a.metrics[2]?.[1]}</b>
            <span>gross margin</span>
            <em>{Math.round((100 * margin) / 35)}% of target</em>
          </TickGauge>
          <div className="ma-foot is-2">
            {[a.metrics[1], a.metrics[3]].filter(Boolean).map((m) => (
              <div key={m[0]}>
                <span>{m[0]}</span>
                <b>{m[1]}</b>
                <small>{m[2]} · {m[4]}</small>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
