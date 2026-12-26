// "Annuler" instead of "Are you sure?": the action is announced at once and really done a few seconds later.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { host } from "./host.ts";

const DELAY_MS = 6000;

interface Deferred {
  id: string;
  label: string;
  /** Does it for good. Must survive the page being closed (postNow). */
  commit: () => Promise<unknown> | void;
}

interface Undo {
  /** Announces an action, done after a few seconds unless it is undone. */
  defer: (action: Deferred) => void;
  /** True while an action waits: the interface already shows its result. */
  isPending: (id: string) => boolean;
}

const UndoContext = createContext<Undo | null>(null);

export function useUndo(): Undo {
  const undo = useContext(UndoContext);
  if (!undo) throw new Error("useUndo() outside of <UndoProvider>");
  return undo;
}

export function UndoProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<Deferred | null>(null);
  // Ids stay hidden until the commit is over, otherwise the item would flash back
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const waiting = useRef<{ action: Deferred; timer: ReturnType<typeof setTimeout> } | null>(null);

  const release = useCallback(
    (id: string) =>
      setPending((ids) => {
        const next = new Set(ids);
        next.delete(id);
        return next;
      }),
    [],
  );
  const flush = useCallback(() => {
    const entry = waiting.current;
    if (!entry) return;
    clearTimeout(entry.timer);
    waiting.current = null;
    setCurrent(null);
    void Promise.resolve(entry.action.commit()).finally(() => release(entry.action.id));
  }, [release]);
  const defer = useCallback(
    (action: Deferred) => {
      flush(); // one at a time: the previous one is done now
      waiting.current = { action, timer: setTimeout(flush, DELAY_MS) };
      setPending((ids) => new Set(ids).add(action.id));
      setCurrent(action);
    },
    [flush],
  );
  const cancel = () => {
    if (!waiting.current) return;
    clearTimeout(waiting.current.timer);
    release(waiting.current.action.id);
    waiting.current = null;
    setCurrent(null);
  };

  useEffect(() => {
    addEventListener("pagehide", flush);
    return () => removeEventListener("pagehide", flush);
  }, [flush]);

  const isPending = useCallback((id: string) => pending.has(id), [pending]);
  return (
    <UndoContext.Provider value={{ defer, isPending }}>
      {children}
      <div className="snackbar-zone" role="status">
        {current && (
          <div className="snackbar">
            <span>{current.label}</span>
            <button onClick={cancel}>Annuler</button>
          </div>
        )}
      </div>
    </UndoContext.Provider>
  );
}

/** POST that still leaves when the page is being closed. */
export const postNow = (route: string, body: unknown): Promise<boolean> =>
  host()
    .fetch(route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: true })
    .then(
      (r) => r.ok,
      () => false,
    );
