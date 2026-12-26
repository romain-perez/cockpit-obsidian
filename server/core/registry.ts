// Registry of the modules: checks their manifests, keeps those switched on and routes /api/<id>/… to them.
import type { IncomingMessage, ServerResponse } from "node:http";
import type { ModuleInfo } from "../../shared/types.ts";
import { HttpError, originAllowed, readBody } from "./http.ts";
import type { CockpitModule, ModuleHandler, ModuleRouter } from "./module.ts";

/** Module ids: lower case, digits and dashes, starting with a letter (they become URLs and config keys). */
export const MODULE_ID = /^[a-z][a-z0-9-]{0,31}$/;
/** Paths owned by the core: no module can take these ids. */
const RESERVED_IDS = new Set(["config", "modules", "device", "devices"]);
const ROUTE_PATH = /^(\/[a-z0-9-]+)*$/;

type Method = "GET" | "POST";

export class ModuleRegistry {
  private readonly enabled: CockpitModule[] = [];
  private readonly routes = new Map<string, ModuleHandler>();

  /**
   * @param modules every module the Cockpit knows (server/modules/index.ts)
   * @param switches the "modules" section of the configuration: a module is on unless `enabled: false`
   */
  constructor(modules: readonly CockpitModule[], switches: Readonly<Record<string, { enabled: boolean }>> = {}) {
    const seen = new Set<string>();
    for (const module of modules) {
      const { id } = module.manifest;
      if (!MODULE_ID.test(id)) throw new Error(`Module « ${id} » : identifiant invalide (minuscules, chiffres, tirets).`);
      if (RESERVED_IDS.has(id)) throw new Error(`Module « ${id} » : identifiant réservé au cœur.`);
      if (seen.has(id)) throw new Error(`Module « ${id} » : déclaré deux fois.`);
      seen.add(id);
      if (switches[id]?.enabled === false) continue;
      this.enabled.push(module);
      module.registerRoutes(this.routerFor(id));
    }
  }

  private routerFor(id: string): ModuleRouter {
    const add = (method: Method) => (path: string, handler: ModuleHandler) => {
      if (!ROUTE_PATH.test(path)) throw new Error(`Module « ${id} » : chemin de route invalide « ${path} ».`);
      const key = `${method} /api/${id}${path}`;
      if (this.routes.has(key)) throw new Error(`Module « ${id} » : route déclarée deux fois (${key}).`);
      this.routes.set(key, handler);
    };
    return { get: add("GET"), post: add("POST") };
  }

  /** Manifests of the modules switched on, in their declaration order. */
  list(): ModuleInfo[] {
    return this.enabled.map(({ manifest }) => ({ ...manifest }));
  }

  /** Whether this module is switched on. */
  has(id: string): boolean {
    return this.enabled.some((module) => module.manifest.id === id);
  }

  /** Answers the request if a module owns it; false otherwise (the core then answers 404). */
  async handle(url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const handler = this.routes.get(`${req.method} ${url.pathname}`);
    if (!handler) return false;
    if (req.method === "POST" && !originAllowed(req)) throw new HttpError(403, "Origine refusée");
    await handler({ url, req, res, body: () => readBody(req) });
    return true;
  }
}
