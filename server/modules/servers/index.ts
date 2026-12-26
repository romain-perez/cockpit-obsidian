// Servers module: state of the servers at home, and the few actions allowed on them. Everything goes through
// Jarvis, which has the report of the watcher and its own fixed list of actions (config: jarvis, servers).
//   GET  /api/servers            state, services, backups, history of the alerts (last known state if Jarvis is down)
//   POST /api/servers/restart    { target }  one of the "restart" names of the configuration
//   POST /api/servers/backup     backs up the server that runs Jarvis, about a minute
import { config } from "../../config.ts";
import { HttpError, sendJson } from "../../core/http.ts";
import { callJarvis } from "../../core/jarvis.ts";
import type { CockpitModule } from "../../core/module.ts";
import type { ServersData } from "../../../shared/types.ts";
import { buildReport, unreachable } from "./report.ts";

/** A little more than the longest action. */
const ACTION_TIMEOUT_MS = 185_000;

async function act(action: string, target: string): Promise<{ message: string }> {
  const { ok, message } = (await callJarvis("/api/servers/action", { action, target }, ACTION_TIMEOUT_MS)) as {
    ok?: boolean;
    message?: string;
  };
  if (!ok) throw new HttpError(502, message ?? "L'action a échoué.");
  return { message: message ?? "C'est fait." };
}

let last: ServersData | null = null;
/** State of the servers, or the last one known when Jarvis does not answer. */
export async function readServers(): Promise<ServersData> {
  if (!config().jarvis.enabled) throw new HttpError(404, "Jarvis n'est pas configuré.");
  try {
    return (last = buildReport(await callJarvis("/api/servers"), config().servers, Date.now() / 1000));
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    return unreachable(e.message, last);
  }
}

export const serversModule: CockpitModule = {
  manifest: {
    id: "servers",
    name: "Serveurs",
    version: "1.0.0",
    icon: "activity",
    description: "État des serveurs, sauvegardes, alertes et redémarrage des services.",
  },
  registerRoutes(router) {
    router.get("", async ({ res }) => sendJson(res, await readServers()));
    router.post("/restart", async ({ res, body }) => {
      const { target } = await body();
      if (typeof target !== "string" || !config().servers.services.some((s) => s.restart === target))
        throw new HttpError(400, "Ce service ne peut pas être redémarré d'ici.");
      sendJson(res, await act("restart", target));
    });
    router.post("/backup", async ({ res }) => sendJson(res, await act("backup", "pi")));
  },
};
