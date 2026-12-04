import type { CSSProperties } from "react";
import type { VoiceApi } from "./voice";

const fmt = (s: number) => {
  const t = Math.max(0, Math.round(s));
  return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
};

const LABEL: Record<VoiceApi["state"], string> = {
  idle: "Listen to your brief",
  playing: "Reading your brief",
  paused: "Paused",
  done: "Played. Again?",
};

function Glyph({ state }: { state: VoiceApi["state"] }) {
  if (state === "playing")
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <rect x="6" y="5" width="4.2" height="14" rx="1.4" />
        <rect x="13.8" y="5" width="4.2" height="14" rx="1.4" />
      </svg>
    );
  if (state === "done")
    return (
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3 M4.5 4.5v4.2h4.2" />
      </svg>
    );
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.6-6.8a1 1 0 0 0 0-1.8L9.6 4.3C8.9 3.9 8 4.4 8 5.2Z" />
    </svg>
  );
}

/** The brief as a voice note: a player card with play, what it is doing, the time, and a
    waveform drawn from the script that fills as it reads. */
export function VoiceNote({ voice, bars }: { voice: VoiceApi; bars: number[] }) {
  if (!voice.supported) return null;
  const on = voice.state === "playing";
  const started = voice.state !== "idle";
  const head = voice.progress * bars.length;
  return (
    <div className="bf-voice" data-state={voice.state}>
      <button
        type="button"
        className="bf-play"
        onClick={voice.toggle}
        aria-label={on ? "Pause the brief" : "Play the brief aloud"}
        title={voice.voiceName ? "Voice: " + voice.voiceName : undefined}
      >
        <Glyph state={voice.state} />
      </button>
      <div className="bf-vbody">
        <div className="bf-vtop">
          <span className="bf-vlabel" aria-live="polite">
            {LABEL[voice.state]}
          </span>
          <span className="bf-vtime">
            {started ? (
              <>
                <b>{fmt(voice.elapsed)}</b> / {fmt(voice.total)}
              </>
            ) : (
              fmt(voice.total)
            )}
          </span>
        </div>
        <div className="bf-wave" aria-hidden="true">
          {bars.map((h, i) => (
            <span
              key={i}
              data-on={i < head ? "1" : undefined}
              data-near={on && Math.abs(i - head) < 3 ? "1" : undefined}
              style={{ "--h": h.toFixed(2), "--d": (i % 5) * 110 + "ms" } as CSSProperties}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
