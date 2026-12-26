// Talking with Jarvis: record, understand, ask, read the answer aloud. A question asked out loud gets a spoken
// answer; a written one stays silent.
import { useCallback, useEffect, useRef, useState } from "react";
import { post } from "../api.ts";
import { Sound, type Recording } from "./audio.ts";
import { spokenSentences } from "./speech.ts";
import { useJarvis } from "./useJarvis.tsx";
import { host } from "../host.ts";

export type VoicePhase = "idle" | "listening" | "understanding" | "thinking" | "speaking";

/** Hands free: once something was said, this much silence sends the question. */
const SILENCE_MS = 1700;
const VOICE_LEVEL = 60; // average of the bands, out of 255
const MAX_RECORDING_MS = 60_000;

export interface Voice {
  phase: VoicePhase;
  /** What was understood of the question. */
  heard: string;
  problem: string | null;
  readLevels: (into: Uint8Array<ArrayBuffer>) => void;
  /** `handsFree`: a silence sends the question (otherwise finish() does, when the key is released). */
  start: (handsFree: boolean) => void;
  finish: () => void;
  /** Stops everything: recording dropped, or voice interrupted. */
  cancel: () => void;
}

export function useVoice(): Voice {
  const { state, ask } = useJarvis();
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [heard, setHeard] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const sound = useRef<Sound>(null as unknown as Sound);
  sound.current ??= new Sound();
  const recording = useRef<Recording | null>(null);
  /** Changes at each start and cancel: what belongs to an older turn stops by itself. */
  const turn = useRef(0);
  /** Question asked out loud, whose answer must be read; `before`: last exchange known when it was asked. */
  const awaited = useRef<{ turn: number; question: string; before: string | null } | null>(null);
  const said = useRef("");

  const cancel = useCallback(() => {
    turn.current++;
    recording.current?.cancel();
    recording.current = null;
    awaited.current = null;
    sound.current.hush();
    setPhase("idle");
  }, []);
  useEffect(
    () => () => {
      turn.current++;
      recording.current?.cancel();
      sound.current.close();
    },
    [],
  );

  const speak = useCallback(async (answer: string, mine: number, then: VoicePhase) => {
    const fetchSentence = async (text: string) => {
      const response = await post("/api/jarvis/speak", { text });
      if (!response.ok) throw new Error(await response.text());
      return response.arrayBuffer();
    };
    const sentences = spokenSentences(answer);
    if (!sentences.length) return setPhase(then);
    try {
      let next = fetchSentence(sentences[0]);
      for (let i = 0; i < sentences.length; i++) {
        const wav = await next;
        if (mine !== turn.current) return;
        if (i + 1 < sentences.length) {
          next = fetchSentence(sentences[i + 1]); // prepared while this one plays
          next.catch(() => {}); // reported when its turn comes
        }
        setPhase("speaking");
        await sound.current.play(wav);
        if (mine !== turn.current) return;
      }
    } catch (e) {
      if (mine === turn.current) setProblem(`Voix : ${(e as Error).message}`);
    }
    if (mine === turn.current) setPhase(then);
  }, []);

  const latest = useRef(state);
  latest.current = state;
  const lastKey = (s: typeof state) => s?.exchanges.at(-1)?.askedAt ?? null;
  const finish = useCallback(async () => {
    const current = recording.current;
    if (!current) return;
    recording.current = null;
    const mine = turn.current;
    setPhase("understanding");
    const blob = await current.finish();
    if (mine !== turn.current) return;
    const fail = (text: string) => {
      setProblem(text);
      setPhase("idle");
    };
    if (!blob) return fail("Trop court : parle un peu plus longtemps.");
    try {
      const response = await host().fetch("/api/jarvis/listen", { method: "POST", headers: { "content-type": blob.type }, body: blob });
      if (mine !== turn.current) return;
      if (!response.ok) return fail(await response.text());
      const { text } = (await response.json()) as { text: string };
      if (mine !== turn.current) return;
      if (!text) return fail("Je n'ai rien entendu, Monsieur.");
      setHeard(text);
      setPhase("thinking");
      awaited.current = { turn: mine, question: text, before: lastKey(latest.current) };
      if (!(await ask(text, true)) && mine === turn.current) {
        awaited.current = null;
        setPhase("idle"); // the reason is shown by the conversation
      }
    } catch {
      if (mine === turn.current) fail("Le Cockpit ne répond pas.");
    }
  }, [ask]);

  const start = useCallback(
    async (handsFree: boolean) => {
      cancel();
      const mine = turn.current;
      setHeard("");
      setProblem(null);
      said.current = "";
      setPhase("listening");
      try {
        const opened = await sound.current.record();
        if (mine !== turn.current) return opened.cancel(); // cancelled before the microphone opened
        recording.current = opened;
      } catch (e) {
        if (mine !== turn.current) return;
        const { name, message } = e as Error;
        setProblem(name === "NotAllowedError" ? "Micro refusé : autorise-le dans le navigateur." : `Micro indisponible : ${message}`);
        return setPhase("idle");
      }
      const levels = new Uint8Array(128);
      const began = performance.now();
      let spoke = 0;
      const timer = setInterval(() => {
        if (mine !== turn.current || !recording.current) return clearInterval(timer);
        sound.current.readLevels(levels);
        const now = performance.now();
        // Low bands only: where a voice is, and where a fan is not much
        if (levels.subarray(1, 24).reduce((a, b) => a + b, 0) / 23 > VOICE_LEVEL) spoke = now;
        if ((handsFree && spoke && now - spoke > SILENCE_MS) || now - began > MAX_RECORDING_MS) {
          clearInterval(timer);
          void finish();
        }
      }, 100);
    },
    [cancel, finish],
  );

  // The answer to the question asked out loud has arrived, or Jarvis needs an approval first
  useEffect(() => {
    const waiting = awaited.current;
    if (!waiting || waiting.turn !== turn.current || !state) return;
    if (state.pending && said.current !== state.pending.id) {
      said.current = state.pending.id;
      void speak("J'ai besoin de votre accord, Monsieur.", waiting.turn, "thinking");
      return;
    }
    const last = state.exchanges.at(-1);
    if (last && last.question === waiting.question && lastKey(state) !== waiting.before) {
      awaited.current = null;
      setPhase("thinking");
      sound.current.hush();
      void speak(last.answer, waiting.turn, "idle");
    } else if (!state.busy && (state.error || !state.reachable)) {
      awaited.current = null;
      setPhase("idle");
    }
  }, [state, speak]);

  const readLevels = useCallback((into: Uint8Array<ArrayBuffer>) => sound.current.readLevels(into), []);
  return { phase, heard, problem, readLevels, start, finish, cancel };
}
