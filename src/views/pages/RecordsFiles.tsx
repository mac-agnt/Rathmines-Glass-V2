import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Avatar, AvatarStack, Btn, Card, Check, Chip, Drawer, Empty, IconBtn, PageHead, SearchField, Seg, Tabs, type MenuItem } from "../../components/ui";
import { usePersist } from "../../components/usePersist";
import { CONTACTS, FILE_TREE, ORGS } from "../../logic/data";
import { BulkBar, FilterMenu, Glyph, PickPanel, Toast, type Note } from "./Records";
import "../../styles/records.css";

type Props = { v: any };
type TreeNode = { type: string; id: string; name: string; parent?: string; indexed?: boolean; path?: string; title?: string; facts?: string[][]; body?: string[]; links?: string[][] };
/** Frontend-only changes, kept for the session (usePersist). */
type Edits = { moved: Record<string, string>; archived: Record<string, boolean>; tags: Record<string, string[]>; links: Record<string, string[]> };
type Doc = {
  id: string;
  name: string;
  title: string;
  folder: string;
  home: string;
  sub: string;
  path: string;
  moved: boolean;
  archived: boolean;
  ext: string;
  size: string;
  when: { label: string; value: string } | null;
  owner: string;
  indexed: boolean;
  links: [string, string][];
  tags: string[];
  facts: string[][];
  body: string[];
  text: string;
};
type Last = { kind: "move" | "archive" | "restore"; n: number; to?: string; view: string };

const TREE = FILE_TREE as unknown as TreeNode[];
const FOLDERS = TREE.filter((n) => n.type === "folder").map((n) => ({ id: n.id, name: n.name }));
const folderName = (id: string) => FOLDERS.find((f) => f.id === id)?.name || "Files";
const PEOPLE_NAMES = (CONTACTS as unknown as string[][]).map((c) => c[0]);
const ORG_NAMES = Array.from(new Set((CONTACTS as unknown as string[][]).map((c) => c[3]).concat((ORGS as unknown as string[][]).map((o) => o[0]))));
const kindOf = (label: string) => (PEOPLE_NAMES.includes(label) ? "person" : ORG_NAMES.includes(label) ? "org" : "record");
const KIND_GLYPH: Record<string, string> = { person: "person", org: "org", location: "location", workflow: "workflow", area: "area", order: "record", invoice: "record" };
const KIND_LABEL: Record<string, string> = { org: "Organisation", person: "Person", order: "Order", invoice: "Invoice", workflow: "Workflow", location: "Location", area: "Area" };
const kindLabel = (k: string) => KIND_LABEL[k] || "Record";
const TYPE_TINT: Record<string, string> = { PDF: "var(--bad)", XLSX: "var(--ok)", XLS: "var(--ok)", CSV: "var(--ok)" };
const TAG_IDEAS = ["Contract", "Renewal", "Signed", "Needs review"];
const NO_EDITS: Edits = { moved: {}, archived: {}, tags: {}, links: {} };

const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
const uniq = <T,>(xs: T[]) => Array.from(new Set(xs));
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const sentence = (s: string) => {
  const t = String(s || "").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const isSheet = (ext: string) => /XLS|CSV/.test(ext);
const slug = (s: string) =>
  s.normalize("NFKD").toLowerCase().replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 60) || "document";

function buildDocs(e: Edits): Doc[] {
  return TREE.filter((n) => n.type === "file").map((n) => {
    const facts = n.facts || [];
    const fact = (k: string) => facts.find((f) => f[0] === k)?.[1] || "";
    const [extRaw = "", size = ""] = fact("TYPE").split(" · ");
    const ext = (extRaw || n.name.split(".").pop() || "").toUpperCase();
    const added = fact("ADDED");
    const expires = fact("EXPIRES");
    const age = fact("AGE");
    const when = added ? { label: "Added", value: added } : expires ? { label: "Expires", value: expires } : age ? { label: "Age", value: age } : null;
    const home = n.parent || "";
    const folder = e.moved[n.id] || home;
    const moved = folder !== home;
    const base = (n.links || []).map((l) => [l[0], l[1]] as [string, string]);
    const extra = (e.links[n.id] || []).filter((l) => !base.some((b) => b[0] === l)).map((l) => [l, kindOf(l)] as [string, string]);
    return {
      id: n.id,
      name: n.name,
      title: n.title || n.name,
      folder,
      home,
      sub: moved ? "" : (n.path || "").split(" / ").slice(1).join(" / "),
      path: moved ? folderName(folder) : n.path || folderName(folder),
      moved,
      archived: !!e.archived[n.id],
      ext,
      size,
      when,
      owner: fact("OWNER"),
      indexed: !!n.indexed,
      links: base.concat(extra),
      tags: e.tags[n.id] || [],
      facts,
      body: n.body || [],
      text: (n.name + " " + (n.body || []).join(" ")).toLowerCase(),
    };
  });
}

