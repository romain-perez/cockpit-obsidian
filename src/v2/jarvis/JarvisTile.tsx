// Home tile: what Jarvis waits for, does, or said last.
import { plainText } from "../../../shared/jarvis-markdown.ts";
import { useJarvis } from "./useJarvis.tsx";

export function JarvisTile() {
  const { enabled, state } = useJarvis();
  if (!enabled) return <p className="muted">Jarvis n'est pas configuré.</p>;
  if (!state) return <p className="muted">Un instant…</p>;
  if (!state.reachable) return <p className="muted">{state.error}</p>;
  if (state.pending) return <p className="attention">Il attend ton accord</p>;
  if (state.busy) return <p>Il {state.activity || "réfléchit"}…</p>;
  const last = state.exchanges.at(-1);
  return last ? <p className="last-answer">{plainText(last.answer)}</p> : <p className="muted">À votre service, Monsieur.</p>;
}
