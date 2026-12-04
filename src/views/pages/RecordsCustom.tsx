import { Btn, Empty, PageHead } from "../../components/ui";
import { ICONS } from "../../logic/data";

type Added = { id: string; label: string; template: string };

/* Records › a record added with Add record (rail) or New record (the New menu). It sits
   under Records beside Ontology, Files and Contacts, the way an added dashboard sits under
   Dashboards. It is an empty preview: nothing fills it in this demo. */
export default function RecordsCustom({ v }: { v: any }) {
  const r = v.rec?.custom as Added | null;
  if (!r) return null;
  return (
    <div className="ui-page rc-page">
      <PageHead
        title={r.label}
        sub={`${r.template} · added for this session.`}
        actions={
          <Btn variant="ghost" onClick={v.rec?.removeCustom}>
            Remove
          </Btn>
        }
      />
      <Empty
        icon={
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={(ICONS as Record<string, string>).navRecords || "M5 4h14v16H5Z"} />
          </svg>
        }
        title="Nothing in here yet"
        sub="This previews a new record type beside Ontology. Adding entries to it is not built in this demo."
      />
    </div>
  );
}
