import { Fragment } from "react";
import { arr, cat, css, cx, txt } from "../runtime/template";
import AgentFace from "../components/AgentFace";
import SideNav from "./SideNav";
import type { MenuItem } from "../components/ui";
import { ICONS } from "../logic/data";
import TopBar from "./topbar/TopBar";
import { MeMini, MeRow, MeStatus } from "./MeCard";
import Metrics from "./pages/metrics/Metrics";
import Home from "./pages/Home";
import Brief from "./pages/brief/Brief";
import Work from "./pages/Work";
import Records from "./pages/Records";
import RecordsFiles from "./pages/RecordsFiles";
import RecordsOntology from "./pages/RecordsOntology";
import Settings from "./pages/Settings";
import Agents from "./pages/Agents";
import OrgChart from "./pages/agents/OrgChart";
import RecordsCustom from "./pages/RecordsCustom";
import RecordsData from "./pages/RecordsData";
import RecordDetail from "./overlays/RecordDetail";
import OpsBuilder from "./overlays/OpsBuilder";
import Approvals from "../ops/pages/Approvals";
import ActivityFeed from "../ops/pages/ActivityFeed";
import HeliosMini from "./overlays/HeliosMini";
import WorkViewer from "./overlays/WorkViewer";
import AgentStudio from "./overlays/AgentStudio";
import NewRecordDialog from "./overlays/NewRecordDialog";
import CommandPalette from "./overlays/CommandPalette";
import BackgroundGallery from "./overlays/BackgroundGallery";
import EnquiryModal from "../ops/EnquiryModal";
import OpsDrawer from "../ops/JobDrawer";
import OpsModule, { isOpsPage } from "../ops/OpsModule";
import Customers from "../ops/pages/Customers";
import GlazierApp from "../ops/roles/GlazierApp";
import WorkshopApp from "../ops/roles/WorkshopApp";
import { goModule, roleOf, setUi, useOps } from "../ops/store";
import { Mark, Toasts } from "../ops/ui";
import { PERSON } from "../ops/fixtures";

type Props = { v: any };

const Gly = ({ d }: { d: string }) => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const PEN = "M4 20h4L19 9a2.4 2.4 0 0 0-3.4-3.4L4.6 16.6V20Z";

