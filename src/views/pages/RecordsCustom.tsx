import { Btn, Empty, PageHead } from "../../components/ui";
import { ICONS } from "../../logic/data";

type Added = { id: string; label: string; template: string };

/* Records › a record added with Add record (rail) or New record (the New menu). It sits
   under Records beside Ontology, Files and Contacts, the way an added dashboard sits under
   Dashboards. It starts empty: Pulse can fill it from the tools it already reads. */
export default function RecordsCustom({ v }: { v: any }) {
  const r = v.rec?.custom as Added | null;
  if (!r) return null;
  const fill = () => v.brief?.ask?.(`Fill “${r.label}” from the tools you read, using the ${r.template.toLowerCase()} layout.`);
  return (
    <div className="ui-page rc-page">
      <PageHead
        title={r.label}
        sub={`${r.template} · added today. Every entry gets an id, an owner and an audit trail.`}
        actions={
          <>
            <Btn variant="ghost" onClick={v.rec?.removeCustom}>
              Remove
            </Btn>
            <Btn variant="primary" onClick={fill}>
              Ask Pulse to fill it
            </Btn>
          </>
        }
      />
      <Empty
        icon={
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={(ICONS as Record<string, string>).navRecords || "M5 4h14v16H5Z"} />
          </svg>
        }
        title="Nothing in here yet"
        sub="Pulse can pull the first entries from the tools it already reads, or you can add them by hand."
      />
    </div>
  );
}
