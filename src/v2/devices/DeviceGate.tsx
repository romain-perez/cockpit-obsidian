// First thing shown: the Cockpit on a device already allowed, otherwise how to ask for access.
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { DeviceState } from "../../../shared/types.ts";
import { post } from "../../api.ts";
import { Shadow } from "../Shadow.tsx";

const POLL_MS = 3000;

/** A first idea of the name, to be corrected if needed (an iPad says it is a Mac). */
function guessName(): string {
  const agent = navigator.userAgent;
  if (/iPhone/.test(agent)) return "iPhone";
  if (/iPad/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) return "iPad";
  if (/Android/.test(agent)) return "Android";
  return /Windows/.test(agent) ? "PC Windows" : /Macintosh/.test(agent) ? "Mac" : "PC Linux";
}

export function DeviceGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DeviceState | null>(null);
  const [name, setName] = useState(guessName);
  const [problem, setProblem] = useState<string | null>(null);

  const check = useCallback(async () => {
    try {
      const response = await fetch("/api/device");
      if (!response.ok) throw new Error(await response.text());
      setState((await response.json()) as DeviceState);
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message || "Le Cockpit ne répond pas.");
    }
  }, []);
  useEffect(() => {
    void check();
  }, [check]);
  const waiting = state?.status === "waiting";
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(check, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, check]);

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const response = await post("/api/device", { name });
      if (!response.ok) return setProblem(await response.text());
      setState((await response.json()) as DeviceState);
      setProblem(null);
    } catch {
      setProblem("Le Cockpit ne répond pas.");
    }
  };

  if (state?.status === "allowed") return children;
  if (!state) return <p className="loading">{problem ?? "Ouverture du Cockpit…"}</p>;
  return (
    <main className="gate">
      <section className="tile hero">
        <Shadow />
        {state.status === "waiting" ? (
          <>
            <h1>Code à confirmer</h1>
            <p className="gate-code" aria-live="polite">
              {state.code.slice(0, 3)} {state.code.slice(3)}
            </p>
            <p>Sur un appareil déjà autorisé : Applis, puis Appareils. Cette page s'ouvrira toute seule.</p>
            <p className="small">Le code est valable 10 minutes.</p>
          </>
        ) : (
          <form onSubmit={ask}>
            <h1>Nouvel appareil</h1>
            <p>Le Cockpit ne s'ouvre que sur les appareils autorisés.</p>
            <label>
              Nom de cet appareil
              <input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <button className="button action">Demander l'accès</button>
          </form>
        )}
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
      </section>
    </main>
  );
}