/* Go to a page, then press one of its own buttons once it has rendered. */
function thenPress(go: (() => void) | undefined, find: () => HTMLElement | undefined) {
  go?.();
  let tries = 0;
  const t = window.setInterval(() => {
    const el = find();
    if (el || ++tries > 16) {
      window.clearInterval(t);
      el?.click();
    }
  }, 90);
}
const byText = (sel: string, text: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((b) => b.textContent?.trim() === text);

/* The rail's New menu: create anything from anywhere. */
function createMenu(v: any): MenuItem[] {
  const work = (label: string) => v.side?.dash.find((i: any) => i.key === "Work")?.children?.find((c: any) => c.label === label);
  return [
    { label: "New enquiry", kbd: "N", icon: <Gly d={ICONS.helios} />, onSelect: () => setUi({ enquiryForm: true }) },
    { label: "Schedule measure-up", kbd: "M", icon: <Gly d={ICONS.visits} />, onSelect: () => goModule("schedule") },
    { label: "New task", kbd: "T", icon: <Gly d={ICONS.work} />, onSelect: () => thenPress(work("Tasks")?.go, () => byText(".tk-page .ui-head-actions button", "New task")) },
    { label: "New record", kbd: "R", icon: <Gly d={ICONS.records} />, onSelect: () => v.rec?.openNew?.() },
    { label: "New dashboard", kbd: "D", icon: <Gly d={ICONS.navDash} />, onSelect: () => v.side?.groups?.find((g: any) => g.key === "dashboards")?.add?.go() },
    { label: "New agent", kbd: "A", icon: <Gly d={ICONS.agents} />, onSelect: () => v.openBuilder?.() },
    { label: "New event", kbd: "E", icon: <Gly d={ICONS.visits} />, onSelect: () => thenPress(work("Calendar")?.go, () => byText("button", "New event")) },
    { label: "Send for signature", kbd: "S", icon: <Gly d={PEN} />, onSelect: () => work("Signatures")?.go() },
    "divider",
    { label: "Ask Helios", kbd: "H", icon: <Gly d={ICONS.helios} />, onSelect: () => v.toggleMini?.() },
  ];
}

export default function AppShell({ v }: Props) {
  const { ui } = useOps();
  const role = roleOf(ui.persona);
  const me = PERSON[ui.persona];
  if (role !== "office") {
    return (
      <div data-theme={v.theme} className="op-role" style={{"fontFamily":"var(--ui)","height":"calc(100 * var(--avh))","overflow":"hidden","background":"var(--bg)","color":"var(--ink)",...v.rootVars}}>
        {role === "glazier" ? <GlazierApp toggleTheme={v.toggleTheme} /> : <WorkshopApp toggleTheme={v.toggleTheme} />}
        <Toasts />
      </div>
    );
  }
  return (
    <>
    <div data-theme={v.theme} style={{"fontFamily":"var(--ui)","position":"relative","display":"flex","height":"calc(100 * var(--avh))","overflow":"hidden","background":"var(--bg)","color":"var(--ink)",...v.rootVars}}>
      <div style={{"position":"absolute","width":"1px","height":"1px","overflow":"hidden","opacity":"0","pointerEvents":"none"}}>
        <AgentFace shape={"crown-pebble"} state={"idle"} tint={"#191c1f"} size={"1"} />
      </div>
      <nav data-rail-nav="1" style={css(v.railOuter)}>
        <div className={v.railOpen ? "rail-brand" : undefined} style={css(cat(v.railRowStyle, v.railOpen ? "" : "margin-bottom:18px"))}>
          <button className={cx("ix0", "op-brandmark")} onClick={v.toggleRail} title={v.railLabel} aria-label={v.railLabel}>
            <Mark size={36} />
          </button>
          <span style={css(v.brandStyle)}>
            <span style={{"display":"block","fontSize":"15px","fontWeight":"600","letterSpacing":"-.3px","color":"var(--ink)"}}>
              {"Rathmines Glass"}
            </span>
            <span style={{"display":"block","marginTop":"2px","fontSize":"9px","fontWeight":"500","letterSpacing":".16em","color":"var(--accent)"}}>
              {"PULSE · OPERATIONS"}
            </span>
          </span>
          {v.railOpen && (
            <>
              <button className="rail-toggle" onClick={v.toggleRail} title={v.railLabel} aria-label={v.railLabel}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3.5" y="5" width="17" height="14" rx="3" />
                  <path d="M9.5 5v14" />
                </svg>
              </button>
            </>
          )}
        </div>
        <SideNav side={v.side} open={v.railOpen} create={createMenu(v)} onSearch={v.openPalette} />
        <div style={{"flex":"1","minHeight":"10px"}} />
        {v.railOpen && (
          <>
            <div className="me-card">
              <MeRow />
              <MeStatus />
              <button className="ix4" onClick={v.goSettings} onPointerEnter={v.setBtnIn} onPointerLeave={v.setBtnOut} style={{"position":"relative","width":"100%","height":"44px","marginTop":"12px","display":"flex","alignItems":"center","gap":"10px","padding":"0 5px 0 16px","background":"var(--surface-2)","border":"1px solid var(--border)","borderRadius":"999px","color":"var(--ink)","fontSize":"14px","fontWeight":"600","letterSpacing":"-.1px","cursor":"pointer","overflow":"hidden","isolation":"isolate","boxShadow":"0 1px 0 rgba(255,255,255,.05) inset,0 2px 8px rgba(0,0,0,.18)","transition":"border-color .4s var(--ease)"}}>
                <span style={css(v.setDotStyle)} />
                <span style={css(v.setSheen)} />
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" style={css(v.setIconStyle)}>
                  <path d="M5.5 4v16 M12 4v16 M18.5 4v16" opacity=".45" />
                  <path d="M3 12.5h5" style={css(v.setKnobA)} />
                  <path d="M9.5 5.5h5" style={css(v.setKnobB)} />
                  <path d="M16 14h5" style={css(v.setKnobC)} />
                </svg>
                <span style={{"position":"relative","zIndex":"2","flex":"1","textAlign":"left"}}>
                  {"Settings"}
                </span>
                <span style={{"position":"relative","zIndex":"2","flex":"none","width":"36px","height":"36px","borderRadius":"999px","overflow":"hidden","color":"var(--accent)"}}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={css(v.setArrowA)}>
                    <path d="M5 12h14 M13 6l6 6-6 6" />
                  </svg>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={css(v.setArrowB)}>
                    <path d="M5 12h14 M13 6l6 6-6 6" />
                  </svg>
                </span>
              </button>
            </div>
          </>
        )}
        {v.railShut && (
          <>
            <button className="ix5" onClick={v.goSettings} onPointerEnter={v.enterSettings} onPointerLeave={v.leaveSettings} style={css(v.settingsStyle)}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={css(v.settingsGlyphStyle)}>
                <path d="M5.5 20v-5.5 M5.5 9.5V4 M12 20v-7.5 M12 7.5V4 M18.5 20v-4 M18.5 11V4 M3 12.5h5 M9.5 5.5h5 M16 14h5" />
              </svg>
              <span style={css(v.settingsInlineStyle)}>
                {"Settings"}
              </span>
            </button>
            <div style={css(cat(v.railRowStyle, "margin-top:10px;padding:12px 10px;border-top:1px solid var(--border)"))}>
              <MeMini />
              <span style={css(v.brandStyle)}>
                <span style={{"display":"block","fontSize":"14px","fontWeight":"500","color":"var(--ink)"}}>
                  {me.name}
                </span>
                <span style={{"display":"block","marginTop":"2px","fontSize":"12px","color":"var(--faint)"}}>
                  {me.role}
                </span>
              </span>
            </div>
          </>
        )}
      </nav>
      <span style={css(v.hoverLabel?.style)}>
        <span style={{"position":"absolute","left":"-4px","top":"50%","width":"8px","height":"8px","background":"var(--tooltip)","borderLeft":"1px solid var(--border)","borderBottom":"1px solid var(--border)","transform":"translateY(-50%) rotate(45deg)"}} />
        <span style={{"width":"5px","height":"5px","borderRadius":"50%","background":"var(--accent)"}} />
        {txt(v.hoverLabel?.label)}
        <span style={{"opacity":".6"}}>
          {txt(v.hoverLabel?.hint)}
        </span>
      </span>
      <main style={css(cat("--page-dy:", v.pageDy, ";position:relative;z-index:1;flex:1;min-width:0;display:flex;flex-direction:column;margin:16px 16px 16px 0;background:var(--panel,var(--bg));border:1px solid var(--border);border-radius:28px;overflow:hidden;box-shadow:0 1px 0 rgba(255,255,255,.03) inset"))}>
        {"\n"}
        {txt(v.pageSweepEl)}
        {"\n"}
        <div style={{"position":"absolute","left":"0","right":"0","bottom":"0","height":"64px","zIndex":"3","pointerEvents":"none","maskImage":"linear-gradient(0deg,#000 0%,transparent 100%)","WebkitMaskImage":"linear-gradient(0deg,#000 0%,transparent 100%)","background":"linear-gradient(0deg,var(--bg) 0%,rgba(0,0,0,0) 100%)","opacity":".85"}} />
        <div style={css(v.headerFieldStyle)} />
        <TopBar v={v} />
        <div data-scroll-main="1" style={{"flex":"1","minHeight":"0","overflowY":"auto","overflowX":"hidden","scrollbarWidth":"none"}}>
          {v.isChat && <Home v={v} />}
          {v.isBrief && <Brief v={v} />}
          {v.isWork && <Work v={v} />}
          {v.isRecords && <Records v={v} />}
          {v.rec?.isContacts && <Customers />}
          {v.rec?.isFiles && <RecordsFiles v={v} />}
          {v.rec?.isOntology && <RecordsOntology v={v} />}
          {v.rec?.isData && <RecordsData v={v} />}
          {v.rec?.isCustom && <RecordsCustom v={v} />}
          {v.isActivity && <ActivityFeed />}
          {v.isSettings && <Settings v={v} />}
          {v.isDashboard && (isOpsPage(v.metricsAspect) ? <OpsModule id={v.metricsAspect} /> : <Metrics v={v} />)}
          {v.isAgents && !v.agentsApprovals && !v.agentsOrg && <Agents v={v} />}
          {v.agentsOrg && <OrgChart v={v} />}
          {v.agentsApprovals && <Approvals />}
        </div>
      </main>
      {v.showFab && (
        <>
          <button className="fab" onClick={v.toggleMini} title={v.fabTitle} aria-label={v.fabTitle}>
            <span style={{"position":"relative","width":"24px","height":"24px","flex":"none"}}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={css(v.fabChatStyle)}>
                <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.9 9.9 0 0 1-4-.8L3 21l1.9-4.9A8.3 8.3 0 0 1 4 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5Z M8 12h1.6l1.2-2.6 1.6 5 1.4-2.4H16" />
              </svg>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" style={css(v.fabCloseStyle)}>
                <path d="M7 7l10 10 M17 7 7 17" />
              </svg>
            </span>
          </button>
        </>
      )}
      {v.miniOpen && <HeliosMini v={v} />}
      {v.workViewer?.open && <WorkViewer v={v} />}
      {v.builderOpen && <AgentStudio v={v} />}
      {v.detail?.open && <RecordDetail v={v} />}
      {v.builder?.open && <OpsBuilder v={v} />}
      {v.newRec?.open && <NewRecordDialog v={v} />}
      {v.paletteOpen && <CommandPalette v={v} />}
      {v.bgGallery?.open && <BackgroundGallery v={v} />}
      <OpsDrawer />
      <EnquiryModal />
      <Toasts />
    </div>
    </>
  );
}
