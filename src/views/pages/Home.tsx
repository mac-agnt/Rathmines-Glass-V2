import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import "../../styles/home.css";
import { css } from "../../runtime/template";
import { IconBtn, Kbd } from "../../components/ui";
import HomeThread from "./HomeThread";
import HomeWidgetRail from "./HomeWidgetRail";
import { Ico } from "./work/Ico";

/* Home. The centre holds only the status chip, the greeting, one subline, the ask box and
   the chat thread (CLAUDE.md, locked). Numbers live on Metrics; briefings, the inbox and
   to-dos live in the widget rail on the right. */

/* Answers already streamed, by message. Kept outside the page so coming back to Home never
   replays an answer; a new chat clears it. */
const PLAYED = new Set<string>();
const MAX_ASK = 172;

/** "5 APPROVALS · €48,120 HELD" reads as "5 approvals · €48,120 held". */
const sentence = (s: unknown) => {
  const t = String(s ?? "").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const goTo = (v: any, key: string) => () => {
  const all: { key: string; go: () => void }[] = [...(v.side?.top || []), ...(v.side?.dash || [])];
  all.find((x) => x.key === key)?.go();
};

type Tool = { label: string; icon: string; go: () => void };

export default function Home({ v }: { v: any }) {
  const empty = !!v.heliosEmpty;
  const draft: string = v.draft ?? "";
  const ask = useRef<HTMLTextAreaElement>(null);
  // 640 for a fresh ask box; in a chat the thread takes 880, or 760 beside the widgets.
  const width = !v.threadOpen ? 640 : v.showRail ? 760 : 880;

  useEffect(() => {
    if (empty) PLAYED.clear();
  }, [empty]);

  // The ask box grows with what you type, up to about six lines, then scrolls.
  useLayoutEffect(() => {
    const el = ask.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, MAX_ASK) + "px";
    el.style.overflowY = el.scrollHeight > MAX_ASK ? "auto" : "hidden";
  }, [draft]);

  return (
    <div className={empty ? "hm" : "hm is-thread"}>
      <div className="hm-in">
        <div style={css(v.homeCanvasStyle)} />
        <div className="hm-main">
          {empty && <div className="hm-spacer" />}
          <div className="hm-scroll">
            {empty && (
              <div className="hm-hero">
                <button type="button" className="hm-pill" onClick={v.goApprovals || goTo(v, "Approvals")}>
                  <span className="hm-pill-dot" aria-hidden="true" />
                  <span>{sentence(v.approvalsPill)}</span>
                  <span className="hm-pill-go" aria-hidden="true">
                    <Ico d="M5 12h13 M13 6.5 18.5 12 13 17.5" size={12} sw={2.2} />
                  </span>
                </button>
                <h1 className="hm-hello">
                  {v.greetingPrefix} <em>{v.greetingName}</em>
                </h1>
                <p className="hm-sub">{v.homeSubline}</p>
              </div>
            )}
            {v.threadOpen && <HomeThread v={v} played={PLAYED} width={width} />}
          </div>

          <div className="hm-ask" style={{ "--w": width + "px" } as CSSProperties}>
            <div className="hm-composer">
              <textarea
                ref={ask}
                value={draft}
                onChange={v.setDraft}
                onKeyDown={v.onDraftKey}
                rows={1}
                placeholder="Ask Pulse anything…"
                aria-label="Ask Pulse"
              />
              <div className="hm-composer-bar">
                <IconBtn label="Attach a record or file" onClick={v.openPalette}>
                  <Ico d="M21.4 11.05 12.25 20.2a5 5 0 0 1-7.07-7.07l8.49-8.49a3.5 3.5 0 0 1 4.95 4.95l-8.49 8.49a2 2 0 0 1-2.83-2.83l7.78-7.78" size={16} sw={1.7} />
                </IconBtn>
                <span className="hm-hint">
                  <Kbd>Enter</Kbd> to send, <Kbd>Shift</Kbd> <Kbd>Enter</Kbd> for a new line
                </span>
                <button type="button" className="hm-send" onClick={v.send} disabled={!draft.trim()} aria-label="Send">
                  <Ico d="M12 19V5 M5 12l7-7 7 7" size={16} sw={2.2} />
                </button>
              </div>
            </div>
            {empty && (
              <div className="hm-links">
                {((v.composerTools || []) as Tool[]).map((t) => (
                  <button key={t.label} type="button" className="hm-link" onClick={t.go}>
                    <Ico d={t.icon} size={13} sw={1.7} />
                    {t.label}
                  </button>
                ))}
                <button type="button" className="hm-link" onClick={v.openPalette}>
                  <Ico d="search" size={13} sw={1.8} />
                  Search everything
                  <Kbd>⌘K</Kbd>
                </button>
              </div>
            )}
          </div>
          {empty && <div className="hm-spacer" />}
        </div>
        {v.showRail && <HomeWidgetRail v={v} />}
      </div>
    </div>
  );
}