function download(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const docText = (d: Doc) => [d.title, d.path, "", ...d.facts.map((f) => `${sentence(f[0])}: ${f[1]}`), "", ...d.body].join("\n");

/** Wraps each match of q in a highlight. */
function marked(text: string, q: string): ReactNode {
  if (!q) return text;
  const lo = text.toLowerCase();
  const out: ReactNode[] = [];
  let i = 0;
  let k = 0;
  for (let at = lo.indexOf(q); at > -1; at = lo.indexOf(q, i)) {
    if (at > i) out.push(text.slice(i, at));
    out.push(
      <mark key={k++} className="rc-mark">
        {text.slice(at, at + q.length)}
      </mark>,
    );
    i = at + q.length;
  }
  out.push(text.slice(i));
  return out;
}

function FileIcon({ ext }: { ext: string }) {
  return (
    <span className="rc-ficon" style={{ "--fc": TYPE_TINT[ext] || "var(--dim)" } as CSSProperties}>
      <Glyph name={isSheet(ext) ? "sheet" : "doc"} size={16} sw={1.7} />
    </span>
  );
}

function LinkedCell({ links }: { links: [string, string][] }) {
  if (!links.length) return null;
  const [label, kind] = links[0];
  return (
    <span className="rc-linked" title={links.map((l) => l[0]).join(", ")}>
      {kind === "person" ? (
        <Avatar name={label} size={24} />
      ) : (
        <span className="rc-kind">
          <Glyph name={KIND_GLYPH[kind] || "record"} size={13} />
        </span>
      )}
      <span>{label}</span>
      {links.length > 1 && <small>+{links.length - 1}</small>}
    </span>
  );
}

/* Records › Files. Folder tabs and folder cards on top, then every document in
   a table or a grid. Search, the file tree, picking a document and its linked
   records all go through v (PulseLogic). Bulk actions (download, tags, links,
   move, archive) are frontend only and last for the session. */
export default function RecordsFiles({ v }: Props) {
  const rec = v.rec || {};
  const tree = v.tree || {};
  const treeRows: any[] = Array.isArray(tree.rows) ? tree.rows : [];
  const treeLinks: any[] = Array.isArray(tree.links) ? tree.links : [];

  const [edits, setEdits] = usePersist<Edits>("rc.files.edits", NO_EDITS);
  const [ui, setUi] = usePersist("rc.files.ui", { tab: "all", sub: "all", type: "all", view: "list" });
  const [sel, setSel] = useState<string[]>([]);
  const [leaving, setLeaving] = useState<string[]>([]);
  const [pick, setPick] = useState<"" | "tags" | "link" | "move">("");
  const [note, setNote] = useState<Note | null>(null);
  const [last, setLast] = useState<Last | null>(null);
  const [docOpen, setDocOpen] = useState(false);
  const [docId, setDocId] = useState("");
  const [pending, setPending] = useState("");

  const docs = useMemo(() => buildDocs(edits), [edits]);
  const askRaw = String(rec.ask ?? "");
  const q = askRaw.trim().toLowerCase();
  const live = docs.filter((d) => !d.archived);
  const archived = docs.filter((d) => d.archived);
  // An empty archive is only worth showing right after something left it.
  const tab = ui.tab === "archived" && !archived.length && !last ? "all" : ui.tab;
  const scoped = tab === "archived" ? archived : tab === "all" ? live : live.filter((d) => d.folder === tab);

  // Sub-folders come from each document's path ("Certificates / Installers").
  const subKey = (d: Doc) => (d.sub ? d.folder + "::" + d.sub : "");
  const subLabel = (id: string) => {
    const [f, s] = id.split("::");
    return tab === "all" || tab === "archived" ? folderName(f) + " / " + s : s;
  };
  const subOpts = uniq(scoped.map(subKey).filter(Boolean)).map((id) => ({ id, label: subLabel(id), count: scoped.filter((d) => subKey(d) === id).length }));
  if (ui.sub !== "all" && !subOpts.some((o) => o.id === ui.sub)) subOpts.push({ id: ui.sub, label: subLabel(ui.sub), count: 0 });
  const typeOpts = uniq(scoped.map((d) => d.ext)).map((x) => ({ id: x, label: x, count: scoped.filter((d) => d.ext === x).length }));
  if (ui.type !== "all" && !typeOpts.some((o) => o.id === ui.type)) typeOpts.push({ id: ui.type, label: ui.type, count: 0 });

  const inView = (d: Doc) =>
    (tab === "archived" ? d.archived : !d.archived && (tab === "all" || d.folder === tab)) &&
    (ui.sub === "all" || subKey(d) === ui.sub) &&
    (ui.type === "all" || d.ext === ui.type) &&
    (!q || d.text.includes(q));
  const rows = docs.filter(inView);
  const viewKey = [tab, ui.sub, ui.type, q].join("|");
  const picked = sel.filter((id) => rows.some((d) => d.id === id));
  const pickedDocs = docs.filter((d) => picked.includes(d.id));
  const allOn = rows.length > 0 && picked.length === rows.length;
  const doc = docs.find((d) => d.id === docId) || null;

  const setTab = (t: string) => {
    setUi((u) => ({ ...u, tab: t, sub: "all", type: "all" }));
    setSel([]);
    setPick("");
    setLast(null);
  };
  const setFilter = (patch: { sub?: string; type?: string }) => {
    setUi((u) => ({ ...u, ...patch }));
    setSel([]);
    setPick("");
  };
  const toggle = (id: string, on: boolean) => setSel((s) => (on ? uniq(s.concat(id)) : s.filter((x) => x !== id)));
  const setAsk = (value: string) => rec.setAsk?.({ target: { value } });

  /* Opening a document picks it in PulseLogic, so the sheet shows exactly what
     the viewer shows. A file whose folder is collapsed in the tree has no pick
     handler yet: open the folder first, then pick on the next render. */
  const openDoc = (d: Doc) => {
    setDocId(d.id);
    const row = treeRows.find((r) => r.isFile && r.name === d.name);
    if (row) {
      row.pick?.();
      setDocOpen(true);
      return;
    }
    const folderRow = treeRows.find((r) => r.isFolder && r.name === folderName(d.home));
    if (folderRow) {
      folderRow.toggle?.();
      setPending(d.name);
    }
  };
  useEffect(() => {
    if (!pending) return;
    const row = treeRows.find((r) => r.isFile && r.name === pending);
    if (row) {
      row.pick?.();
      setDocOpen(true);
      setPending("");
    }
  }, [pending, treeRows]);

  const goSection = (id: string) => {
    const items: any[] = [...(v.side?.top || []), ...(v.side?.dash || [])];
    items.flatMap((i) => i.children || []).find((k: any) => k.key === "Records:" + id)?.go?.();
  };

  /* Applies a change; anything that leaves the current view slides out first. */
  const run = (ids: string[], next: Edits, done: () => void) => {
    const after = buildDocs(next);
    const gone = ids.filter((id) => {
      const d = after.find((x) => x.id === id);
      return !d || !inView(d);
    });
    setSel([]);
    setPick("");
    if (!gone.length) {
      setEdits(next);
      done();
      return;
    }
    setLeaving(gone);
    window.setTimeout(() => {
      setEdits(next);
      setLeaving([]);
      done();
    }, 240);
  };

  const moveTo = (folder: string) => {
    const ids = picked.filter((id) => docs.find((d) => d.id === id)?.folder !== folder);
    if (!ids.length) return setPick("");
    const before = edits;
    const view = viewKey;
    const moved = { ...edits.moved };
    ids.forEach((id) => {
      if (docs.find((d) => d.id === id)?.home === folder) delete moved[id];
      else moved[id] = folder;
    });
    run(ids, { ...edits, moved }, () => {
      setLast({ kind: "move", n: ids.length, to: folder, view });
      setNote({ id: Date.now(), text: `${plural(ids.length, "file")} moved to ${folderName(folder)}`, action: { label: "Undo", run: () => setEdits(before) } });
    });
  };

  const archiveSel = () => {
    const ids = picked;
    if (!ids.length) return;
    const before = edits;
    const view = viewKey;
    const a = { ...edits.archived };
    ids.forEach((id) => (a[id] = true));
    run(ids, { ...edits, archived: a }, () => {
      setLast({ kind: "archive", n: ids.length, view });
      setNote({ id: Date.now(), text: `${plural(ids.length, "file")} archived`, action: { label: "Undo", run: () => setEdits(before) } });
    });
  };

  const restoreSel = () => {
    const ids = picked;
    if (!ids.length) return;
    const view = viewKey;
    const a = { ...edits.archived };
    ids.forEach((id) => delete a[id]);
    run(ids, { ...edits, archived: a }, () => {
      setLast({ kind: "restore", n: ids.length, view });
      setNote({ id: Date.now(), text: `${plural(ids.length, "file")} restored` });
    });
  };

  const tagSel = (tag: string) => {
    const t = tag.trim();
    if (!t || !picked.length) return;
    const tags = { ...edits.tags };
    picked.forEach((id) => (tags[id] = uniq((tags[id] || []).concat(t))));
    setEdits({ ...edits, tags });
    setNote({ id: Date.now(), text: `Tagged ${plural(picked.length, "file")} “${t}”` });
    setSel([]);
    setPick("");
  };

  const linkSel = (label: string) => {
    if (!picked.length) return;
    const links = { ...edits.links };
    picked.forEach((id) => (links[id] = uniq((links[id] || []).concat(label))));
    setEdits({ ...edits, links });
    setNote({ id: Date.now(), text: `Linked ${plural(picked.length, "file")} to ${label}` });
    setSel([]);
    setPick("");
  };

  const downloadDocs = (ds: Doc[]) => {
    if (!ds.length) return;
    download(ds.length === 1 ? slug(ds[0].title) + ".txt" : `documents-${ds.length}.txt`, ds.map(docText).join("\n\n\n"));
    setNote({ id: Date.now(), text: ds.length === 1 ? `Downloaded the text of ${ds[0].title}` : `Downloaded the text of ${ds.length} documents` });
  };

  const items: MenuItem[] =
    tab === "archived"
      ? [
          { label: "Restore", icon: <Glyph name="restore" />, kbd: "R", onSelect: restoreSel },
          { label: "Download", icon: <Glyph name="download" />, kbd: "D", onSelect: () => downloadDocs(pickedDocs) },
        ]
      : [
          { label: "Download", icon: <Glyph name="download" />, kbd: "D", onSelect: () => downloadDocs(pickedDocs) },
          { label: "Add tags", icon: <Glyph name="tag" />, kbd: "T", onSelect: () => setPick("tags") },
          { label: "Link to record", icon: <Glyph name="link" />, kbd: "L", onSelect: () => setPick("link") },
          { label: "Move to folder", icon: <Glyph name="move" />, kbd: "M", onSelect: () => setPick("move") },
          "divider",
          { label: "Archive", icon: <Glyph name="archive" />, kbd: "A", onSelect: archiveSel },
        ];

  const indexedN = live.filter((d) => d.indexed).length;
  const meta = [plural(live.length, "document"), plural(FOLDERS.length, "folder"), `${indexedN} indexed for Helios`]
    .concat(archived.length ? [`${archived.length} archived`] : [])
    .join(" · ");
  const tabItems = [{ id: "all", label: "All files", count: live.length }]
    .concat(FOLDERS.map((f) => ({ id: f.id, label: f.name, count: live.filter((d) => d.folder === f.id).length })))
    .concat(archived.length || tab === "archived" ? [{ id: "archived", label: "Archived", count: archived.length }] : []);
  const allTags = uniq(TAG_IDEAS.concat(...Object.values(edits.tags)));

  const empty = (): ReactNode => {
    if (last && last.view === viewKey) {
      const to = last.to || "all";
      const what = last.kind === "move" ? `moved to ${folderName(to)}` : last.kind === "archive" ? "archived" : "restored";
      return (
        <Empty
          icon={<Glyph name={last.kind === "move" ? "move" : last.kind === "archive" ? "archive" : "restore"} size={18} />}
          title="Nothing here anymore"
          sub={`${plural(last.n, "file")} ${what}`}
          action={
            <Btn size="sm" onClick={() => setTab(last.kind === "move" ? to : last.kind === "archive" ? "archived" : "all")}>
              {last.kind === "move" ? "Open folder" : last.kind === "archive" ? "Open archive" : "All files"}
            </Btn>
          }
        />
      );
    }
    if (q)
      return (
        <Empty
          icon={<Glyph name="search" size={18} />}
          title={rec.askAnswer || "No document contains that"}
          sub="Search reads every document's name and text."
          action={
            <Btn size="sm" onClick={rec.clearAsk}>
              Clear search
            </Btn>
          }
        />
      );
    if (ui.sub !== "all" || ui.type !== "all")
      return (
        <Empty
          icon={<Glyph name="search" size={18} />}
          title="Nothing matches these filters"
          action={
            <Btn size="sm" onClick={() => setFilter({ sub: "all", type: "all" })}>
              Clear filters
            </Btn>
          }
        />
      );
    if (tab === "archived")
      return (
        <Empty
          icon={<Glyph name="archive" size={18} />}
          title="Nothing archived"
          sub="Archived files wait here until you restore them."
          action={
            <Btn size="sm" onClick={() => setTab("all")}>
              All files
            </Btn>
          }
        />
      );
    return <Empty icon={<Glyph name="folder" size={18} />} title="This folder is empty" sub="Move files here from another folder." />;
  };

  return (
    <div className="ui-page rc-page">
      <PageHead
        title="Files"
        sub={meta}
        actions={
          <Btn variant="solid" icon={<Glyph name="plus" size={14} sw={2.2} />} onClick={rec.openNew}>
            New record
          </Btn>
        }
      >
        <div className="rc-search">
          <SearchField
            value={askRaw}
            onChange={setAsk}
            placeholder={rec.askPlaceholder || "Search inside every document"}
            onKeyDown={(e) => {
              if (e.key === "Escape") rec.clearAsk?.();
            }}
          />
        </div>
        {rec.asking ? (
          <div className="rc-quick">
            <span className="rc-answer">{rec.askAnswer}</span>
            <Btn variant="ghost" size="sm" onClick={rec.clearAsk}>
              Clear
            </Btn>
          </div>
        ) : (
          <div className="rc-quick">
            <span className="rc-quick-label">Try</span>
            {(rec.askSuggestions || []).map((s: any) => (
              <button key={s.label} type="button" className="rc-qchip" onClick={s.use}>
                {s.label}
              </button>
            ))}
          </div>
        )}
      </PageHead>

      <div className="rc-tabs">
        <Tabs label="Folders" value={tab} onPick={setTab} items={tabItems} />
      </div>

      <div className="rc-folders">
        {FOLDERS.map((f, i) => {
          const inside = live.filter((d) => d.folder === f.id);
          const idx = inside.filter((d) => d.indexed).length;
          const owners = uniq(inside.map((d) => d.owner).filter(Boolean));
          const on = tab === f.id;
          return (
            <button
              key={f.id}
              type="button"
              className={cx("ui-card is-hover rc-folder", on && "is-on")}
              style={{ "--i": i } as CSSProperties}
              aria-pressed={on}
              onClick={() => setTab(on ? "all" : f.id)}
            >
              <span className="rc-folder-top">
                <span className="rc-folder-ico">
                  <Glyph name="folder" size={18} sw={1.7} />
                </span>
                {owners.length > 0 && <AvatarStack names={owners} max={3} size={24} />}
              </span>
              <span className="rc-folder-text">
                <b>{f.name}</b>
                <small>
                  {plural(inside.length, "file")} · {idx} indexed
                </small>
              </span>
              <span className="rc-meter" aria-hidden="true">
                <i style={{ width: inside.length ? (100 * idx) / inside.length + "%" : "0%" }} />
              </span>
            </button>
          );
        })}
      </div>

      <div className={cx("rc-fbody", tree.open && "has-tree")}>
        {tree.open && (
          <Card
            className="rc-tree"
            title="Folders"
            actions={
              <IconBtn label="Hide folders" onClick={tree.toggle}>
                <Glyph name="close" size={12} sw={2.2} />
              </IconBtn>
            }
          >
            {FOLDERS.map((f) => {
              const row = treeRows.find((r) => r.isFolder && r.name === f.name);
              const open = row ? row.rot !== "0deg" : true;
              const inside = live.filter((d) => d.folder === f.id);
              return (
                <div key={f.id} className="rc-tree-group">
                  <button type="button" className="rc-tree-row" aria-expanded={open} onClick={() => row?.toggle?.()}>
                    <span className="rc-tree-chev" style={{ transform: open ? "rotate(90deg)" : "none" }}>
                      <Glyph name="chevR" size={12} sw={2.2} />
                    </span>
                    <span>{f.name}</span>
                    <span className="rc-tree-count">{inside.length}</span>
                  </button>
                  {open && inside.length > 0 && (
                    <div className="rc-tree-files">
                      {inside.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          className={cx("rc-tree-row is-file", docOpen && docId === d.id && "is-on", !!q && !d.text.includes(q) && "is-dim")}
                          title={d.name}
                          onClick={() => openDoc(d)}
                        >
                          <Glyph name={isSheet(d.ext) ? "sheet" : "doc"} size={13} sw={1.7} />
                          <span>{d.name}</span>
                          {d.indexed && <span className="rc-tree-dot" title="Indexed for Helios" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </Card>
        )}

        <Card pad={false} className="rc-tcard">
          <div className="rc-toolbar">
            {picked.length > 0 ? (
              <BulkBar
                count={picked.length}
                noun={picked.length === 1 ? "file" : "files"}
                items={items}
                onClear={() => {
                  setSel([]);
                  setPick("");
                }}
              />
            ) : (
              <>
                <Seg
                  size="sm"
                  label="Layout"
                  value={ui.view}
                  onPick={(id) => setUi((u) => ({ ...u, view: id }))}
                  items={[
                    {
                      id: "list",
                      label: (
                        <>
                          <Glyph name="list" size={13} sw={2} />
                          List
                        </>
                      ),
                    },
                    {
                      id: "grid",
                      label: (
                        <>
                          <Glyph name="grid" size={13} sw={1.9} />
                          Grid
                        </>
                      ),
                    },
                  ]}
                />
                <FilterMenu name="Type" value={ui.type} options={[{ id: "all", label: "All types" }, ...typeOpts]} onPick={(id) => setFilter({ type: id })} />
                {subOpts.length > 0 && (
                  <FilterMenu name="Folder" value={ui.sub} options={[{ id: "all", label: "All folders" }, ...subOpts]} onPick={(id) => setFilter({ sub: id })} />
                )}
              </>
            )}
            <span className="ui-spacer" />
            <span className="rc-toolbar-meta">{rows.length === scoped.length ? plural(rows.length, "file") : `${rows.length} of ${scoped.length}`}</span>
            {!tree.open && (
              <IconBtn label="Show folders" onClick={tree.toggle}>
                <Glyph name="folder" size={14} />
              </IconBtn>
            )}
          </div>

          {pick === "move" && (
            <PickPanel
              title={`Move ${plural(picked.length, "file")} to`}
              options={FOLDERS.map((f) => ({
                id: f.id,
                label: f.name,
                icon: <Glyph name="folder" size={14} />,
                meta: live.filter((d) => d.folder === f.id).length,
                disabled: pickedDocs.every((d) => d.folder === f.id),
              }))}
              onPick={moveTo}
              onClose={() => setPick("")}
            />
          )}
          {pick === "tags" && (
            <PickPanel
              title={`Tag ${plural(picked.length, "file")}`}
              mode="create"
              placeholder="New tag"
              options={allTags.map((t) => ({ id: t, label: t, icon: <Glyph name="tag" size={13} />, disabled: pickedDocs.every((d) => d.tags.includes(t)) }))}
              onPick={tagSel}
              onClose={() => setPick("")}
            />
          )}
          {pick === "link" && (
            <PickPanel
              title={`Link ${plural(picked.length, "file")} to a record`}
              sub="People and organisations on record"
              mode="filter"
              placeholder="Find a person or organisation"
              options={ORG_NAMES.map((o) => ({ id: o, label: o, icon: <Glyph name="org" size={13} /> }))
                .concat(PEOPLE_NAMES.map((p) => ({ id: p, label: p, icon: <Glyph name="person" size={13} /> })))
                .map((o) => ({ ...o, disabled: pickedDocs.every((d) => d.links.some((l) => l[0] === o.id)) }))}
              onPick={linkSel}
              onClose={() => setPick("")}
            />
          )}

          {rows.length === 0 ? (
            empty()
          ) : ui.view === "grid" ? (
            <div className={cx("rc-fgrid", picked.length > 0 && "is-picking")}>
              {rows.map((d, i) => {
                const on = picked.includes(d.id);
                return (
                  <div
                    key={d.id}
                    className={cx("rc-fcard", on && "is-selected", leaving.includes(d.id) && "rc-out")}
                    style={{ "--i": i } as CSSProperties}
                    onClick={() => openDoc(d)}
                  >
                    <Check checked={on} onChange={(n) => toggle(d.id, n)} label={"Select " + d.title} />
                    <span className="rc-thumb" style={{ "--fc": TYPE_TINT[d.ext] || "var(--dim)" } as CSSProperties} aria-hidden="true">
                      <span className="rc-sheet">
                        {isSheet(d.ext) ? (
                          <>
                            <i />
                            <span className="rc-sheet-cells">
                              {Array.from({ length: 12 }, (_, k) => (
                                <i key={k} />
                              ))}
                            </span>
                          </>
                        ) : (
                          <>
                            <i />
                            <i />
                            <i />
                            <i />
                            <i />
                            <i />
                          </>
                        )}
                      </span>
                      <b className="rc-thumb-ext">{d.ext}</b>
                      {d.indexed && <span className="rc-thumb-dot" />}
                    </span>
                    <button type="button" className="rc-rowlink rc-fcard-text">
                      <b>{d.title}</b>
                      <small>{[d.size, d.when?.value].filter(Boolean).join(" · ")}</small>
                    </button>
                    <span className="rc-fcard-foot">
                      {d.owner && <Avatar name={d.owner} size={22} />}
                      {d.tags[0] ? <span className="rc-tag">{d.tags[0]}</span> : d.links[0] && <Chip>{d.links[0][0]}</Chip>}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="ui-table rc-ftable">
              <div className="ui-tr is-head">
                <span className="ui-td">
                  <Check checked={allOn} mixed={picked.length > 0 && !allOn} onChange={() => setSel(allOn ? [] : rows.map((d) => d.id))} label="Select all files" />
                </span>
                <span className="ui-td">Name</span>
                <span className="ui-td rc-c-type">Type</span>
                <span className="ui-td rc-c-linked">Linked to</span>
                <span className="ui-td rc-c-date">Date</span>
                <span className="ui-td rc-c-status">Helios</span>
                <span className="ui-td is-end">Owner</span>
              </div>
              {rows.map((d, i) => {
                const on = picked.includes(d.id);
                return (
                  <div
                    key={d.id}
                    className={cx("ui-tr is-click", on && "is-selected", leaving.includes(d.id) && "rc-out")}
                    style={{ "--i": i } as CSSProperties}
                    onClick={() => openDoc(d)}
                  >
                    <span className="ui-td">
                      <Check checked={on} onChange={(n) => toggle(d.id, n)} label={"Select " + d.title} />
                    </span>
                    <span className="ui-td">
                      <button type="button" className="rc-rowlink rc-fname">
                        <FileIcon ext={d.ext} />
                        <span>
                          <span className="rc-ttl">
                            <b>{d.title}</b>
                            {d.tags[0] && (
                              <span className="rc-tag" title={d.tags.join(", ")}>
                                {d.tags[0]}
                              </span>
                            )}
                            {d.tags.length > 1 && <span className="rc-more">+{d.tags.length - 1}</span>}
                          </span>
                          <small>{[d.ext, d.size, d.path].filter(Boolean).join(" · ")}</small>
                        </span>
                      </button>
                    </span>
                    <span className="ui-td rc-c-type">
                      <Chip>{d.ext}</Chip>
                    </span>
                    <span className="ui-td rc-c-linked">
                      <LinkedCell links={d.links} />
                    </span>
                    <span className="ui-td rc-c-date">
                      {d.when && (
                        <span className="rc-two">
                          <b>{d.when.value}</b>
                          <small>{d.when.label}</small>
                        </span>
                      )}
                    </span>
                    <span className="ui-td rc-c-status">
                      {d.indexed ? (
                        <Chip tone="ok" dot>
                          Indexed
                        </Chip>
                      ) : (
                        <Chip>Not indexed</Chip>
                      )}
                    </span>
                    <span className="ui-td is-end">{d.owner && <Avatar name={d.owner} size={26} />}</span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="rc-tfoot">
            <span>
              Showing {rows.length} of {plural(scoped.length, tab === "archived" ? "archived file" : "document")}
            </span>
            <span>{rows.filter((d) => d.indexed).length} readable by Helios</span>
          </div>
        </Card>
      </div>

      <Drawer
        open={docOpen && !!doc}
        onClose={() => setDocOpen(false)}
        title={tree.fileTitle || doc?.title || ""}
        sub={doc ? doc.path : tree.path}
        width={600}
        actions={
          doc ? (
            <IconBtn label="Download text" onClick={() => downloadDocs([doc])}>
              <Glyph name="download" size={14} />
            </IconBtn>
          ) : null
        }
      >
        {doc && (
          <>
            <div className="rc-doc-status">
              {tree.meta === "INDEXED" ? (
                <Chip tone="ok" dot>
                  Indexed for Helios
                </Chip>
              ) : (
                <Chip>Not indexed</Chip>
              )}
              {q && <Chip tone={doc.text.includes(q) ? "accent" : "neutral"}>{doc.text.includes(q) ? `Contains “${askRaw.trim()}”` : `No “${askRaw.trim()}” in here`}</Chip>}
              {doc.moved && <Chip tone="info">Moved from {folderName(doc.home)}</Chip>}
              {doc.tags.map((t) => (
                <Chip key={t} tone="accent">
                  {t}
                </Chip>
              ))}
            </div>
            <dl className="rc-doc-facts">
              {(Array.isArray(tree.facts) ? tree.facts : []).map((f: any) => (
                <div key={f.k}>
                  <dt>{sentence(f.k)}</dt>
                  <dd title={f.v}>{f.v}</dd>
                </div>
              ))}
            </dl>
            <div className="rc-doc-body">
              {(Array.isArray(tree.body) ? tree.body : []).map((p: string, i: number) => (
                <p key={i}>{marked(p, q)}</p>
              ))}
            </div>
            <h3 className="rc-h3">Linked records</h3>
            <div className="rc-links">
              {treeLinks.map((l) => {
                const kind = doc.links.find((x) => x[0] === l.label)?.[1] || "record";
                return (
                  <button key={l.label} type="button" className="rc-link" onClick={l.open}>
                    <span className="rc-kind">
                      <Glyph name={KIND_GLYPH[kind] || "record"} size={13} />
                    </span>
                    {l.label}
                    <small>{kindLabel(kind)}</small>
                  </button>
                );
              })}
              {doc.links
                .filter((x) => !treeLinks.some((l) => l.label === x[0]))
                .map((x) => (
                  <button key={x[0]} type="button" className="rc-link" onClick={() => goSection(x[1] === "person" || x[1] === "org" ? "contacts" : "ontology")}>
                    <span className="rc-kind">
                      <Glyph name={KIND_GLYPH[x[1]] || "record"} size={13} />
                    </span>
                    {x[0]}
                    <small>{kindLabel(x[1])}</small>
                  </button>
                ))}
            </div>
          </>
        )}
      </Drawer>

      <Toast note={note} onDone={() => setNote(null)} />
    </div>
  );
}
