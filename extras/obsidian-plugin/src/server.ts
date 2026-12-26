// Connection to the server of the Cockpit: uses the one that already runs, else finds the project on this computer
// and starts it. What concerns this computer only (folder, agreement to start) is not synchronized with the vault.
import { spawn, type ChildProcess } from "node:child_process";
import {
  findNode,
  nodeCandidates,
  projectOfPlugin,
  readProject,
  searchProject,
  searchRoots,
  type NodeProgram,
  type Project,
} from "./project.ts";

export type Problem = "remote" | "no-project" | "old-project" | "old-server" | "no-node" | "old-node" | "failed";

export interface ServerState {
  phase: "checking" | "searching" | "starting" | "online" | "ready" | "problem"; // ready: found, waits for the agreement
  problem?: Problem;
  detail?: string;
  project?: Project;
  node?: NodeProgram;
}

/** Kept on this computer. */
export interface LocalChoices {
  folder?: string;
  autoStart?: boolean;
  excluded?: string[];
}

export interface ServerContext {
  serverUrl: () => string;
  /** Answer of the server: its status and what /api/config says. */
  ping: () => Promise<{ status: number; config: unknown }>;
  vaultFolder: string;
  pluginFolder: string;
  load: () => LocalChoices;
  save: (choices: LocalChoices) => void;
}

const START_SECONDS = 25;
const FIRST_TRIES = 3; // at login, a service may start after Obsidian
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export const isLocal = (url: string): boolean => {
  try {
    return ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
};

/** Environment of the server. Without a configuration file, the vault is the one that is open. */
export function serverEnvironment(project: Project, serverUrl: string, vaultFolder: string, excluded: string[]): Record<string, string> {
  return {
    COCKPIT_EXIT_WITH_PARENT: "1",
    COCKPIT_PORT: new URL(serverUrl).port || "80",
    ...(project.configured ? {} : { COCKPIT_VAULT: vaultFolder, ...(excluded.length ? { COCKPIT_EXCLUDED: excluded.join("|") } : {}) }),
  };
}

export class ServerConnection {
  state: ServerState = { phase: "checking" };
  private readonly context: ServerContext;
  private readonly listeners = new Set<() => void>();
  private child: ChildProcess | null = null;
  private attempt = 0; // a new one replaces the one going on

  constructor(context: ServerContext) {
    this.context = context;
  }

  readonly follow = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  readonly current = (): ServerState => this.state;

  private set(state: ServerState): void {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }

  /** null: no answer. */
  private async answer(): Promise<ServerState | null> {
    const reply = await this.context.ping().catch(() => null);
    if (!reply) return null;
    if (reply.status === 401) return { phase: "problem", problem: "remote", detail: "Il demande d'autoriser cet appareil." };
    const config = reply.config as Record<string, unknown> | null;
    if (reply.status !== 200 || !config || !("vaultName" in config)) return null;
    return "jarvis" in config ? { phase: "online" } : { phase: "problem", problem: "old-server" };
  }

  async connect(): Promise<void> {
    const attempt = ++this.attempt;
    const stale = () => attempt !== this.attempt;
    this.set({ phase: "checking" });
    for (let i = 0; i < FIRST_TRIES; i++) {
      if (i) await wait(1000);
      const state = await this.answer();
      if (stale()) return;
      if (state) return this.set(state);
    }
    if (!isLocal(this.context.serverUrl())) return this.set({ phase: "problem", problem: "remote" });

    this.set({ phase: "searching" });
    const { folder, autoStart } = this.context.load();
    const project =
      (folder && (await readProject(folder))) ||
      (await projectOfPlugin(this.context.pluginFolder)) ||
      (await searchProject(searchRoots(), [this.context.vaultFolder]));
    if (stale()) return;
    if (!project) return this.set({ phase: "problem", problem: "no-project" });
    if (!project.current) return this.set({ phase: "problem", problem: "old-project", project });
    const node = await findNode(await nodeCandidates());
    if (stale()) return;
    if (!node?.recent)
      return this.set({ phase: "problem", problem: node ? "old-node" : "no-node", project, ...(node ? { detail: node.version } : {}) });
    this.set({ phase: "ready", project, node });
    if (autoStart) await this.start();
  }

  /** Another folder, given by hand. False: the project is not there. */
  async useFolder(folder: string): Promise<boolean> {
    if (!(await readProject(folder))) return false;
    this.context.save({ ...this.context.load(), folder });
    void this.connect();
    return true;
  }

  /** Starts the server found; from then on, this computer does it by itself. */
  async start(excluded = this.context.load().excluded ?? []): Promise<void> {
    const { project, node } = this.state;
    if (!project || !node || this.child) return;
    const attempt = ++this.attempt;
    this.context.save({ ...this.context.load(), folder: project.folder, excluded });
    this.set({ phase: "starting", project, node });
    const child = spawn(node.path, ["server/main.ts"], {
      cwd: project.folder,
      env: { ...process.env, ...serverEnvironment(project, this.context.serverUrl(), this.context.vaultFolder, excluded) },
      stdio: ["pipe", "ignore", "pipe"], // stdin: closes with Obsidian, the server then stops
      windowsHide: true,
    });
    this.child = child;
    let errors = "";
    child.stderr!.on("data", (data) => (errors = (errors + String(data)).slice(-1500)));
    const stopped = (reason: string) => {
      if (this.child !== child) return;
      this.child = null;
      this.attempt++;
      this.set({ phase: "problem", problem: "failed", detail: errors.trim() || reason, project, node });
    };
    child.on("error", (e) => stopped(e.message));
    child.on("exit", (code) => stopped(`Le serveur s'est arrêté (code ${code}).`));

    for (let i = 0; i < START_SECONDS * 2; i++) {
      await wait(500);
      if (attempt !== this.attempt) return;
      const state = await this.answer();
      if (attempt !== this.attempt) return;
      if (!state) continue;
      if (state.phase === "online") this.context.save({ ...this.context.load(), autoStart: true });
      return this.set(state);
    }
    this.stop();
    this.set({ phase: "problem", problem: "failed", detail: errors.trim() || "Le serveur ne répond pas.", project, node });
  }

  /** Stops the server only if this plugin started it. */
  stop(): void {
    this.attempt++;
    const child = this.child;
    this.child = null;
    child?.kill();
  }
}
