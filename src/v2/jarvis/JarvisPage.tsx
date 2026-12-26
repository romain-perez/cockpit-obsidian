// Conversation with Jarvis: the same one as on Telegram and in the desktop bar.
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import type { JarvisExchange, JarvisSource, JarvisState } from "../../../shared/types.ts";
import { Icon } from "../../components/Icon.tsx";
import { dayOfMonth, toIsoDate } from "../../utils.ts";
import { AppPage } from "../AppPage.tsx";
import { capital, dayName, hours } from "../format.ts";
import { agendaLink } from "../routes.ts";
import { moment } from "../servers/time.ts";
import { Sheet } from "../Sheet.tsx";
import { Answer } from "./Answer.tsx";
import { useJarvis } from "./useJarvis.tsx";
import { useVoice, type Voice } from "./useVoice.ts";
import { VoiceScreen, VoiceTile } from "./VoiceTile.tsx";

const SOURCE_NAMES: Record<JarvisSource, string> = { local: "PC", telegram: "Telegram", voice: "Voix", cockpit: "Cockpit" };
const SUGGESTIONS = [
  { short: "Ma semaine", question: "Qu'est-ce que j'ai cette semaine ?" },
  { short: "Les serveurs", question: "Comment vont les serveurs ?" },
  { short: "Mon journal", question: "Résume mon journal d'hier" },
];
const MAX_QUESTION = 4000;

export function JarvisPage() {
  const { enabled, state, problem, ask, reset } = useJarvis();
  const [confirming, setConfirming] = useState(false);
  const voice = useVoice();
  const [talking, setTalking] = useState(false); // full screen, on a phone
  const field = useRef<HTMLTextAreaElement>(null);
  useSpaceBar(voice, enabled && !confirming && !!state?.reachable && !state.busy);
  if (!enabled)
    return (
      <AppPage page="jarvis" title="Jarvis">
        <section className="tile">
          <p>Jarvis n'est pas configuré.</p>
          <p className="muted small">Section « jarvis » de cockpit.config.json.</p>
        </section>
      </AppPage>
    );
  const ready = !!state?.reachable && !state.busy;
  return (
    <AppPage page="jarvis" title="Jarvis">
      <button className="button new-conversation" disabled={!ready || !state.exchanges.length} onClick={() => setConfirming(true)}>
        Nouvelle<span> conversation</span>
      </button>
      <div className="jarvis">
        <section className="conversation" aria-label="Conversation">
          <Messages state={state} />
          <div className="suggestions phone-only">
            {SUGGESTIONS.map((s) => (
              <button key={s.short} className="button" disabled={!ready} onClick={() => ask(s.question)}>
                {s.short}
              </button>
            ))}
          </div>
          {(problem || (state && !state.reachable)) && (
            <p className="problem" role="alert">
              {problem ?? state!.error}
            </p>
          )}
          {voice.problem && !talking && (
            <p className="problem" role="alert">
              {voice.problem}
            </p>
          )}
          <div className="composer-row">
            <Composer ready={ready} ask={ask} field={field} />
            <button
              className="talk"
              disabled={!ready}
              aria-label="Parler à Jarvis"
              onClick={() => {
                setTalking(true);
                voice.start(true);
              }}
            >
              <Icon name="mic" size={26} />
            </button>
          </div>
        </section>
        <aside>
          <VoiceTile state={state} voice={voice} />
          <section className="tile color-accent">
            <h2>Demandes rapides</h2>
            {SUGGESTIONS.map((s) => (
              <button key={s.short} className="button" disabled={!ready} onClick={() => ask(s.question)}>
                {s.question}
              </button>
            ))}
          </section>
          <p className="muted under-tile">Même conversation sur Telegram et Caelestia</p>
        </aside>
      </div>
      {talking && (
        <VoiceScreen
          state={state}
          voice={voice}
          onClose={() => {
            voice.cancel();
            setTalking(false);
          }}
          onWrite={() => setTimeout(() => field.current?.focus())} // once the screen is closed
        />
      )}
      {confirming && (
        <Sheet title="Nouvelle conversation ?" onClose={() => setConfirming(false)}>
          <p>Jarvis oubliera celle-ci, ici et sur ses autres interfaces. Le journal et tes notes ne changent pas.</p>
          <form method="dialog" className="buttons end">
            <button className="button">Annuler</button>
            <button className="button action" onClick={() => reset()}>
              Recommencer
            </button>
          </form>
        </Sheet>
      )}
    </AppPage>
  );
}

