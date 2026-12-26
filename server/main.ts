// Local server of the Cockpit (listens on 127.0.0.1 only).
//   GET  /api/config                    public configuration for the interface (no secret, no absolute path)
//   GET  /api/device                    is this device allowed? (the only data route open to an unknown device)
//   POST /api/device                    { name, scope? } → asks for access, answers with the code to confirm
//   GET  /api/devices                   devices allowed, requests; POST /allow { code }, /remove { id }
//   GET  /api/modules                   modules switched on (manifests); /api/<id>/… belongs to module <id>
//                                       (agenda: see server/modules/agenda/index.ts)
//   GET  /api/today[?date=]             "Aujourd'hui" space (school of the day, active projects, tasks, journal)
//   GET  /api/school[?date=]            "École" space
//   GET  /api/projects                  dev projects + code folders without a sheet
//   GET  /api/personal                  personal folders + recent notes
//   GET  /api/activity                  journal + activity over 90 days
//   GET  /api/search?q=                 search in the vault (never excluded nor private folders)
//   GET  /api/schedule                  source of the course schedule
//   GET  /api/drive                     Drive status + upload in progress (live output)
//   GET  /api/google                    Google sync status; /connect → OAuth consent; /callback ← Google's answer
//   GET  /api/widget                    compact data for the desktop bar widget (extras/caelestia)
//   POST /api/tasks/dismiss             { id, fingerprint } → task hidden until it changes
//   POST /api/tasks/restore             { id } → hidden task shown again
//   POST /api/tasks/tick                { module, exam } → "- [x] Test N" in the module note
//   POST /api/open-note                 { link: "obsidian://open?vault=…" } → opens the note and shows Obsidian
//   POST /api/open-folder               { path: "~/github/portfolio" } → opens a known code folder in the editor
//   POST /api/google/sync               synchronizes now
//   POST /api/drive/check               runs the Drive check again (command -n)
//   POST /api/drive/upload              uploads (command -y), the only command the Cockpit can run
//   anything else                       compiled interface (dist/)
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { hostAllowed, HttpError, originAllowed, readBody, redirect, sendJson, sendText } from "./core/http.ts";
import { approve, deviceAllowed, deviceState, listDevices, removeDevice, requestAccess } from "./core/devices.ts";
import { ModuleRegistry } from "./core/registry.ts";
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { ConfigError, config, expandHome, loadConfigFromDisk, PROJECT_ROOT, publicConfig, setConfig } from "./config.ts";
import { isIsoDate } from "./core/dates.ts";
import { isAllowedNoteLink } from "./core/markdown.ts";
import { resolveStaticFile } from "./core/static.ts";

// The configuration is loaded BEFORE any other module of the Cockpit runs.
try {
  const { config: loaded, warnings } = loadConfigFromDisk();
  setConfig(loaded);
  for (const warning of warnings) console.warn(`Attention : ${warning}`);
} catch (e) {
  console.error(e instanceof ConfigError ? e.message : e);
  process.exit(1);
}

const { openInEditor, openInObsidian } = await import("./desktop.ts");
const { checkDrive, driveStatus, startUpload, uploadStatus } = await import("./drive.ts");
const { authorizationUrl, completeAuthorization } = await import("./google/auth.ts");
const { googleStatus, syncGoogle, syncGoogleSoon } = await import("./google/sync.ts");
const { allowedFolders, buildProjects } = await import("./projects/projects.ts");
const { buildSchoolData } = await import("./school/school-data.ts");
const { refreshSchedule, scheduleSource } = await import("./school/schedule.ts");
const { buildToday } = await import("./today.ts");
const { buildWidget } = await import("./widget.ts");
const { dismissTask, restoreTask } = await import("./tasks.ts");
const { tickExam } = await import("./school/modules.ts");
const { buildActivity } = await import("./vault/journal.ts");
const { buildPersonalData } = await import("./vault/personal.ts");
const { search } = await import("./vault/search.ts");
const { builtInModules } = await import("./modules/index.ts");

const modules = new ModuleRegistry(builtInModules, config().modules);
for (const id of Object.keys(config().modules))
  if (!builtInModules.some((module) => module.manifest.id === id))
    console.warn(`Attention : modules.${id} : module inconnu, réglage ignoré.`);

const DIST = join(PROJECT_ROOT, "dist/");
const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};
async function handleGet(url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const date = url.searchParams.get("date");
  const forcedDate = date && isIsoDate(date) ? date : undefined;
  switch (url.pathname) {
    case "/api/config":
      sendJson(res, publicConfig());
      return true;
    case "/api/devices":
      sendJson(res, listDevices(req));
      return true;
    case "/api/modules":
      sendJson(res, modules.list());
      return true;
    case "/api/today":
      sendJson(res, await buildToday(forcedDate));
      return true;
    case "/api/school":
      sendJson(res, buildSchoolData(forcedDate));
      return true;
    case "/api/projects":
      sendJson(res, await buildProjects());
      return true;
    case "/api/personal":
      sendJson(res, buildPersonalData());
      return true;
    case "/api/activity":
      sendJson(res, await buildActivity());
      return true;
    case "/api/search":
      sendJson(res, search(url.searchParams.get("q") ?? ""));
      return true;
    case "/api/schedule":
      sendJson(res, scheduleSource());
      return true;
    case "/api/drive":
      sendJson(res, { status: driveStatus(), upload: uploadStatus() });
      return true;
    case "/api/widget":
      sendJson(res, await buildWidget());
      return true;
    case "/api/google":
      sendJson(res, googleStatus());
      return true;
    case "/api/google/connect":
      redirect(res, authorizationUrl());
      return true;
    case "/api/google/callback": {
      const code = url.searchParams.get("code"),
        state = url.searchParams.get("state") ?? "";
      let message = "Google est connecté : la synchronisation démarre.";
      try {
        if (!code) throw new Error(url.searchParams.get("error") ?? "réponse sans code");
        await completeAuthorization(code, state);
        syncGoogle();
      } catch (e) {
        message = `Connexion Google impossible : ${(e as Error).message}`;
      }
      redirect(res, `/?google=${encodeURIComponent(message)}#agenda`);
      return true;
    }
  }
  return false;
}

