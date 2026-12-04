import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Line } from "./model";

/* The voice note: the brief read aloud with the browser's own speech (Web Speech API).
   No backend and no keys. Each line is spoken sentence by sentence, because Chrome cuts a
   long utterance off after about fifteen seconds. Pause stops at once and resumes from the
   start of the line it was on. A play takes a snapshot of the script, so handling an item
   mid-read never shifts the line being spoken. */

export type VoiceState = "idle" | "playing" | "paused" | "done";
export type VoiceApi = {
  supported: boolean;
  state: VoiceState;
  /** The target id of the line being read, while playing or paused. */
  target: string | null;
  elapsed: number;
  total: number;
  progress: number;
  voiceName: string;
  toggle: () => void;
  play: () => void;
};

const WPM = 165;
const GAP = 0.35;
const estimate = (text: string, rate: number) => (text.trim().split(/\s+/).length / (WPM * rate)) * 60 + GAP;

const hasSpeech = () =>
  typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";

const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);

/** First language in the client's list wins; within it, a premium or local voice. */
function pickVoice(langs: string[]): SpeechSynthesisVoice | null {
  const all = window.speechSynthesis.getVoices();
  const norm = (s: string) => s.replace("_", "-").toLowerCase();
  const best = (list: SpeechSynthesisVoice[]) =>
    list.find((v) => /premium|enhanced|natural|neural/i.test(v.name)) || list.find((v) => v.localService) || list[0] || null;
  for (const lang of langs) {
    const hits = all.filter((v) => norm(v.lang).startsWith(lang.toLowerCase()));
    if (hits.length) return best(hits);
  }
  return best(all.filter((v) => norm(v.lang).startsWith("en")));
}

export function useVoice(lines: Line[], lang: string[], rate: number): VoiceApi {
  const supported = useMemo(hasSpeech, []);
  const [state, setState] = useState<VoiceState>("idle");
  const [index, setIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);

  const durs = useMemo(() => lines.map((l) => estimate(l.text, rate)), [lines, rate]);
  const session = useRef({ lines, durs, total: 0 });
  const run = useRef(0);
  const at = useRef({ base: 0, start: 0, dur: 0 });
  const live = useRef({ voice, rate, lang });
  live.current = { voice, rate, lang };

  const langKey = lang.join("|");
  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const load = () => setVoice(pickVoice(langKey.split("|")));
    load();
    synth.addEventListener("voiceschanged", load);
    return () => synth.removeEventListener("voiceschanged", load);
  }, [supported, langKey]);

  const speakFrom = useCallback((i: number) => {
    const synth = window.speechSynthesis;
    const id = ++run.current;
    synth.cancel();
    const { lines: ls, durs: ds, total } = session.current;
    if (i >= ls.length) {
      setState("done");
      setElapsed(total);
      return;
    }
    const base = ds.slice(0, i).reduce((a, b) => a + b, 0);
    at.current = { base, start: performance.now(), dur: ds[i] };
    setIndex(i);
    setElapsed(base);
    setState("playing");
    const parts = sentences(ls[i].text);
    // A beat after cancel(): Safari drops an utterance queued in the same tick.
    window.setTimeout(() => {
      if (run.current !== id) return;
      const { voice: vc, rate: r, lang: lg } = live.current;
      at.current.start = performance.now();
      parts.forEach((p, k) => {
        const u = new SpeechSynthesisUtterance(p);
        if (vc) {
          u.voice = vc;
          u.lang = vc.lang;
        } else u.lang = lg[0] || "en-GB";
        u.rate = r;
        if (k === parts.length - 1) u.onend = () => { if (run.current === id) speakFrom(i + 1); };
        u.onerror = (e) => {
          if (run.current === id && e.error !== "interrupted" && e.error !== "canceled") speakFrom(i + 1);
        };
        synth.speak(u);
      });
    }, 60);
  }, []);

  const play = useCallback(() => {
    if (!supported || !lines.length) return;
    session.current = { lines, durs, total: durs.reduce((a, b) => a + b, 0) };
    speakFrom(0);
  }, [supported, lines, durs, speakFrom]);

  const toggle = useCallback(() => {
    if (!supported) return;
    if (state === "playing") {
      run.current++;
      window.speechSynthesis.cancel();
      setElapsed(at.current.base);
      setState("paused");
    } else if (state === "paused") {
      // Resume against the brief as it is now: a line handled while paused is dropped,
      // and the voice carries on with the next one still open.
      const later = new Set(session.current.lines.slice(index).map((l) => l.target));
      const j = lines.findIndex((l) => later.has(l.target));
      session.current = { lines, durs, total: durs.reduce((a, b) => a + b, 0) };
      speakFrom(j < 0 ? lines.length : j);
    } else play();
  }, [supported, state, index, lines, durs, speakFrom, play]);

  // The clock between line ends is an estimate from the word count.
  useEffect(() => {
    if (state !== "playing") return;
    const t = window.setInterval(() => {
      const { base, start, dur } = at.current;
      setElapsed(base + Math.min((performance.now() - start) / 1000, dur));
    }, 150);
    return () => window.clearInterval(t);
  }, [state]);

  // Leaving the page stops the voice.
  useEffect(() => () => {
    run.current++;
    if (hasSpeech()) window.speechSynthesis.cancel();
  }, []);

  const active = state === "playing" || state === "paused";
  const total = active || state === "done" ? session.current.total : durs.reduce((a, b) => a + b, 0);
  return {
    supported,
    state,
    target: active ? session.current.lines[index]?.target ?? null : null,
    elapsed,
    total,
    progress: state === "idle" || !total ? 0 : Math.min(1, elapsed / total),
    voiceName: voice ? voice.name : "",
    toggle,
    play,
  };
}
