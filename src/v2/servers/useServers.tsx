// State of the servers, read once for the whole interface (tile, banner, page) and refreshed every minute.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { ServersData } from "../../../shared/types.ts";
import { useApi } from "../../api.ts";

const REFRESH_MS = 60_000;

interface Servers {
  enabled: boolean;
  data: ServersData | null;
  error: string | null;
  now: Date;
  reload: () => void;
}

const ServersContext = createContext<Servers | null>(null);

export function useServers(): Servers {
  const servers = useContext(ServersContext);
  if (!servers) throw new Error("useServers() outside of <ServersProvider>");
  return servers;
}

export function ServersProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const { data, error, reload: load } = useApi<ServersData>("/api/servers", enabled);
  const [now, setNow] = useState(() => new Date());
  const reload = useCallback(() => {
    setNow(new Date());
    load();
  }, [load]);
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => document.visibilityState === "visible" && reload(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [enabled, reload]);
  return <ServersContext.Provider value={{ enabled, data, error, now, reload }}>{children}</ServersContext.Provider>;
}
