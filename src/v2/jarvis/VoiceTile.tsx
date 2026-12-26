// Talking with Jarvis: the ring to click on a computer, a full screen on a phone.
import { useEffect, useRef } from "react";
import type { JarvisState } from "../../../shared/types.ts";
import { Icon } from "../../components/Icon.tsx";
import { capital } from "../format.ts";
import { plainText } from "../../../shared/jarvis-markdown.ts";
import { Ring } from "./Ring.tsx";
import type { Voice } from "./useVoice.ts";

/** What Jarvis is doing, whoever asked. */
function status(state: JarvisState | null, voice: Voice): string {
  if (voice.phase === "listening") return "Je vous écoute, Monsieur";
  if (voice.phase === "understanding") return "Un instant, Monsieur…";
  if (voice.phase === "speaking") return "Jarvis parle";
  if (!state) return "Un instant…";
  if (!state.reachable) return "Injoignable";
  if (state.pending) return "Attend ton accord";
  if (state.busy || voice.phase === "thinking") return `${capital(state.activity || "réfléchit")}…`;
  return "Parler à Jarvis";
}

const heardNow = (voice: Voice) => voice.phase === "listening" || voice.phase === "speaking";
const working = (state: JarvisState | null, voice: Voice) => !!state?.busy || voice.phase === "understanding" || voice.phase === "thinking";

export function VoiceTile({ state, voice }: { state: JarvisState | null; voice: Voice }) {
  const { phase } = voice;
  const busyElsewhere = phase === "idle" && (!state?.reachable || state.busy);
  const press = () => (phase === "idle" ? voice.start(true) : phase === "listening" ? voice.finish() : voice.cancel());
  const hint =
    phase === "listening"
      ? "Un silence envoie ta question, Échap l'annule"
      : phase === "speaking"
        ? "Clique pour l'interrompre"
        : phase === "idle" && !busyElsewhere
          ? "ou maintiens la barre d'espace"
          : voice.heard && `« ${voice.heard} »`;
  return (
    <button className="tile hero ring-tile" onClick={press} disabled={busyElsewhere}>
      <Ring working={working(state, voice)} readLevels={heardNow(voice) ? voice.readLevels : undefined} />
      <strong role="status">{status(state, voice)}</strong>
      <span>{hint}</span>
    </button>
  );
}

/** Full screen on a phone: ring, what was understood, answer, and three big buttons. */
export function VoiceScreen({
  state,
  voice,
  onClose,
  onWrite,
}: {
  state: JarvisState | null;
  voice: Voice;
  onClose: () => void;
  onWrite: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  const { phase, heard, problem } = voice;
  const last = state?.exchanges.at(-1);
  const answer = heard && last?.question === heard && !state?.busy ? plainText(last.answer) : "";
  const main =
    phase === "listening"
      ? { label: "Envoyer", icon: "send" as const, act: voice.finish }
      : phase === "idle"
        ? { label: "Parler", icon: "mic" as const, act: () => voice.start(true) }
        : { label: "Interrompre", icon: "stop" as const, act: voice.cancel };
  return (
    <dialog ref={dialog} className="voice-screen" aria-label="Parler à Jarvis" onClose={onClose}>
      <p className="voice-status" role="status">
        {status(state, voice)}
      </p>
      <Ring working={working(state, voice)} readLevels={heardNow(voice) ? voice.readLevels : undefined} />
      <div className="voice-text">
        {heard && <p>« {heard} »</p>}
        {answer && <p className="voice-answer">{answer}</p>}
        {problem && <p className="problem">{problem}</p>}
        {state?.pending && <p>Ferme cet écran pour lire sa demande et répondre.</p>}
      </div>
      <form method="dialog" className="voice-buttons">
        <button aria-label="Fermer">
          <Icon name="close" size={24} />
        </button>
        <button type="button" className="main" aria-label={main.label} onClick={main.act}>
          <Icon name={main.icon} size={34} />
        </button>
        <button aria-label="Écrire" onClick={onWrite}>
          <Icon name="keyboard" size={24} />
        </button>
      </form>
    </dialog>
  );
}
