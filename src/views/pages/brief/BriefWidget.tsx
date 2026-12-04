import { useMemo, type CSSProperties } from "react";
import "../../../styles/home.css";
import { Btn, Card, IconBtn } from "../../../components/ui";
import { useOps } from "../../../ops/store";
import { Ico } from "../work/Ico";
import * as M from "./model";
import { Status } from "./parts";

const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

/* Home's right-rail door into the brief: the headline, how much of Needs you is handled,
   Read and Listen. index staggers its entrance; leaving and onRemove come from the rail
   so removing it plays out like every other widget. */
export default function BriefWidget({ v, index = 0, leaving, onRemove }: { v: any; index?: number; leaving?: boolean; onRemove?: () => void }) {
  const b = v.brief;
  const { data } = useOps();
  const D = useMemo(() => M.build(data), [data]);
  const marks = D.needs.map((n) => !!n.closed || M.isDone(n, b.done || {}, b.resolved || {}, b.approved || {}));
  const open = marks.filter((m) => !m).length;
  const handled = marks.filter(Boolean).length;
  return (
    <Card
      className={cls("hm-w", v.widgetEdit && "is-edit", leaving && "is-leaving")}
      style={{ "--i": index } as CSSProperties}
      title="Morning brief"
      meta={"Compiled " + D.compiledAt + " · " + D.readMins + " min read"}
      actions={
        <>
          <Status status={D.status} />
          {v.widgetEdit && (
            <IconBtn label="Remove Morning brief" className="hm-x" onClick={onRemove || v.removeBrief}>
              <Ico d="x" size={12} sw={2.4} />
            </IconBtn>
          )}
        </>
      }
    >
      <p className="hm-brief-line">{M.fill(D.headline, v.greetingName || "")}</p>
      <div className="hm-brief-prog">
        <span className="hm-segs" aria-hidden="true">
          {marks.map((on, i) => (
            <i key={D.needs[i].id} data-on={on ? "1" : undefined} />
          ))}
        </span>
        <small>
          {handled} of {D.needs.length} handled
        </small>
      </div>
      <div className="hm-brief-foot">
        <Btn variant="primary" size="sm" onClick={b.show}>
          Read brief
        </Btn>
        <Btn size="sm" onClick={b.listen} icon={
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.6-6.8a1 1 0 0 0 0-1.8L9.6 4.3C8.9 3.9 8 4.4 8 5.2Z" />
          </svg>
        }>
          Listen
        </Btn>
        <span className={open ? undefined : "is-clear"}>{open ? open + (open === 1 ? " needs you" : " need you") : "All clear"}</span>
      </div>
    </Card>
  );
}
