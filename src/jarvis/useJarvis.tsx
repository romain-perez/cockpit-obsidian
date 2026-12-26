// The conversation, read once for the whole interface: often on its page or while Jarvis answers, rarely elsewhere.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { JarvisState } from "../../shared/types.ts";
import { post } from "../api.ts";
import { host } from "../host.ts";

const BUSY_MS = 1000;
const PAGE_MS = 4000;
const ELSEWHERE_MS = 45_000;

interface Jarvis {
  enabled: boolean;
  state: JarvisState | null;
  /** Why the last request was refused (Jarvis busy, silent…). */
  problem: string | null;
  /** All three resolve to false when it did not work (see `problem`). */
  ask: (question: string, spoken?: boolean) => Promise<boolean>;
  approve: (id: string, approved: boolean) => Promise<boolean>;
  reset: () => Promise<boolean>;
}

const JarvisContext = createContext<Jarvis | null>(null);

export function useJarvis(): Jarvis {
  const jarvis = useContext(JarvisContext);
  if (!jarvis) throw new Error("useJarvis() outside of <JarvisProvider>");
  return jarvis;
}

export function JarvisProvider({ enabled, onPage, children }: { enabled: boolean; onPage: boolean; children: ReactNode }) {
  const [state, setState] = useState<JarvisState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // An answer read before an action must not overwrite its result
  const version = useRef(0);

  const load = useCallback(async () => {
    const asked = version.current;
    try {
      const response = await host().fetch("/api/jarvis");
      if (response.ok && asked === version.current) setState((await response.json()) as JarvisState);
    } catch {
      /* the Cockpit itself is down: the next reading will tell */
    }
  }, []);

  const every = state?.busy ? BUSY_MS : onPage ? PAGE_MS : ELSEWHERE_MS;
  useEffect(() => {
    if (!enabled) return;
    load();
    const refresh = () => document.visibilityState === "visible" && load();
    const timer = setInterval(refresh, every);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, every, load]);

  const act = useCallback(async (route: string, body: unknown): Promise<boolean> => {
    version.current++;
    setProblem(null);
    try {
      const response = await post(`/api/jarvis/${route}`, body);
      if (response.ok) setState((await response.json()) as JarvisState);
      else setProblem((await response.text()) || "Jarvis a refusé.");
      return response.ok;
    } catch {
      setProblem("Le Cockpit ne répond pas.");
      return false;
    } finally {
      version.current++;
    }
  }, []);
  const ask = useCallback((question: string, spoken = false) => act("ask", { question, spoken }), [act]);
  const approve = useCallback((id: string, approved: boolean) => act("approve", { id, approved }), [act]);
  const reset = useCallback(() => act("reset", {}), [act]);

  return <JarvisContext.Provider value={{ enabled, state, problem, ask, approve, reset }}>{children}</JarvisContext.Provider>;
}
