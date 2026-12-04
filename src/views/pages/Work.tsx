import { PageHead, Tabs } from "../../components/ui";
import { arr } from "../../runtime/template";
import "../../styles/tasks.css";
import Calendar from "./work/calendar/Calendar";
import Canvas from "./work/canvas/Canvas";
import Signatures from "./work/Signatures";
import Tasks from "./work/tasks/Tasks";

type Props = { v: any };

export default function Work({ v }: Props) {
  // Each tab runs on its own state and draws its own layout.
  if (v.work?.isCanvas) return <Canvas v={v} />;
  if (v.work?.isSignatures) return <Signatures v={v} />;
  if (v.work?.isSchedules) return <Calendar v={v} />;
  if (v.work?.isTasks) return <Tasks />;
  return <OtherSection v={v} />;
}

/* A Work tab without its own screen yet: the head and its views. */
function OtherSection({ v }: Props) {
  const views = arr(v.work?.views);
  return (
    <div className="ui-page">
      <PageHead title={v.work?.title} sub={v.work?.blurb}>
        {views.length > 0 && (
          <div className="tk-views">
            <Tabs label="Views" value={views.find((w: any) => w.active)?.label ?? ""} onPick={(id) => views.find((w: any) => w.label === id)?.pick?.()} items={views.map((w: any) => ({ id: w.label, label: w.label }))} />
          </div>
        )}
      </PageHead>
    </div>
  );
}