async function handlePost(url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  if (!originAllowed(req)) throw new HttpError(403, "Origine refusée");
  switch (url.pathname) {
    case "/api/devices/allow":
      await approve((await readBody(req)).code);
      sendText(res, 204);
      return true;
    case "/api/devices/remove":
      await removeDevice((await readBody(req)).id);
      sendText(res, 204);
      return true;
    case "/api/google/sync":
      syncGoogle();
      sendText(res, 202);
      return true;
    case "/api/drive/check":
      checkDrive();
      sendText(res, 202);
      return true;
    case "/api/drive/upload":
      sendText(res, startUpload() ? 202 : 409);
      return true;
    case "/api/tasks/dismiss": {
      const { id, fingerprint } = await readBody(req);
      const today = await buildToday();
      const existing = new Set([...today.tasks, ...today.hiddenTasks].map((t) => t.id));
      if (typeof id !== "string" || !existing.has(id)) throw new HttpError(404, "Tâche introuvable.");
      if (!(await dismissTask(id, fingerprint, existing))) throw new HttpError(400, "Tâche invalide.");
      sendText(res, 204);
      return true;
    }
    case "/api/tasks/restore": {
      sendText(res, (await restoreTask((await readBody(req)).id)) ? 204 : 404);
      return true;
    }
    case "/api/tasks/tick": {
      const { module, exam } = await readBody(req);
      if (!(await tickExam(module, exam))) throw new HttpError(404, "Test introuvable dans la note du module.");
      syncGoogleSoon();
      sendText(res, 204);
      return true;
    }
    case "/api/open-note": {
      const { link } = await readBody(req);
      if (!isAllowedNoteLink(link)) throw new HttpError(400, "Lien refusé : seulement obsidian://open vers le coffre configuré.");
      if (!config().desktop.enabled) throw new HttpError(409, "Le serveur n'est pas sur cet ordinateur.");
      openInObsidian(link);
      sendText(res, 204);
      return true;
    }
    case "/api/open-folder": {
      const { path } = await readBody(req);
      if (!config().desktop.enabled) throw new HttpError(409, "Le serveur n'est pas sur cet ordinateur.");
      const absolute = typeof path === "string" ? expandHome(path) : "";
      if (!absolute || !(await allowedFolders()).has(absolute))
        throw new HttpError(400, "Dossier refusé : seulement les dossiers de code connus du Cockpit.");
      await openInEditor(absolute);
      sendText(res, 204);
      return true;
    }
  }
  return false;
}

/** Files of the compiled interface (unknown paths fall back to index.html). */
function serveInterface(url: URL, res: ServerResponse): void {
  const file = resolveStaticFile(DIST, url.pathname);
  if (!existsSync(file)) return sendText(res, 503, "Interface pas encore compilée : lance « npm run build » dans le dossier du projet.");
  res.writeHead(200, { "content-type": CONTENT_TYPES[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  try {
    if (!hostAllowed(req)) return sendText(res, 403, "Nom d'hôte refusé (server.allowedOrigins)");
    if (url.pathname === "/api/device") {
      if (req.method === "GET") return sendJson(res, await deviceState(req, res));
      if (req.method !== "POST" || !originAllowed(req)) return sendText(res, 403, "Origine refusée");
      return sendJson(res, await requestAccess(req, res, await readBody(req)));
    }
    // Everything else under /api is data; the rest is the interface, the same for everyone
    if (url.pathname.startsWith("/api/") && !(await deviceAllowed(req, url.pathname)))
      return sendText(res, 401, "Appareil non autorisé : recharge la page.");
    if (req.method === "GET" && (await handleGet(url, req, res))) return;
    if (req.method === "POST" && (await handlePost(url, req, res))) return;
    if (await modules.handle(url, req, res)) return;
    if (url.pathname.startsWith("/api/")) return sendText(res, 404, "Route inconnue");
    // Address of the v2 while it was being built; browsers keep what follows the #
    if (/^\/v2\/?$/.test(url.pathname)) return redirect(res, `/${url.search}`);
    serveInterface(url, res);
  } catch (e) {
    if (e instanceof HttpError) return sendText(res, e.status, e.message);
    console.error(e);
    sendText(res, 500, `Erreur du Cockpit : ${(e as Error).message}`);
  }
});

// Online schedule and Google sync: at startup, then every N hours; phone events read every few minutes
const { schedule, google, server: settings } = config();
refreshSchedule().then(syncGoogle);
setInterval(() => refreshSchedule().then(syncGoogle), schedule.refreshHours * 3_600_000);
if (google.enabled) setInterval(syncGoogle, google.pollMinutes * 60_000);
// Started by the Obsidian plugin: stops with it (its end of the pipe closes, even after a crash)
if (process.env.COCKPIT_EXIT_WITH_PARENT) process.stdin.on("close", () => process.exit(0)).resume();
server.listen(settings.port, settings.host, () => console.log(`Cockpit : http://localhost:${settings.port}`));
