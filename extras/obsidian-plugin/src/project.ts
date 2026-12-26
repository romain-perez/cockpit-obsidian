// Finds the project of the Cockpit (its server) and Node on this computer. No Obsidian here: tested by
// test/obsidian-plugin.test.ts.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

export interface Project {
  folder: string;
  configured: boolean; // has its cockpit.config.json
  current: boolean; // false: older than the interface of this plugin
}

export const MIN_NODE = 24; // the server is TypeScript that Node runs directly
const MAX_DEPTH = 5;
const MAX_FOLDERS = 20_000; // the search ends, whatever the disk looks like
const SKIPPED = new Set([
  "node_modules",
  "appdata",
  "application data",
  "library",
  "windows",
  "program files",
  "program files (x86)",
  "programdata",
]);

/** The project in this folder, null if it is something else. */
export async function readProject(folder: string): Promise<Project | null> {
  try {
    const { name } = JSON.parse(await readFile(join(folder, "package.json"), "utf8")) as { name?: unknown };
    if (name !== "cockpit" || !existsSync(join(folder, "server", "main.ts"))) return null;
    return {
      folder,
      configured: existsSync(join(folder, "cockpit.config.json")),
      current: existsSync(join(folder, "server", "modules", "index.ts")),
    };
  } catch {
    return null;
  }
}

/** Best of several copies: the one already set up, then an up-to-date one, then the first found (the least deep). */
export const bestProject = (projects: Project[]): Project | null =>
  [...projects].sort((a, b) => Number(b.configured) - Number(a.configured) || Number(b.current) - Number(a.current))[0] ?? null;

/** Looks through the folders, level by level. Hidden folders and links are left out. */
export async function searchProject(roots: string[], skip: string[] = []): Promise<Project | null> {
  const found: Project[] = [];
  const skipped = new Set(skip.map((folder) => resolve(folder)));
  let level = [...new Set(roots.map((folder) => resolve(folder)))];
  let visited = 0;
  for (let depth = 0; depth <= MAX_DEPTH && level.length && visited < MAX_FOLDERS; depth++) {
    const next: string[] = [];
    for (const folder of level) {
      if (++visited > MAX_FOLDERS) break;
      const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
      const project = entries.some((e) => e.name === "package.json") ? await readProject(folder) : null;
      if (project) {
        found.push(project);
        continue;
      }
      for (const entry of entries) {
        if (!entry.isDirectory() || /^[.$]/.test(entry.name) || SKIPPED.has(entry.name.toLowerCase())) continue;
        const path = join(folder, entry.name);
        if (!skipped.has(path)) next.push(path);
      }
    }
    if (found.some((project) => project.configured)) break;
    level = next;
  }
  return bestProject(found);
}

/** Where projects may be: the personal folder, and the other disks on Windows. */
export const searchRoots = (platform: NodeJS.Platform = process.platform): string[] =>
  platform === "win32" ? [homedir(), ...["C:\\", "D:\\", "E:\\"].filter((disk) => existsSync(disk))] : [homedir()];

/** The project this plugin was built in, when its folder is a link to it. */
export async function projectOfPlugin(pluginFolder: string): Promise<Project | null> {
  const real = await realpath(pluginFolder).catch(() => null);
  return real && basename(real) === "dist" ? readProject(resolve(real, "../../..")) : null;
}

/** Programs that may be Node: apps of the desktop often do not get the PATH of the terminal. */
export async function nodeCandidates(platform: NodeJS.Platform = process.platform, env = process.env, home = homedir()): Promise<string[]> {
  if (platform === "win32") {
    const folders = [
      env.NVM_SYMLINK,
      env.ProgramFiles && join(env.ProgramFiles, "nodejs"),
      env.LOCALAPPDATA && join(env.LOCALAPPDATA, "Programs", "nodejs"),
      env.LOCALAPPDATA && join(env.LOCALAPPDATA, "Volta", "bin"),
    ];
    return ["node.exe", ...folders.filter((f) => !!f).map((f) => join(f!, "node.exe"))];
  }
  const nvm = join(home, ".nvm", "versions", "node");
  const versions = (await readdir(nvm).catch(() => [])).sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  return [
    "node",
    "/usr/bin/node",
    "/usr/local/bin/node",
    "/opt/homebrew/bin/node",
    join(home, ".volta", "bin", "node"),
    ...versions.map((v) => join(nvm, v, "bin", "node")),
  ];
}

export interface NodeProgram {
  path: string;
  version: string; // "26.1.0"
  recent: boolean;
}

export const isRecent = (version: string): boolean => Number(version.split(".")[0]) >= MIN_NODE;

const versionOf = (program: string) =>
  new Promise<string | null>((done) =>
    execFile(program, ["--version"], { timeout: 5000, windowsHide: true, cwd: dirname(process.execPath) }, (error, out) =>
      done(error ? null : (String(out).match(/^v(\d+\.\d+\.\d+)/)?.[1] ?? null)),
    ),
  );

/** First Node recent enough; else the one found, to say its version; null: none. */
export async function findNode(candidates: string[]): Promise<NodeProgram | null> {
  let tooOld: NodeProgram | null = null;
  for (const path of candidates) {
    const version = await versionOf(path);
    if (!version) continue;
    if (isRecent(version)) return { path, version, recent: true };
    tooOld ??= { path, version, recent: false };
  }
  return tooOld;
}
