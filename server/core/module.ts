// Contract of a Cockpit module (plan v2, step 2).
//
// The core knows no business logic: it loads the modules switched on in cockpit.config.json
// ("modules": { "<id>": { "enabled": false } } switches one off) and hands them their requests.
// A module owns everything under /api/<id>/ and declares its routes through the router below.
// Adding a module never touches server/main.ts: it is added to server/modules/index.ts.
//
// Required: manifest + registerRoutes. Optional: widget (compact summary for the desktop bar).
// Planned later, in this file when they arrive: React tab (step 2.3), tools for Jarvis (MCP), scheduled jobs.
import type { IncomingMessage, ServerResponse } from "node:http";
import type { ModuleInfo } from "../../shared/types.ts";

/** Identity of a module, shown by the interface (GET /api/modules). */
export type ModuleManifest = ModuleInfo;

/** What a route handler receives. */
export interface ModuleRequest {
  url: URL;
  req: IncomingMessage;
  res: ServerResponse;
  /** JSON body of a POST (10 kB max, 400 when invalid). */
  body(): Promise<Record<string, unknown>>;
}

export type ModuleHandler = (request: ModuleRequest) => Promise<void> | void;

/**
 * Routes of a module, relative to /api/<id>: "" is /api/<id> itself, "/remove" is /api/<id>/remove.
 * POST routes are protected by the core (origin check, body size) before the handler runs.
 */
export interface ModuleRouter {
  get(path: string, handler: ModuleHandler): void;
  post(path: string, handler: ModuleHandler): void;
}

export interface CockpitModule {
  readonly manifest: ModuleManifest;
  /** Called once at startup, only when the module is switched on. */
  registerRoutes(router: ModuleRouter): void;
  /** Optional compact summary for widgets. */
  getWidget?(): Promise<unknown>;
}