/** Computer: the space bar held down records, released sends; Escape gives up or interrupts. */
function useSpaceBar(voice: Voice, ready: boolean) {
  const latest = useRef({ voice, ready });
  latest.current = { voice, ready };
  useEffect(() => {
    let held = false;
    const onDown = (e: globalThis.KeyboardEvent) => {
      const { voice, ready } = latest.current;
      if (e.key === "Escape" && voice.phase !== "idle") return voice.cancel();
      if (e.code !== "Space" || e.repeat || e.ctrlKey || e.altKey || e.metaKey) {
        if (e.code === "Space" && held) e.preventDefault(); // repeated: no scrolling while recording
        return;
      }
      // The space bar already means something in a field, on a button and in a dialog
      if ((e.target as HTMLElement).closest("input, textarea, select, button, a, summary, dialog")) return;
      e.preventDefault();
      if (!ready && voice.phase === "idle") return;
      held = true;
      voice.start(false);
    };
    const onUp = (e: globalThis.KeyboardEvent) => {
      if (e.code !== "Space" || !held) return;
      held = false;
      e.preventDefault();
      latest.current.voice.finish();
    };
    // The window lost the keyboard: the release will never be seen
    const onBlur = () => {
      if (held) latest.current.voice.cancel();
      held = false;
    };
    addEventListener("keydown", onDown);
    addEventListener("keyup", onUp);
    addEventListener("blur", onBlur);
    return () => {
      removeEventListener("keydown", onDown);
      removeEventListener("keyup", onUp);
      removeEventListener("blur", onBlur);
    };
  }, []);
}

function Messages({ state }: { state: JarvisState | null }) {
  const { approve } = useJarvis();
  const box = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const last = state?.exchanges.at(-1);
  // New message: show it, unless the user is reading further up
  const mark = `${state?.exchanges.length}|${last?.askedAt}|${state?.current?.question}|${state?.pending?.id}`;
  const following = useRef(true);
  useEffect(() => {
    // "end": on a phone the whole page scrolls, and the margin of the styles keeps the field out of the way
    if (following.current) end.current?.scrollIntoView({ block: "end" });
  }, [mark]);
  return (
    <div
      className="messages"
      ref={box}
      role="log"
      tabIndex={0}
      onScroll={({ currentTarget: e }) => (following.current = e.scrollHeight - e.scrollTop - e.clientHeight < 80)}
    >
      {state && !state.exchanges.length && !state.current && <p className="muted">Rien pour l'instant. Pose-lui une question.</p>}
      {state?.exchanges.map((exchange, i) => (
        <Exchange key={`${exchange.askedAt}-${i}`} exchange={exchange} />
      ))}
      {state?.current && (
        <>
          <Question text={state.current.question} detail={`${SOURCE_NAMES[state.current.source]}, à l'instant`} />
          {state.pending ? (
            <section className="approval" aria-label="Demande d'accord">
              <p>{state.pending.description || "Puis-je lancer cette commande, Monsieur ?"}</p>
              <pre>{state.pending.command}</pre>
              <div className="buttons">
                <button className="button action" onClick={() => approve(state.pending!.id, true)}>
                  Autoriser
                </button>
                <button className="button" onClick={() => approve(state.pending!.id, false)}>
                  Refuser
                </button>
              </div>
            </section>
          ) : (
            <p className="muted working">{capital(state.activity || "réfléchit")}…</p>
          )}
        </>
      )}
      {!state?.busy && state?.reachable && state.error && <p className="problem">{state.error}</p>}
      <div ref={end} className="messages-end" />
    </div>
  );
}

const Question = ({ text, detail }: { text: string; detail: string }) => (
  <div className="question">
    <p>{text}</p>
    <small>{detail}</small>
  </div>
);

function Exchange({ exchange }: { exchange: JarvisExchange }) {
  const { question, answer, source, askedAt, added, failed } = exchange;
  const now = new Date();
  const when = askedAt ? moment(new Date(askedAt).getTime() / 1000, now).replace("aujourd'hui, ", "") : "";
  return (
    <>
      <Question text={question} detail={[SOURCE_NAMES[source], when].filter(Boolean).join(", ")} />
      <div className={`answer${failed ? " problem" : ""}`}>
        <Answer text={answer} />
        {added.map((event) => (
          <div key={event.date + event.title} className="event-card">
            <span className="day-number">{dayOfMonth(event.date)}</span>
            <span>
              <strong>{event.title}</strong>
              <small>
                {dayName(toIsoDate(now), event.date)}, {hours(event.start)}
              </small>
            </span>
            <a className="button dark" href={agendaLink(event.date)}>
              Ouvrir
            </a>
          </div>
        ))}
      </div>
    </>
  );
}

interface ComposerProps {
  ready: boolean;
  ask: (question: string) => Promise<boolean>;
  field: RefObject<HTMLTextAreaElement | null>;
}

function Composer({ ready, ask, field }: ComposerProps) {
  const [text, setText] = useState("");
  // The field grows with the text (six lines at most, see the styles)
  useEffect(() => {
    const element = field.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [text, field]);
  const send = async () => {
    const question = text.trim();
    if (!question || !ready) return;
    setText("");
    if (!(await ask(question))) setText((typed) => typed || question); // refused: nothing typed is lost
    field.current?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void send();
  };
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <textarea
        ref={field}
        rows={1}
        maxLength={MAX_QUESTION}
        aria-label="Message à Jarvis"
        placeholder="Demander à Jarvis"
        enterKeyHint="send"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKey}
      />
      <button className="button action" disabled={!ready || !text.trim()} aria-label="Envoyer">
        <Icon name="send" size={20} />
      </button>
    </form>
  );
}
